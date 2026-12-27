import React, { useState } from 'react';
import { MailIcon } from './icons/MailIcon';
import { LockClosedIcon } from './icons/LockClosedIcon';
import ForgotPasswordModal from './ForgotPasswordModal';
import { AuthLayout, ButtonSpinner, FormNotice, PasswordField, TEXT_LINK, TextField } from './AuthKit';
import { BTN_PRIMARY, BTN_SECONDARY } from './SplitKit';

interface LoginProps {
  onLogin: (email: string, password?: string) => Promise<void>;
  onNavigateToSignUp: () => void;
  onNavigateToPatronLogin: () => void;
  onNavigateToFreeRunner: () => void;
}

const Login: React.FC<LoginProps> = ({ onLogin, onNavigateToSignUp, onNavigateToPatronLogin, onNavigateToFreeRunner }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await onLogin(email, password);
    } catch (err: any) {
      setError(err.message || 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <AuthLayout
        eyebrow="Member login"
        title="Welcome back"
        description="Log in to pick up where you left off."
        footer={
          <div className="space-y-5">
            <p className="text-[14px] text-ch-muted">
              New to the club?{' '}
              <button type="button" onClick={onNavigateToSignUp} className={TEXT_LINK}>
                Create an account
              </button>
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={onNavigateToFreeRunner} className={BTN_SECONDARY}>
                <span aria-hidden="true" className="h-2 w-2 bg-ch-accent" />
                Open Code Runner
              </button>
              <button
                type="button"
                onClick={onNavigateToPatronLogin}
                className="text-[12.5px] font-semibold text-ch-muted transition-colors duration-100 hover:text-ch-text"
              >
                Patron? <span className="underline underline-offset-4">Log in here</span>
              </button>
            </div>
          </div>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <TextField
            id="email"
            name="email"
            label="Email address"
            icon={<MailIcon />}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            disabled={isLoading}
          />

          <PasswordField
            id="password"
            name="password"
            label="Password"
            icon={<LockClosedIcon />}
            labelAside={
              <button
                type="button"
                onClick={() => setIsForgotModalOpen(true)}
                className={`mb-1.5 text-[12px] ${TEXT_LINK}`}
              >
                Forgot password?
              </button>
            }
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isLoading}
          />

          {error && <FormNotice tone="error">{error}</FormNotice>}

          <button type="submit" disabled={isLoading} className={`${BTN_PRIMARY} w-full py-3 text-[14px]`}>
            {isLoading ? (
              <>
                <ButtonSpinner />
                Logging in…
              </>
            ) : (
              'Log in'
            )}
          </button>
        </form>
      </AuthLayout>
      <ForgotPasswordModal isOpen={isForgotModalOpen} onClose={() => setIsForgotModalOpen(false)} />
    </>
  );
};

export default Login;
