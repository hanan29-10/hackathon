import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="state empty">
      <Check size={30} />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
