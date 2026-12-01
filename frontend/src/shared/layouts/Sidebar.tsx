import { Layers3, LogOut, Sparkles, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import type { User } from '../../modules/auth/types';
import { workspaceLinks } from '../../routes/navigation';
export function Sidebar({
  user,
  mobile,
  logout,
  onClose,
}: {
  user: User;
  mobile: boolean;
  logout: () => void;
  onClose: () => void;
}) {
  return (
    <aside className={`sidebar ${mobile ? 'is-open' : ''}`}>
      <Link to="/dashboard" className="brand">
        <Layers3 size={29} />
        TaskFlow <span>AI</span>
      </Link>
      <button
        className="mobile-close icon-button"
        aria-label="Close navigation"
        onClick={onClose}
      >
        <X />
      </button>
      <span className="nav-label">YOUR WORKSPACE</span>
      <nav>
        {workspaceLinks.map(([to, text, Icon]) => (
          <NavLink key={to} to={to} onClick={onClose}>
            <Icon size={20} />
            {text}
            {to === '/ai-planner' && <span className="new-tag">NEW</span>}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-tip">
          <Sparkles size={20} />
          <h3>
            A little less busy.
            <br />A lot more focused.
          </h3>
          <p>Let your plan do the heavy lifting.</p>
          <Link to="/ai-planner" onClick={onClose}>
            Find your flow
          </Link>
        </div>
        <div className="user-card">
          <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user.name}</strong>
            <span>Personal workspace</span>
          </div>
          <button onClick={logout} className="icon-button" aria-label="Log out">
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}
