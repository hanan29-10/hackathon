import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  createTaskSchema,
  listTasksQuerySchema,
  MAX_ESTIMATED_MINUTES,
  taskIdParamsSchema,
  updateTaskSchema,
} from '../../src/modules/tasks/tasks.schema.js';

const DEADLINE = '2026-12-10T18:00:00Z';

/** Returns the path of each validation issue, or an empty array for valid input. */
function issuePaths(schema: z.ZodType, input: unknown): string[] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.map(String).join('.'));
}

describe('createTaskSchema', () => {
  it.each([
    { title: 'Main task', deadline: DEADLINE },
    { title: 'Main task', deadline: DEADLINE, parentTaskId: null },
  ])('accepts a main task without adding defaults: %j', (input) => {
    expect(createTaskSchema.parse(input)).toEqual(input);
  });

  it('accepts a subtask with every supported field', () => {
    const input = {
      title: 'Subtask',
      description: 'Details',
      parentTaskId: 'parent-1',
      deadline: DEADLINE,
      estimatedMinutes: 30,
      priority: 'HIGH',
      status: 'TODO',
    };
    expect(createTaskSchema.parse(input)).toEqual(input);
  });

  it('requires a title and a deadline', () => {
    expect(issuePaths(createTaskSchema, {})).toEqual(expect.arrayContaining(['title', 'deadline']));
  });

  it('requires estimatedMinutes for subtasks', () => {
    const input = { title: 'Subtask', deadline: DEADLINE, parentTaskId: 'parent-1' };
    expect(issuePaths(createTaskSchema, input)).toEqual(['estimatedMinutes']);
  });

  it.each(['   ', 'parent\0', 1])('rejects invalid parentTaskId: %j', (parentTaskId) => {
    const input = { title: 'Subtask', deadline: DEADLINE, parentTaskId, estimatedMinutes: 30 };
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
    { deadline: DEADLINE },
    { estimatedMinutes: 45 },
    { priority: 'LOW' },
    { status: 'DONE' },
  ])('accepts a partial update without adding fields: %j', (input) => {
    expect(updateTaskSchema.parse(input)).toEqual(input);
  });

  // The service compares it with the stored value.
  it.each(['parent-1', null])('passes parentTaskId %s to the service', (parentTaskId) => {
    expect(updateTaskSchema.parse({ parentTaskId })).toEqual({ parentTaskId });
  });

  it('rejects an empty update', () => {
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
  });
});

describe.each([
  { name: 'createTaskSchema', schema: createTaskSchema, base: { title: 'Task', deadline: DEADLINE } },
  { name: 'updateTaskSchema', schema: updateTaskSchema, base: {} },
])('$name shared field rules', ({ schema, base }) => {
  it('trims the title', () => {
    expect(schema.parse({ ...base, title: '  Task  ' }).title).toBe('Task');
  });

  it.each(['', '   ', 'a\0b', 123, null])('rejects invalid title: %j', (title) => {
    expect(issuePaths(schema, { ...base, title })).toContain('title');
  });

  it.each(['', 'Line one\nLine two', null])('accepts description %j', (description) => {
    expect(schema.parse({ ...base, description }).description).toBe(description);
  });

  it.each(['a\0b', 123])('rejects invalid description: %j', (description) => {
    expect(issuePaths(schema, { ...base, description })).toContain('description');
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

  it.each([1, MAX_ESTIMATED_MINUTES])('accepts estimatedMinutes %i', (estimatedMinutes) => {
    expect(schema.parse({ ...base, estimatedMinutes }).estimatedMinutes).toBe(estimatedMinutes);
  });

  it.each([0, -5, 1.5, MAX_ESTIMATED_MINUTES + 1, '30', null])(
    'rejects invalid estimatedMinutes: %j',
    (estimatedMinutes) => {
      expect(issuePaths(schema, { ...base, estimatedMinutes })).toContain('estimatedMinutes');
    },
  );

  it.each([
    DEADLINE,
    '2026-12-10T18:00:00.000Z',
    '2026-12-10T18:00:00+03:00',
    '2020-01-01T00:00:00Z', // Past deadlines are allowed.
  ])('accepts deadline %s', (deadline) => {
    expect(schema.parse({ ...base, deadline }).deadline).toBe(deadline);
  });

  it.each([
    'not-a-date',
    '2026-12-10',
    '2026-12-10T18:00:00',
    '2026-02-30T18:00:00Z',
    '2026-12-10T25:00:00Z',
    '0000-01-01T00:00:00Z',
    '9999-12-31T23:00:00-02:00', // Year 10000 in UTC.
    1_796_925_600_000,
    null,
  ])('rejects invalid deadline: %j', (deadline) => {
    expect(issuePaths(schema, { ...base, deadline })).toContain('deadline');
  });

  it.each(['user-1', '', null])('rejects client-provided userId: %j', (userId) => {
    expect(issuePaths(schema, { ...base, userId })).toContain('userId');
  });

  it.each(['id', 'createdAt', 'unknown'])('rejects the unsupported field %s', (field) => {
    const input = { ...base, title: 'Task', [field]: 'value' };
    expect(schema.safeParse(input).success).toBe(false);
  });
});

describe('taskIdParamsSchema', () => {
  it.each(['1', 'task_abc', '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b'])(
    'accepts a non-empty ID without assuming its format: %s',
    (id) => {
      expect(taskIdParamsSchema.parse({ id })).toEqual({ id });
    },
  );

  it.each([{}, { id: '' }, { id: '   ' }, { id: 'a\0b' }])('rejects an invalid ID: %j', (params) => {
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

  it('rejects a client-provided userId and unknown parameters', () => {
    expect(issuePaths(listTasksQuerySchema, { userId: 'user-2' })).toContain('userId');
    expect(listTasksQuerySchema.safeParse({ page: '1' }).success).toBe(false);
  });
});
