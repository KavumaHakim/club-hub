import React, { useState } from 'react';
import { User } from '../types';
import { UserIcon } from './icons/UserIcon';
import { MailIcon } from './icons/MailIcon';
import { PhoneIcon } from './icons/PhoneIcon';
import { LockClosedIcon } from './icons/LockClosedIcon';
import { IdentificationIcon } from './icons/IdentificationIcon';
import PendingApprovalModal from './PendingApprovalModal';
import { AuthLayout, ButtonSpinner, FormNotice, PasswordField, TEXT_LINK, TextField } from './AuthKit';
import { BTN_PRIMARY } from './SplitKit';

interface PatronSignUpProps {
  onSignUp: (newUser: Omit<User, 'uid' | 'role' | 'status' | 'avatarUrl'> & { password: string }) => Promise<void>;
  onNavigateToLogin: () => void;
}

const optional = (label: string) => (
  <>
    {label} <span className="font-semibold normal-case tracking-normal">(optional)</span>
  </>
);

const PatronSignUp: React.FC<PatronSignUpProps> = ({ onSignUp, onNavigateToLogin }) => {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSignedUp, setIsSignedUp] = useState(false);
  const [showPendingModal, setShowPendingModal] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!name || !username || !email || !password) {
        setError("All fields are required.");
        return;
    }

    setIsLoading(true);
    try {
        await onSignUp({ name, username, email, password, studentClass, phoneNumber });
        setMessage('Registration successful! Your account is pending approval.');
        setIsSignedUp(true);
        setShowPendingModal(true);
        setName('');
        setUsername('');
        setEmail('');
        setStudentClass('');
        setPassword('');
        setPhoneNumber('');
    } catch (err: any) {
        setError(err.message || 'An unknown error occurred.');
    } finally {
        setIsLoading(false);
    }
  };

  const handleCloseModal = () => {
      setShowPendingModal(false);
      onNavigateToLogin();
  };

  const isLocked = isLoading || isSignedUp;

  return (
    <>
      <AuthLayout
        eyebrow="Patron portal"
        title="Patron registration"
        description="Create an account to manage the club."
        panelEyebrow="Patron portal"
        panelTitle={<>Run the<br />club from<br />one desk.</>}
        panelLead="Approve members, set challenges, grade work and keep attendance."
        footer={
          <p className="text-[14px] text-ch-muted">
            Already a patron?{' '}
            <button type="button" onClick={onNavigateToLogin} className={TEXT_LINK}>
              Log in
            </button>
          </p>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <TextField
            id="name"
            label="Full name"
            icon={<UserIcon />}
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Dr. Jane Smith"
            disabled={isLocked}
          />

          <TextField
            id="username"
            label="Username"
            icon={<span className="text-[15px] font-extrabold">@</span>}
            type="text"
            autoComplete="nickname"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="jane.smith"
            disabled={isLocked}
          />

          <TextField
            id="email"
            label="Email"
            icon={<MailIcon />}
            type="email"
            autoComplete="username" // members log in with their email, so that is what browsers should save
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@school.edu"
            disabled={isLocked}
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <TextField
              id="phone-number"
              label={optional('Phone')}
              icon={<PhoneIcon />}
              type="tel"
              autoComplete="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+256 7…"
              disabled={isLocked}
            />
            <TextField
              id="student-class"
              label={optional('Class')}
              icon={<IdentificationIcon />}
              type="text"
              value={studentClass}
              onChange={(e) => setStudentClass(e.target.value)}
              placeholder="Senior 3"
              disabled={isLocked}
            />
          </div>

          <PasswordField
            id="password"
            label="Password"
            icon={<LockClosedIcon />}
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isLocked}
          />

          {message && <FormNotice tone="success">{message}</FormNotice>}
          {error && <FormNotice tone="error">{error}</FormNotice>}

          {!isSignedUp && (
            <button type="submit" disabled={isLoading} className={`${BTN_PRIMARY} w-full py-3 text-[14px]`}>
              {isLoading ? (
                <>
                  <ButtonSpinner />
                  Registering…
                </>
              ) : (
                'Register as patron'
              )}
            </button>
          )}
        </form>
      </AuthLayout>
      <PendingApprovalModal isOpen={showPendingModal} onClose={handleCloseModal} />
    </>
  );
};

export default PatronSignUp;
