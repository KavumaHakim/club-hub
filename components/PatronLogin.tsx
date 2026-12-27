import React, { useState } from 'react';
import { MailIcon } from './icons/MailIcon';
import { LockClosedIcon } from './icons/LockClosedIcon';
import ForgotPasswordModal from './ForgotPasswordModal';
import { AuthLayout, ButtonSpinner, FormNotice, PasswordField, TEXT_LINK, TextField } from './AuthKit';
import { BTN_PRIMARY, BTN_SECONDARY } from './SplitKit';

interface PatronLoginProps {
  onLogin: (email: string, password?: string) => Promise<void>;
  onNavigateToLogin: () => void;
  onNavigateToSignUp: () => void;
}

const PatronLogin: React.FC<PatronLoginProps> = ({ onLogin, onNavigateToLogin, onNavigateToSignUp }) => {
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
        eyebrow="Patron portal"
        title="Patron login"
        description="Manage the club's activities and members."
        panelEyebrow="Patron portal"
        panelTitle={<>Run the<br />club from<br />one desk.</>}
        panelLead="Approve members, set challenges, grade work and keep attendance."
        footer={
          <div className="space-y-5">
            <p className="text-[14px] text-ch-muted">
              New patron?{' '}
              <button type="button" onClick={onNavigateToSignUp} className={TEXT_LINK}>
                Register here
              </button>
            </p>
            <button type="button" onClick={onNavigateToLogin} disabled={isLoading} className={`${BTN_SECONDARY} w-full`}>
              Back to member login
            </button>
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
            placeholder="patron@school.edu"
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
                Verifying…
              </>
            ) : (
              'Open the portal'
            )}
          </button>
        </form>
      </AuthLayout>
      <ForgotPasswordModal isOpen={isForgotModalOpen} onClose={() => setIsForgotModalOpen(false)} />
    </>
  );
};

export default PatronLogin;
