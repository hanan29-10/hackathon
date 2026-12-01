import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PlannerTip() {
  return (
    <div className="quiet-card">
      <Sparkles size={25} />
      <h2>Plan with a little breathing room.</h2>
      <p>
        Your schedule should support your workday. Review a proposed plan before
        making it yours.
      </p>
      <Link to="/ai-planner">Explore your plan</Link>
    </div>
  );
}
