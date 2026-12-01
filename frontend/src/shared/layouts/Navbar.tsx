import { Menu } from 'lucide-react';
export function Navbar({
  title,
  onOpen,
}: {
  title: string;
  onOpen: () => void;
}) {
  return (
    <header className="navbar">
      <div>
        <button
          className="icon-button menu"
          onClick={onOpen}
          aria-label="Open navigation"
        >
          <Menu />
        </button>
        <span>
          Workspace <span className="slash">/</span> <strong>{title}</strong>
        </span>
      </div>
      <span className="today">
        {new Date().toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })}
      </span>
    </header>
  );
}
