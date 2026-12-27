import React, { useState } from 'react';
import { User } from '../types';
import { UserIcon } from './icons/UserIcon';
import { MailIcon } from './icons/MailIcon';
import { PhoneIcon } from './icons/PhoneIcon';
import { LockClosedIcon } from './icons/LockClosedIcon';
import { IdentificationIcon } from './icons/IdentificationIcon';
import PendingApprovalModal from './PendingApprovalModal';
import { AuthLayout, ButtonSpinner, FIELD_LABEL, FormNotice, PasswordField, TEXT_LINK, TextField } from './AuthKit';
import { BTN_PRIMARY } from './SplitKit';

type SkillLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

const SKILL_LEVELS: Array<{ id: SkillLevel; label: string }> = [
  { id: 'BEGINNER', label: 'Beginner' },
  { id: 'INTERMEDIATE', label: 'Intermediate' },
  { id: 'ADVANCED', label: 'Advanced' },
];

interface SignUpProps {
  onSignUp: (newUser: Omit<User, 'uid' | 'role' | 'status' | 'avatarUrl'> & { password: string }) => Promise<void>;
  onNavigateToLogin: () => void;
}

const SignUp: React.FC<SignUpProps> = ({ onSignUp, onNavigateToLogin }) => {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('BEGINNER');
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

    if (!name || !username || !email || !password || !phoneNumber || !studentClass) {
        setError("All fields are required.");
        return;
    }

    setIsLoading(true);
    try {
        await onSignUp({ name, username, email, password, studentClass, phoneNumber, skillLevel });
        setMessage('Sign up successful! Your account is pending approval.');
        setIsSignedUp(true);
        setShowPendingModal(true);
        setName('');
        setUsername('');
        setEmail('');
        setStudentClass('');
        setPassword('');
        setPhoneNumber('');
        setSkillLevel('BEGINNER');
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
        eyebrow="Join the club"
        title="Create your account"
        description="A patron approves new members before their first login."
        footer={
          <p className="text-[14px] text-ch-muted">
            Already have an account?{' '}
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
            placeholder="John Doe"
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
            placeholder="johndoe"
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
            placeholder="you@example.com"
            disabled={isLocked}
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <TextField
              id="student-class"
              label="Class"
              icon={<IdentificationIcon />}
              type="text"
              required
              value={studentClass}
              onChange={(e) => setStudentClass(e.target.value)}
              placeholder="Senior 3"
              disabled={isLocked}
            />
            <TextField
              id="phone-number"
              label="Phone"
              icon={<PhoneIcon />}
              type="tel"
              autoComplete="tel"
              required
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+256 7…"
              disabled={isLocked}
            />
          </div>

          <fieldset disabled={isLocked}>
            <legend className={FIELD_LABEL}>Skill level</legend>
            <div className="grid grid-cols-3 border-2 border-ch-rule">
              {SKILL_LEVELS.map((level, index) => {
                const isActive = skillLevel === level.id;
                return (
                  <label key={level.id} className={`relative ${index > 0 ? 'border-l border-ch-divider' : ''}`}>
                    <input
                      type="radio"
                      name="skill-level"
                      checked={isActive}
                      onChange={() => setSkillLevel(level.id)}
                      className="peer sr-only"
                    />
                    <span
                      className={`block cursor-pointer px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-[0.06em] outline-2 outline-offset-[-4px] outline-ch-on-accent transition-colors duration-100 max-sm:px-0 max-sm:text-[10px] max-sm:tracking-normal peer-focus-visible:outline peer-disabled:cursor-not-allowed peer-disabled:opacity-60 ${
                        isActive ? 'bg-ch-accent text-ch-on-accent' : 'text-ch-muted hover:bg-ch-surface hover:text-ch-text'
                      }`}
                    >
                      {level.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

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
                  Creating account…
                </>
              ) : (
                'Create account'
              )}
            </button>
          )}
        </form>
      </AuthLayout>
      <PendingApprovalModal isOpen={showPendingModal} onClose={handleCloseModal} />
    </>
  );
};

export default SignUp;
