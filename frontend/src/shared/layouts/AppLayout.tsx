import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { demoMode } from '../../modules/auth/demoSession';
import { useAuth } from '../../modules/auth/hooks/useAuth';
import { TaskProvider } from '../../modules/tasks/hooks/useTasks';
import { workspaceLinks } from '../../routes/navigation';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const { user, loading, logout } = useAuth();
  const [mobile, setMobile] = useState(false);
  const location = useLocation();
  if (loading) return <LoadingSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <TaskProvider>
      <div className="app">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Sidebar
          user={user}
          mobile={mobile}
          logout={logout}
          onClose={() => setMobile(false)}
        />
        {mobile && (
          <button
            className="nav-overlay"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          />
        )}
        <div className="workspace">
          <Navbar
            title={
              workspaceLinks.find(([path]) =>
                location.pathname.startsWith(path),
              )?.[1] ?? 'Task details'
            }
            onOpen={() => setMobile(true)}
          />
          {demoMode && (
            <div className="demo-banner">
              DEVELOPMENT DEMO - sample data in memory - no real backend or AI -
              resets on reload
            </div>
          )}
          <main id="main" className="main-content">
            <Outlet />
          </main>
          <footer>
            Make room for meaningful work. <span>TaskFlow AI</span>
          </footer>
        </div>
      </div>
    </TaskProvider>
  );
}
