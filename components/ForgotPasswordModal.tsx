import React, { useEffect, useState } from 'react';
import { XIcon } from './icons/XIcon';
import { MailIcon } from './icons/MailIcon';
import { LockClosedIcon } from './icons/LockClosedIcon';
import * as api from '../services/apiService';
import { ButtonSpinner, FormNotice, PasswordField, TextField } from './AuthKit';
import { BTN_PRIMARY, EYEBROW } from './SplitKit';

interface ForgotPasswordModalProps {
    isOpen: boolean;
    onClose: () => void;
}

type Step = 'EMAIL' | 'OTP_AND_PASSWORD';

const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ isOpen, onClose }) => {
    const [step, setStep] = useState<Step>('EMAIL');
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const resetState = () => {
        setStep('EMAIL');
        setEmail('');
        setOtp('');
        setNewPassword('');
        setConfirmPassword('');
        setError(null);
        setSuccessMessage(null);
        onClose();
    };

    // Escape closes the dialog, like the close button.
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isLoading) resetState();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    });

    if (!isOpen) return null;

    const handleSendCode = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!email) {
            setError("Please enter your email address.");
            return;
        }

        setIsLoading(true);
        try {
            await api.sendPasswordResetEmail(email);
            setStep('OTP_AND_PASSWORD');
            setSuccessMessage(`Reset code sent to ${email}. Check your inbox.`);
        } catch (err: any) {
            setError(err.message || "Failed to send reset email.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!otp || !newPassword || !confirmPassword) {
            setError("All fields are required.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setIsLoading(true);
        try {
            await api.resetPasswordWithOtp(email, otp, newPassword);
            setSuccessMessage("Password reset successfully! Logging you in...");
            // Short delay to let the user read the success message before the app state updates automatically via auth listener
            setTimeout(() => {
                onClose();
            }, 1500);
        } catch (err: any) {
            setError(err.message || "Failed to reset password. Check the OTP and try again.");
            setIsLoading(false);
        }
    };

    const isEmailStep = step === 'EMAIL';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fade-in">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="reset-password-title"
                className="ch-shell relative w-full max-w-md border-2 border-ch-rule bg-ch-bg"
            >
                <div className="flex items-start justify-between gap-4 border-b-2 border-ch-rule px-6 py-5">
                    <div>
                        <p className={`mb-1.5 ${EYEBROW}`}>Step {isEmailStep ? '1' : '2'} of 2</p>
                        <h3 id="reset-password-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-ch-text">
                            Reset password
                        </h3>
                        <p className="mt-1 text-[13.5px] leading-relaxed text-ch-muted">
                            {isEmailStep
                                ? 'Enter your email and we’ll send you a reset code.'
                                : 'Enter the code from your email and choose a new password.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={resetState}
                        className="-mr-2 flex-none p-2 text-ch-muted transition-colors duration-100 hover:text-ch-text"
                        aria-label="Close"
                    >
                        <XIcon />
                    </button>
                </div>

                <div className="space-y-5 px-6 py-6">
                    {error && <FormNotice tone="error">{error}</FormNotice>}
                    {successMessage && !error && <FormNotice tone="success">{successMessage}</FormNotice>}

                    {isEmailStep ? (
                        <form onSubmit={handleSendCode} className="space-y-5">
                            <TextField
                                id="reset-email"
                                label="Email address"
                                icon={<MailIcon />}
                                type="email"
                                autoComplete="email"
                                required
                                autoFocus
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                disabled={isLoading}
                            />
                            <button type="submit" disabled={isLoading} className={`${BTN_PRIMARY} w-full py-3`}>
                                {isLoading ? <><ButtonSpinner />Sending…</> : 'Send reset code'}
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handleResetPassword} className="space-y-5">
                            <TextField
                                id="otp"
                                label="Reset code"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                required
                                autoFocus
                                value={otp}
                                onChange={(e) => setOtp(e.target.value)}
                                placeholder="123456"
                                maxLength={6}
                                disabled={isLoading}
                                inputClassName="text-center font-mono text-[18px] tracking-[0.4em]"
                            />
                            <PasswordField
                                id="new-password"
                                label="New password"
                                icon={<LockClosedIcon />}
                                autoComplete="new-password"
                                required
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                disabled={isLoading}
                            />
                            <PasswordField
                                id="confirm-new-password"
                                label="Confirm password"
                                icon={<LockClosedIcon />}
                                autoComplete="new-password"
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                disabled={isLoading}
                            />
                            <button type="submit" disabled={isLoading} className={`${BTN_PRIMARY} w-full py-3`}>
                                {isLoading ? <><ButtonSpinner />Resetting…</> : 'Reset password and log in'}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ForgotPasswordModal;
