import {
  CalendarDays,
  LayoutDashboard,
  ListTodo,
  Sparkles,
} from 'lucide-react';
export const workspaceLinks = [
  ['/dashboard', 'Overview', LayoutDashboard],
  ['/tasks', 'My tasks', ListTodo],
  ['/ai-planner', 'AI Planner', Sparkles],
  ['/schedule', 'My schedule', CalendarDays],
] as const;
