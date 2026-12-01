export type Status = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export interface Task {
  id: string;
  userId: string;
  parentTaskId: string | null;
  title: string;
  description: string;
  deadline: string;
  estimatedMinutes: number;
  priority: Priority;
  status: Status;
  createdAt: string;
  updatedAt: string;
}
export type TaskInput = Pick<
  Task,
  | 'parentTaskId'
  | 'title'
  | 'description'
  | 'deadline'
  | 'estimatedMinutes'
  | 'priority'
  | 'status'
>;
