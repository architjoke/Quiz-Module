import { ArrowRight, BookOpenCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiRequestError } from '../../lib/api';
import '../../styles/auth.css';
import { useAuthStore } from './auth.store';

type AuthValues = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
};

function passwordClientError(password: string): string | undefined {
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (!/[a-z]/.test(password)) return 'Password must contain a lowercase letter.';
  if (!/[A-Z]/.test(password)) return 'Password must contain an uppercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must contain a number.';
  return undefined;
}

function formatApiDetails(details: unknown): string | undefined {
  if (!Array.isArray(details)) return undefined;
  const messages = details
    .map((item) => {
      if (item && typeof item === 'object' && 'message' in item) {
        return String((item as { message: unknown }).message);
      }
      return null;
    })
    .filter(Boolean);
  return messages.length ? messages.join(' ') : undefined;
}

function AuthPage() {
  const isRegister = useLocation().pathname === '/register';
  const navigate = useNavigate();
  const status = useAuthStore((state) => state.status);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const [values, setValues] = useState<AuthValues>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof AuthValues, string>>>({});
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === 'idle') void bootstrap();
  }, [status, bootstrap]);

  const updateField = (field: keyof AuthValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setMessage('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: Partial<Record<keyof AuthValues, string>> = {};

    if (isRegister && !values.name.trim()) nextErrors.name = 'Enter your name.';
    if (!values.email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!values.password) nextErrors.password = 'Enter your password.';
    else if (isRegister) {
      const passwordError = passwordClientError(values.password);
      if (passwordError) nextErrors.password = passwordError;
    }
    if (isRegister && !values.confirmPassword) {
      nextErrors.confirmPassword = 'Confirm your password.';
    } else if (isRegister && values.password !== values.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setMessage('');
      return;
    }

    setSubmitting(true);
    setMessage('');
    try {
      if (isRegister) {
        await register(values.name.trim(), values.email.trim(), values.password);
      } else {
        await login(values.email.trim(), values.password);
      }
      navigate('/student/dashboard', { replace: true });
    } catch (error) {
      const details =
        error instanceof ApiRequestError ? formatApiDetails(error.details) : undefined;
      setMessage(
        details ??
          (error instanceof Error ? error.message : 'Authentication failed. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'authenticated') {
    return <Navigate to="/student/dashboard" replace />;
  }

  return (
    <main className="auth-page">
      <section className="auth-page__intro" aria-label="CMA study platform">
        <Link className="auth-page__brand" to="/login">
          <span className="auth-page__mark" aria-hidden="true">
            <BookOpenCheck size={21} />
          </span>
          <span>
            Clearpath <small>CMA STUDY</small>
          </span>
        </Link>
        <div className="auth-page__intro-copy">
          <span className="auth-page__eyebrow">A clearer way to prepare</span>
          <h1>Make your next study session count.</h1>
          <p>
            A focused space for your CMA learning journey, built around steady progress and
            purposeful practice.
          </p>
        </div>
        <span className="auth-page__intro-foot">US CMA · PART 1 &amp; PART 2</span>
      </section>

      <section className="auth-page__form-side">
        <div className="auth-page__form-wrap">
          <div className="auth-page__mobile-brand">
            <span className="auth-page__mark" aria-hidden="true">
              <BookOpenCheck size={20} />
            </span>
            Clearpath
          </div>
          <span className="auth-page__eyebrow">{isRegister ? 'GET STARTED' : 'WELCOME BACK'}</span>
          <h2>{isRegister ? 'Create your account' : 'Sign in to your study space'}</h2>
          <p className="auth-page__description">
            {isRegister
              ? 'Set up your space to begin preparing for the CMA exam.'
              : 'Pick up where you left off in your CMA preparation.'}
          </p>

          <form
            className="auth-page__form"
            onSubmit={(event) => void handleSubmit(event)}
            noValidate
          >
            {isRegister && (
              <div className="form-field">
                <label htmlFor="auth-name">Full name</label>
                <input
                  autoComplete="name"
                  id="auth-name"
                  name="name"
                  required
                  value={values.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'auth-name-error' : undefined}
                />
                {errors.name && (
                  <span className="form-field__error" id="auth-name-error" role="alert">
                    {errors.name}
                  </span>
                )}
              </div>
            )}
            <div className="form-field">
              <label htmlFor="auth-email">Email address</label>
              <input
                autoComplete="email"
                id="auth-email"
                name="email"
                required
                type="email"
                value={values.email}
                onChange={(event) => updateField('email', event.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'auth-email-error' : undefined}
              />
              {errors.email && (
                <span className="form-field__error" id="auth-email-error" role="alert">
                  {errors.email}
                </span>
              )}
            </div>
            <div className="form-field">
              <label htmlFor="auth-password">Password</label>
              <input
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                id="auth-password"
                name="password"
                required
                type="password"
                value={values.password}
                onChange={(event) => updateField('password', event.target.value)}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'auth-password-error' : undefined}
              />
              {errors.password && (
                <span className="form-field__error" id="auth-password-error" role="alert">
                  {errors.password}
                </span>
              )}
            </div>
            {isRegister && (
              <div className="form-field">
                <label htmlFor="auth-confirm-password">Confirm password</label>
                <input
                  autoComplete="new-password"
                  id="auth-confirm-password"
                  name="confirmPassword"
                  required
                  type="password"
                  value={values.confirmPassword}
                  onChange={(event) => updateField('confirmPassword', event.target.value)}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword ? 'auth-confirm-password-error' : undefined
                  }
                />
                {errors.confirmPassword && (
                  <span className="form-field__error" id="auth-confirm-password-error" role="alert">
                    {errors.confirmPassword}
                  </span>
                )}
              </div>
            )}
            <button
              className="button button--primary auth-page__submit"
              type="submit"
              disabled={submitting || status === 'loading'}
            >
              {submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
            {message && (
              <p className="form-message" role="alert">
                {message}
              </p>
            )}
          </form>

          <p className="auth-page__switch">
            {isRegister ? 'Already have an account?' : 'New to CMA preparation?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
          <p className="auth-page__fine-print">
            {isRegister
              ? 'Use a password with at least 8 characters, including upper and lowercase letters and a number.'
              : 'Your session uses a secure cookie so you stay signed in while studying.'}
          </p>
        </div>
      </section>
    </main>
  );
}

export default AuthPage;
