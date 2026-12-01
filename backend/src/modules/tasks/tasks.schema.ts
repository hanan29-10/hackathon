import { z } from 'zod';

/*
 * Request-shape validation only. Rules that need stored data (ownership, parent
 * existence, nesting, parent deadlines) belong to the service layer.
 *
 * PENDING TEAM DECISIONS. The current behavior below is provisional:
 * - Optional on create with no defaults: description, deadline, priority, status,
 *   and estimatedMinutes for main tasks.
 * - null is rejected for description and deadline, so PATCH cannot clear them.
 * - Deadlines need a time and an offset (planner convention). Past ones are allowed.
 * - Omitting parentTaskId on create is accepted as well as null.
 * - PATCH rejects parentTaskId so that a requested move is never silently ignored.
 * - Unknown fields other than userId are stripped, and an empty PATCH is accepted.
 * - IDs are non-empty strings. Their exact type and format depend on the Prisma schema.
 * - There are no upper limits on text length or estimatedMinutes.
 */

export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
export const taskPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);

const taskIdSchema = z.string().trim().min(1, 'Task ID must not be empty');

/** The owner comes from authentication. Rejects any userId sent by the client. */
const forbiddenUserId = z.never('userId must not be provided by the client').optional();

const titleSchema = z.string().trim().min(1, 'Title must not be empty');

/** Fields validated the same way on create and update. */
const sharedFields = {
  description: z.string().optional(),
  deadline: z.iso.datetime({ offset: true }).optional(),
  estimatedMinutes: z.number().int().positive().optional(),
  priority: taskPrioritySchema.optional(),
  status: taskStatusSchema.optional(),
  userId: forbiddenUserId,
};

export const createTaskSchema = z
  .object({
    ...sharedFields,
    title: titleSchema,
    /** A string creates a subtask. null creates a main task. */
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
export const updateTaskSchema = z.object({
  ...sharedFields,
  title: titleSchema.optional(),
  parentTaskId: z.never('Changing parentTaskId is not currently supported').optional(),
});

export const taskIdParamsSchema = z.object({
  id: taskIdSchema,
});

export const listTasksQuerySchema = z.object({
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  userId: forbiddenUserId,
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type TaskIdParams = z.infer<typeof taskIdParamsSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
