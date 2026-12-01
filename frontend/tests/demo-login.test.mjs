import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const compile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
const url = (source) =>
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
// Compile the actual migrated module graph in memory, including lazy demo imports.
function moduleUrl(file, dev, cache = new Map()) {
  const key = file.href;
  if (cache.has(key)) return cache.get(key);
  let source = compile(fs.readFileSync(file, 'utf8'))
    .replaceAll('import.meta.env.DEV', String(dev))
    .replaceAll('import.meta.env.VITE_API_BASE_URL', "'http://backend.test'");
  source = source.replace(/(['"])(\.[^'"]+)\1/g, (match, quote, specifier) => {
    const dependency = new URL(
      specifier.endsWith('.ts') ? specifier : specifier + '.ts',
      file,
    );
    return quote + moduleUrl(dependency, dev, cache) + quote;
  });
  const compiled = url(source);
  cache.set(key, compiled);
  return compiled;
}
async function client(dev) {
  const api = await import(
    moduleUrl(new URL('../src/shared/api/api.ts', import.meta.url), dev)
  );
  const session = await import(
    moduleUrl(
      new URL('../src/modules/auth/demoSession.ts', import.meta.url),
      dev,
    )
  );
  const transport = await import(
    moduleUrl(new URL('../src/shared/api/client.ts', import.meta.url), dev)
  );
  return {
    api: api.api,
    get demoMode() {
      return session.demoMode;
    },
    setDemoMode: session.setDemoMode,
    setToken: transport.setToken,
  };
}

test('demo login switches mock data on and logout restores the real API; production ignores saved demo sessions', async () => {
  const originalStorage = globalThis.sessionStorage;
  const originalFetch = globalThis.fetch;
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  const calls = [];
  // Responses follow the integrated backend contract (BE-002/003/005/006).
  const realUser = { id: 'real-user', name: 'Real user' };
  const responseFor = (input) => {
    const path = new URL(input).pathname;
    if (path === '/api/auth/me') return { user: realUser };
    if (path === '/api/auth/login')
      return { accessToken: 'real-token', user: realUser };
    if (path === '/api/tasks') return [];
    if (path === '/api/users/me/availability')
      return { dailyAvailableMinutes: 360 };
    if (path === '/api/planner/preview')
      return {
        proposal: { id: 'preview-1', dailyAvailableMinutes: 360 },
        schedule: { scheduledTasks: [], unschedulableTasks: [] },
        tasksMissingEstimate: [],
        advice: { aiGenerated: false, summary: 'Summary', recommendations: [] },
      };
    if (path === '/api/planner/apply')
      return { planVersion: 1, dailyAvailableMinutes: 360, items: [] };
    if (path === '/api/planner/current')
      return { planVersion: null, dailyAvailableMinutes: 360, items: [] };
    return { ...realUser, status: 'TODO' };
  };
  globalThis.fetch = async (input, options) => {
    calls.push({ input, options });
    return new Response(JSON.stringify(responseFor(input)), { status: 200 });
  };
  try {
    const dev = await client(true);
    assert.equal(dev.demoMode, false);
    await dev.api.me();
    assert.equal(calls.length, 1);
    dev.setDemoMode(true);
    assert.equal(dev.demoMode, true);
    assert.equal(store.get('taskflow-demo'), 'true');
    assert.equal((await dev.api.me()).id, 'demo-user');
    assert.ok((await dev.api.tasks()).length > 0);
    assert.equal(calls.length, 1, 'demo sends no backend requests');
    dev.setDemoMode(false);
    assert.equal(store.has('taskflow-demo'), false);
    dev.setToken('real-token');
    await dev.api.me();
    assert.equal(
      calls.at(-1).options.headers.Authorization,
      'Bearer real-token',
    );
    store.set('taskflow-demo', 'true');
    const prod = await client(false);
    assert.equal(prod.demoMode, false);
    prod.setDemoMode(true);
    assert.equal(prod.demoMode, false);
    assert.equal(store.has('taskflow-demo'), false);
    assert.equal((await prod.api.me()).id, 'real-user');
    await prod.api.login('user@example.com', 'password');
    assert.ok(calls.at(-1).input.endsWith('/api/auth/login'));

    // Endpoint functions must follow the integrated backend wire contract.
    // Each case lists every request it sends, in order.
    prod.setToken('production-token');
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const input = {
      title: 'Contract check',
      description: '',
      parentTaskId: null,
      deadline: '2026-12-10T12:00:00.000Z',
      estimatedMinutes: 30,
      priority: 'HIGH',
      status: 'TODO',
    };
    const credentials = { email: 'user@example.com', password: 'password' };
    const cases = [
      [
        () => prod.api.register('Joud', 'user@example.com', 'password'),
        [
          ['/api/auth/register', 'POST', { name: 'Joud', ...credentials }],
          // BE-002 registration returns no token, so the adapter signs in.
          ['/api/auth/login', 'POST', credentials],
        ],
      ],
      [() => prod.api.tasks(), [['/api/tasks', 'GET', undefined]]],
      [
        () => prod.api.task('task/id'),
        [['/api/tasks/task%2Fid', 'GET', undefined]],
      ],
      [() => prod.api.create(input), [['/api/tasks', 'POST', input]]],
      [
        () =>
          prod.api.update('task/id', { status: 'DONE', parentTaskId: null }),
        // PATCH never sends parentTaskId (BE-003 rejects moving tasks).
        [['/api/tasks/task%2Fid', 'PATCH', { status: 'DONE' }]],
      ],
      [
        () => prod.api.remove('task/id'),
        [['/api/tasks/task%2Fid', 'DELETE', undefined]],
      ],
      [
        () => prod.api.preview(360),
        [
          [
            '/api/users/me/availability',
            'PATCH',
            { dailyAvailableMinutes: 360 },
          ],
          ['/api/planner/preview', 'POST', { timeZone }],
        ],
      ],
      [
        () => prod.api.apply('preview-1'),
        [
          [
            '/api/planner/apply',
            'POST',
            { proposalId: 'preview-1', confirm: true },
          ],
        ],
      ],
      [() => prod.api.current(), [['/api/planner/current', 'GET', undefined]]],
    ];
    for (const [invoke, expected] of cases) {
      const before = calls.length;
      await invoke();
      const sent = calls.slice(before);
      assert.equal(sent.length, expected.length);
      expected.forEach(([path, method, body], index) => {
        const call = sent[index];
        assert.equal(call.input, `http://backend.test${path}`);
        assert.equal(call.options.method ?? 'GET', method);
        assert.deepEqual(
          call.options.body ? JSON.parse(call.options.body) : undefined,
          body,
        );
        assert.equal(
          call.options.headers.Authorization,
          'Bearer production-token',
        );
      });
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStorage === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = originalStorage;
  }
});
