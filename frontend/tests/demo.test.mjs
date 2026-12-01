import test from 'node:test';
import assert from 'node:assert/strict';
import { demoApi } from '../src/mocks/demo.ts';

test('development adapter preserves task hierarchy, explicit parent status, and plan constraints', async () => {
  const deadline = new Date(Date.now() + 3 * 86400000).toISOString();
  const main = await demoApi.create({
    title: 'Test main',
    description: '',
    parentTaskId: null,
    deadline,
    estimatedMinutes: 100,
    priority: 'HIGH',
    status: 'TODO',
  });
  const sub = await demoApi.create({
    title: 'Test sub',
    description: '',
    parentTaskId: main.id,
    deadline,
    estimatedMinutes: 15,
    priority: 'HIGH',
    status: 'TODO',
  });
  await demoApi.update(sub.id, { status: 'DONE' });
  assert.equal(
    (await demoApi.task(main.id)).status,
    'TODO',
    'a completed subtask must not automatically complete its parent',
  );
  const impossible = await demoApi.create({
    title: 'Impossible duration',
    description: '',
    parentTaskId: null,
    deadline,
    estimatedMinutes: 600,
    priority: 'HIGH',
    status: 'TODO',
  });
  const expired = await demoApi.create({
    title: 'Expired',
    description: '',
    parentTaskId: null,
    deadline: new Date(Date.now() - 60000).toISOString(),
    estimatedMinutes: 10,
    priority: 'HIGH',
    status: 'TODO',
  });
  const plan = await demoApi.preview(60);
  assert.ok(plan.unschedulable.some((t) => t.taskId === impossible.id));
  assert.ok(plan.unschedulable.some((t) => t.taskId === expired.id));
  assert.ok(
    !plan.items.some((i) => i.taskId === main.id),
    'parent estimated work is not counted in addition to subtasks',
  );
  let total = 0;
  const tasks = await demoApi.tasks();
  for (const item of plan.items) {
    assert.ok(+new Date(item.end) > +new Date(item.start));
    assert.ok(
      +new Date(item.end) <=
        +new Date(tasks.find((t) => t.id === item.taskId).deadline),
    );
    total += (+new Date(item.end) - +new Date(item.start)) / 60000;
  }
  assert.ok(total <= 60);
  assert.equal(
    (await demoApi.task(expired.id)).deadline,
    expired.deadline,
    'deadlines stay unchanged',
  );
  assert.equal(await demoApi.current(), null);
  await assert.rejects(() => demoApi.apply('wrong-preview'));
  const accepted = await demoApi.apply(plan.id);
  assert.deepEqual(await demoApi.current(), accepted);
  await demoApi.remove(main.id);
  assert.ok(!(await demoApi.tasks()).some((t) => t.id === sub.id));
});
