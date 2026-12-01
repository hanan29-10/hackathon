import { z } from 'zod';

/*
 * Request-shape validation only. Rules that need stored data (ownership, parent
 * existence, nesting, parent deadlines) belong to the service layer.
 * See README.md for the API contract and the decisions that are still provisional.
 */

/** Largest value that fits in a PostgreSQL INTEGER (Prisma Int) column. */
export const MAX_ESTIMATED_MINUTES = 2_147_483_647;

export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
export const taskPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);

/** PostgreSQL text cannot store null characters, so they would cause a 500 error. */
const NO_NULL_CHARACTERS = /^[^\u0000]*$/;
const textSchema = z.string().regex(NO_NULL_CHARACTERS, 'Must not contain null characters');

const taskIdSchema = textSchema.trim().min(1, 'Task ID must not be empty');
const titleSchema = textSchema.trim().min(1, 'Title must not be empty');

/** After conversion to UTC, the year must be one that the database can store. */
function hasSupportedYear(value: string): boolean {
  const year = new Date(value).getUTCFullYear();
  // An unparseable value is already reported by the timestamp format check.
  return Number.isNaN(year) || (year >= 1 && year <= 9999);
}

/** Requires a time zone (Z or an offset). Past deadlines are allowed. */
const deadlineSchema = z.iso
  .datetime({ offset: true })
  .refine(hasSupportedYear, 'Deadline year must be between 0001 and 9999');

/** The owner comes from authentication. Rejects any userId sent by the client. */
const forbiddenUserId = z.never('userId must not be provided by the client').optional();

/** Fields validated the same way on create and update. */
const sharedFields = {
  /** null means no description, so PATCH can clear it. */
  description: textSchema.nullable().optional(),
  estimatedMinutes: z.number().int().positive().max(MAX_ESTIMATED_MINUTES).optional(),
  priority: taskPrioritySchema.optional(),
  status: taskStatusSchema.optional(),
  userId: forbiddenUserId,
};

/** The database sets the default priority and status. */
export const createTaskSchema = z
  .strictObject({
    ...sharedFields,
    title: titleSchema,
    deadline: deadlineSchema,
    /** A string creates a subtask. null or no value creates a main task. */
    parentTaskId: taskIdSchema.nullable().optional(),
  })
  .superRefine((task, ctx) => {
    if (typeof task.parentTaskId === 'string' && task.estimatedMinutes === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['estimatedMinutes'],
        message: 'estimatedMinutes is required for subtasks',
      });
    }
  });

/** Omitted fields stay unchanged, so no field has a default. */
export const updateTaskSchema = z
  .strictObject({
    ...sharedFields,
    title: titleSchema.optional(),
    deadline: deadlineSchema.optional(),
    /** Clients may send the current value back. The service rejects any other value. */
    parentTaskId: taskIdSchema.nullable().optional(),
  })
  .refine(
    (changes) => Object.values(changes).some((value) => value !== undefined),
    'At least one field must be provided',
  );

export const taskIdParamsSchema = z.object({
  id: taskIdSchema,
});

export const listTasksQuerySchema = z.strictObject({
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  userId: forbiddenUserId,
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
