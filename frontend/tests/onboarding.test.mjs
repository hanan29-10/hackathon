import test from 'node:test';
import assert from 'node:assert/strict';

const load = (name) =>
  import(`../src/modules/auth/utils/onboarding.ts?test=${name}`);

test('welcome completion persists and a fresh visit can read it', async () => {
  const previous = globalThis.localStorage;
  const saved = new Map();
  globalThis.localStorage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  try {
    const first = await load('first');
    assert.equal(first.hasOnboarded(), false);
    first.markOnboarded();
    assert.equal(first.hasOnboarded(), true);
    assert.equal(saved.get('taskflow.onboarded'), '1');
    const nextVisit = await load('return');
    assert.equal(nextVisit.hasOnboarded(), true);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('welcome completion still works when browser storage is blocked', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('Storage blocked');
    },
  });
  try {
    const blocked = await load('blocked');
    assert.equal(blocked.hasOnboarded(), false);
    assert.doesNotThrow(() => blocked.markOnboarded());
    assert.equal(blocked.hasOnboarded(), true);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});
