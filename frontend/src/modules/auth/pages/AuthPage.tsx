import { Check, Eye, EyeOff, Layers3, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';

export function AuthPage({ register = false }: { register?: boolean }) {
  const { user, authenticate, tryDemo } = useAuth();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (user) return <Navigate to="/dashboard" replace />;
  return (
    <div className="auth-page">
      <aside className="auth-story">
        <div className="brand">
          <Layers3 /> TaskFlow <span>AI</span>
        </div>
        <div>
          <span className="eyebrow">LESS OVERWHELM. MORE MOMENTUM.</span>
          <h1>Organize your tasks efficiently.</h1>
          <p>
            One thoughtful space for your tasks, your time, and everything
            you're working toward.
          </p>
          <div className="auth-floating-cards" aria-hidden="true">
            <div className="floating-task">
              <Check />
              <span>
                <strong>Plan your next big idea</strong>
                <small>One clear step at a time</small>
              </span>
            </div>
            <div className="floating-task">
              <Layers3 />
              <span>
                <strong>A little more focused</strong>
                <small>Tasks, time, and priorities in harmony</small>
              </span>
            </div>
            <div className="floating-task">
              <Sparkles />
              <span>
                <strong>Make room for meaningful work</strong>
              </span>
            </div>
          </div>
        </div>
        <span className="muted">Built for a more intentional workday.</span>
      </aside>
      <main className="auth-main">
        <div className="auth-form">
          <div className="brand mobile-brand">
            <Layers3 /> TaskFlow AI
          </div>
          <h1>{register ? 'Make room for progress.' : 'Welcome back.'}</h1>
          <p className="muted">
            {register
              ? 'Create your account and find your flow.'
              : 'A fresh perspective on everything ahead.'}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setBusy(true);
              setError('');
              try {
                await authenticate(
                  String(data.get('email')),
                  String(data.get('password')),
                  register ? String(data.get('name')).trim() : undefined,
                );
                navigate('/dashboard');
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {register && (
              <label>
                Your name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  pattern=".*\S.*"
                  placeholder="Joud"
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <div className="password-input">
                <input
                  name="password"
                  type={visible ? 'text' : 'password'}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  minLength={register ? 8 : 1}
                  required
                  placeholder={
                    register ? 'At least 8 characters' : 'Enter your password'
                  }
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            {error && <ErrorMessage message={error} />}
            <button className="button full" disabled={busy}>
              {busy
                ? 'Please wait...'
                : register
                  ? 'Create account'
                  : 'Log in to your workspace'}
            </button>
          </form>
          {import.meta.env.DEV && !register && (
            <div className="demo-login">
              <button
                type="button"
                className="button secondary full"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await tryDemo();
                    navigate('/dashboard');
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Sparkles size={17} /> Try Demo
              </button>
              <p className="muted">
                Development only - mock tasks and illustrative AI
                recommendations. No account needed.
              </p>
            </div>
          )}
          <p className="auth-switch">
            {register ? 'Already have an account?' : 'New to TaskFlow?'}{' '}
            <Link to={register ? '/login' : '/register'}>
              {register ? 'Log in' : 'Create an account'}
            </Link>
          </p>
          <div className="auth-foot">
            <Check size={15} /> A calmer workday starts here.
          </div>
        </div>
      </main>
    </div>
  );
}
