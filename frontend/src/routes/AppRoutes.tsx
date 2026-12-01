import { WelcomePage } from '../modules/auth/pages/WelcomePage';
import { EntryRedirect } from './EntryRedirect';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthPage } from '../modules/auth/pages/AuthPage';
import { Dashboard } from '../modules/dashboard/pages/Dashboard';
import { PlannerPage } from '../modules/planner/pages/PlannerPage';
import { SchedulePage } from '../modules/schedule/pages/SchedulePage';
import { TaskDetails } from '../modules/tasks/pages/TaskDetails';
import { TasksPage } from '../modules/tasks/pages/TasksPage';
import { AppLayout } from '../shared/layouts/AppLayout';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<EntryRedirect />} />
      <Route path="/welcome" element={<WelcomePage />} />
      <Route path="/login" element={<AuthPage />} />
      <Route path="/register" element={<AuthPage register />} />
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/tasks/:id" element={<TaskDetails />} />
        <Route path="/ai-planner" element={<PlannerPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
