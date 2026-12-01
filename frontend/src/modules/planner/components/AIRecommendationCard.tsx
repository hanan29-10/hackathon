import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { demoMode } from '../../auth/demoSession';

export function AIRecommendationCard() {
  return (
    <div className="ai-card">
      <div className="ai-orb">
        <Sparkles size={25} />
      </div>
      <div>
        <span className="eyebrow">
          {demoMode
            ? 'DEMO RECOMMENDATIONS - NO REAL AI'
            : 'A LITTLE CLARITY GOES A LONG WAY'}
        </span>
        <h2>Big plans. A smarter way forward.</h2>
        <p>
          Turn your workload into a realistic plan, with room for what matters.
        </p>
        <Link to="/ai-planner" className="button">
          Open AI Planner <Sparkles size={16} />
        </Link>
      </div>
      <div className="ai-art" aria-hidden="true">
        <div />
        <div />
        <div />
      </div>
    </div>
  );
}
