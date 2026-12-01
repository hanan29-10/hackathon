export interface PlanItem {
  taskId: string;
  start: string;
  end: string;
  risk: 'LOW' | 'HIGH';
  explanation: string;
}
export interface Plan {
  id: string;
  items: PlanItem[];
  unschedulable: { taskId: string; reason: string }[];
  explanation: string;
  availableDailyMinutes: number;
}
