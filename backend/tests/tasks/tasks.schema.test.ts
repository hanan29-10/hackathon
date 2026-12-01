import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  createTaskSchema,
  listTasksQuerySchema,
  taskIdParamsSchema,
  updateTaskSchema,
} from '../../src/modules/tasks/tasks.schema.js';

/** Returns the path of each validation issue, or an empty array for valid input. */
function issuePaths(schema: z.ZodType, input: unknown): string[] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.map(String).join('.'));
}

describe('createTaskSchema', () => {
  it('accepts a main task with parentTaskId null', () => {
    const input = { title: 'Main task', parentTaskId: null };
    expect(createTaskSchema.parse(input)).toEqual(input);
  });

  it('accepts a subtask with every supported field', () => {
    const input = {
      title: 'Subtask',
      description: 'Details',
      parentTaskId: 'parent-1',
      deadline: '2026-12-10T18:00:00Z',
      estimatedMinutes: 30,
      priority: 'HIGH',
      status: 'TODO',
    };
    expect(createTaskSchema.parse(input)).toEqual(input);
  });

  it('requires a title', () => {
    expect(issuePaths(createTaskSchema, { parentTaskId: null })).toContain('title');
  });

  it('requires estimatedMinutes for subtasks', () => {
    expect(issuePaths(createTaskSchema, { title: 'Subtask', parentTaskId: 'parent-1' })).toContain(
      'estimatedMinutes',
    );
  });

  it('rejects an empty parentTaskId', () => {
    const input = { title: 'Subtask', parentTaskId: '   ', estimatedMinutes: 30 };
    expect(issuePaths(createTaskSchema, input)).toContain('parentTaskId');
  });

  it.each([undefined, null, 'text'])('rejects a non-object body: %s', (body) => {
    expect(createTaskSchema.safeParse(body).success).toBe(false);
  });
});

describe('updateTaskSchema', () => {
  it.each([
    { title: 'New title' },
    { description: 'New description' },
    { deadline: '2026-12-10T18:00:00Z' },
    { estimatedMinutes: 45 },
    { priority: 'LOW' },
    { status: 'DONE' },
  ])('accepts a partial update without adding fields: %j', (input) => {
    expect(updateTaskSchema.parse(input)).toEqual(input);
  });

  // Provisional until the team decides whether PATCH can move tasks (D3).
  it.each(['parent-2', null])('does not silently ignore parentTaskId: %s', (parentTaskId) => {
    expect(issuePaths(updateTaskSchema, { parentTaskId })).toContain('parentTaskId');
  });
});

describe.each([
  { name: 'createTaskSchema', schema: createTaskSchema, base: { title: 'Task', parentTaskId: null } },
  { name: 'updateTaskSchema', schema: updateTaskSchema, base: {} },
])('$name shared field rules', ({ schema, base }) => {
  it('trims the title', () => {
    expect(schema.parse({ ...base, title: '  Task  ' }).title).toBe('Task');
  });

  it.each(['', '   ', 123, null])('rejects invalid title: %j', (title) => {
    expect(issuePaths(schema, { ...base, title })).toContain('title');
  });

  it.each(['LOW', 'MEDIUM', 'HIGH'])('accepts priority %s', (priority) => {
    expect(schema.parse({ ...base, priority }).priority).toBe(priority);
  });

  it.each(['URGENT', 'high', '', null])('rejects invalid priority: %j', (priority) => {
    expect(issuePaths(schema, { ...base, priority })).toContain('priority');
  });

  it.each(['TODO', 'IN_PROGRESS', 'DONE'])('accepts status %s', (status) => {
    expect(schema.parse({ ...base, status }).status).toBe(status);
  });

  it.each(['CANCELLED', 'done', '', null])('rejects invalid status: %j', (status) => {
    expect(issuePaths(schema, { ...base, status })).toContain('status');
  });

  it('accepts 1 as the smallest estimatedMinutes', () => {
    expect(schema.parse({ ...base, estimatedMinutes: 1 }).estimatedMinutes).toBe(1);
  });

  it.each([0, -5, 1.5, '30', null])('rejects invalid estimatedMinutes: %j', (estimatedMinutes) => {
    expect(issuePaths(schema, { ...base, estimatedMinutes })).toContain('estimatedMinutes');
  });

  it.each(['2026-12-10T18:00:00Z', '2026-12-10T18:00:00.000Z', '2026-12-10T18:00:00+03:00'])(
    'accepts deadline %s',
    (deadline) => {
      expect(schema.parse({ ...base, deadline }).deadline).toBe(deadline);
    },
  );

  it.each(['not-a-date', '2026-02-30T18:00:00Z', '2026-12-10T25:00:00Z', 1_796_925_600_000])(
    'rejects invalid deadline: %j',
    (deadline) => {
      expect(issuePaths(schema, { ...base, deadline })).toContain('deadline');
    },
  );

  // Provisional until the team confirms the deadline format (D8).
  it.each(['2026-12-10', '2026-12-10T18:00:00'])(
    'rejects a deadline without a time or an offset: %s',
    (deadline) => {
      expect(issuePaths(schema, { ...base, deadline })).toContain('deadline');
    },
  );

  it.each(['user-1', '', null])('rejects client-provided userId: %j', (userId) => {
    expect(issuePaths(schema, { ...base, userId })).toContain('userId');
  });
});

describe('taskIdParamsSchema', () => {
  it.each(['1', 'task_abc', '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b'])(
    'accepts a non-empty ID without assuming its format: %s',
    (id) => {
      expect(taskIdParamsSchema.parse({ id })).toEqual({ id });
    },
  );

  it.each([{}, { id: '' }, { id: '   ' }])('rejects a missing or empty ID: %j', (params) => {
    expect(issuePaths(taskIdParamsSchema, params)).toContain('id');
  });
});

describe('listTasksQuerySchema', () => {
  it.each([{}, { status: 'TODO' }, { priority: 'HIGH' }, { status: 'IN_PROGRESS', priority: 'LOW' }])(
    'accepts optional filters: %j',
    (query) => {
      expect(listTasksQuerySchema.parse(query)).toEqual(query);
    },
  );

  it.each(['CANCELLED', 'todo', ''])('rejects invalid status filter: %j', (status) => {
    expect(issuePaths(listTasksQuerySchema, { status })).toContain('status');
  });

  it.each(['URGENT', 'high', ''])('rejects invalid priority filter: %j', (priority) => {
    expect(issuePaths(listTasksQuerySchema, { priority })).toContain('priority');
  });

  it('rejects a client-provided userId', () => {
    expect(issuePaths(listTasksQuerySchema, { userId: 'user-2' })).toContain('userId');
  });
});
