import type { Request, Response } from 'express';
import {
  createTaskSchema,
  listTasksQuerySchema,
  taskIdParamsSchema,
  updateTaskSchema,
} from './tasks.schema.js';
import type { TaskService } from './tasks.service.js';
import type { Task, TaskWithSubtasks } from './tasks.types.js';

/**
 * Reads the user ID that the Auth middleware attached to the request.
 * It must never read the ID from the body, query or params.
 */
export type GetUserId = (req: Request) => string | undefined;

/*
 * PENDING: the response format is provisional. Tasks are returned without an
 * envelope, and only GET responses include subtasks. These two functions return
 * only contract fields, so extra database columns are never exposed.
 */
function toTaskResponse(task: Task) {
  return {
    id: task.id,
    userId: task.userId,
    parentTaskId: task.parentTaskId,
    title: task.title,
    description: task.description,
    deadline: task.deadline,
    estimatedMinutes: task.estimatedMinutes,
    priority: task.priority,
    status: task.status,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

function toTaskWithSubtasksResponse(task: TaskWithSubtasks) {
  return { ...toTaskResponse(task), subtasks: task.subtasks.map(toTaskResponse) };
}

/** Express 5 forwards rejected promises, including Zod errors, to the shared error handler. */
export function createTasksController(service: TaskService, getUserId: GetUserId) {
  /**
   * Stops the request if Auth is wired incorrectly. A missing ID must never reach
   * the database, where it could remove the owner filter. This is a server error
   * because the Auth middleware rejects unauthenticated requests first.
   */
  function requireUserId(req: Request): string {
    const userId = getUserId(req);
    if (typeof userId !== 'string' || userId.trim() === '') {
      throw new Error('Authenticated user ID is missing: check the Auth integration');
    }
    return userId;
  }

  return {
    async list(req: Request, res: Response): Promise<void> {
      const userId = requireUserId(req);
      const filters = listTasksQuerySchema.parse(req.query);
      const tasks = await service.listTasks(userId, filters);
      res.status(200).json(tasks.map(toTaskWithSubtasksResponse));
    },

    async create(req: Request, res: Response): Promise<void> {
      const userId = requireUserId(req);
      const input = createTaskSchema.parse(req.body);
      const task = await service.createTask(userId, input);
      res.status(201).json(toTaskResponse(task));
    },

    async getById(req: Request, res: Response): Promise<void> {
      const userId = requireUserId(req);
      const { id } = taskIdParamsSchema.parse(req.params);
      const task = await service.getTask(userId, id);
      res.status(200).json(toTaskWithSubtasksResponse(task));
    },

    async update(req: Request, res: Response): Promise<void> {
      const userId = requireUserId(req);
      const { id } = taskIdParamsSchema.parse(req.params);
      const input = updateTaskSchema.parse(req.body);
      const task = await service.updateTask(userId, id, input);
      res.status(200).json(toTaskResponse(task));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const userId = requireUserId(req);
      const { id } = taskIdParamsSchema.parse(req.params);
      await service.deleteTask(userId, id);
      res.status(204).end();
    },
  };
}
