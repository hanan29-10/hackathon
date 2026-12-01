import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Layers3,
  Sparkles,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import { markOnboarded } from '../utils/onboarding';

const slides = [
  {
    title: 'Create and check daily tasks',
    text: 'Break big tasks into small steps, then tick them off one by one.',
  },
  {
    title: 'Keep every deadline in sight',
    text: 'See what is due soon and what needs attention, all in one workspace.',
  },
  {
    title: 'Life changes. Your plan should too.',
    text: 'Review a proposed schedule around your time and deadlines. You choose what to accept.',
  },
];

export function WelcomePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const last = step === slides.length - 1;

  const go = (index: number) => {
    const target = Math.max(0, Math.min(slides.length - 1, index));
    track.current?.children[target]?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
      inline: 'start',
      block: 'nearest',
    });
  };
  const finish = () => {
    markOnboarded();
    navigate('/login', { replace: true });
  };

  if (loading) return <LoadingSpinner />;
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <main className="welcome-page">
      <div className="welcome-shell">
        <header className="welcome-header">
          <span className="brand">
            <Check size={24} />
            TaskFlow <span>AI</span>
          </span>
          {!last && (
            <button className="welcome-skip" onClick={finish}>
              Skip
            </button>
          )}
        </header>
        <div
          ref={track}
          className="welcome-track"
          role="region"
          aria-roledescription="carousel"
          aria-label="Welcome to TaskFlow AI"
          tabIndex={0}
          onScroll={(event) => {
            const element = event.currentTarget;
            if (element.clientWidth)
              setStep(
                Math.max(
                  0,
                  Math.min(
                    slides.length - 1,
                    Math.round(element.scrollLeft / element.clientWidth),
                  ),
                ),
              );
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight') {
              event.preventDefault();
              go(step + 1);
            }
            if (event.key === 'ArrowLeft') {
              event.preventDefault();
              go(step - 1);
            }
          }}
        >
          {slides.map((slide, index) => (
            <section
              key={slide.title}
              className="welcome-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${slides.length}`}
            >
              <div
                className={`welcome-art welcome-art-${index}`}
                aria-hidden="true"
              >
                <span className="welcome-ring" />
                <span className="welcome-ball" />
                <span className="welcome-pill" />
                {index === 0 && <div className="welcome-phone" />}
                {index === 1 && (
                  <div className="welcome-deadlines">
                    <span className="welcome-art-icon">
                      <Clock3 size={30} />
                    </span>
                    <div>
                      <span className="welcome-status warning">
                        <Clock3 size={20} />
                      </span>
                      <span>
                        <strong>Due soon</strong>
                        <i />
                      </span>
                    </div>
                    <div>
                      <span className="welcome-status late">
                        <AlertCircle size={20} />
                      </span>
                      <span>
                        <strong>Needs attention</strong>
                        <i />
                      </span>
                    </div>
                    <div>
                      <span className="welcome-status">
                        <Check size={20} />
                      </span>
                      <span>
                        <strong>Completed</strong>
                        <i />
                      </span>
                    </div>
                  </div>
                )}
                {index === 2 && (
                  <div className="welcome-plan">
                    <span>
                      <Sparkles size={17} /> A plan for your day
                    </span>
                    <div>
                      <Layers3 size={20} />
                      <i />
                      <Check size={18} />
                    </div>
                    <div>
                      <Clock3 size={20} />
                      <i />
                      <Check size={18} />
                    </div>
                    <div>
                      <Sparkles size={20} />
                      <i />
                      <Check size={18} />
                    </div>
                    <small>Illustration only - not a generated plan</small>
                  </div>
                )}
              </div>
              <div className="welcome-copy">
                <h1>{slide.title}</h1>
                <p>{slide.text}</p>
              </div>
            </section>
          ))}
        </div>
        <footer className="welcome-footer">
          <div className="welcome-dots" aria-label="Choose a welcome screen">
            {slides.map((slide, index) => (
              <button
                key={slide.title}
                className={step === index ? 'is-active' : ''}
                aria-label={`Show welcome screen ${index + 1}`}
                aria-pressed={step === index}
                onClick={() => go(index)}
              />
            ))}
          </div>
          <div className="welcome-actions">
            {step > 0 && (
              <button
                className="welcome-back icon-button"
                aria-label="Previous welcome screen"
                onClick={() => go(step - 1)}
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <button
              className="button welcome-next"
              aria-label={last ? 'Get started' : 'Next welcome screen'}
              onClick={() => (last ? finish() : go(step + 1))}
            >
              {last ? 'Get started' : <ArrowRight size={23} />}
            </button>
          </div>
        </footer>
      </div>
    </main>
  );
}
