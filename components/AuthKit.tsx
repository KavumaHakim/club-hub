import React, { useState } from 'react';
import MatrixRain from './MatrixRain';
import { EyeIcon } from './icons/EyeIcon';
import { EyeOffIcon } from './icons/EyeOffIcon';
import { EYEBROW } from './SplitKit';

// Shared pieces of the signed-out screens (log in, sign up, patron access,
// password reset), drawn in the same flat "Split" language as the shell:
// ch-* tokens, zero radius, 2px rules and one accent.

/** Uppercase field label. */
export const FIELD_LABEL = 'mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-ch-muted';

/** Flat input: a 2px divider that turns accent on focus. */
export const FIELD_INPUT =
    'block w-full border-2 border-ch-divider bg-ch-bg py-2.5 text-[14px] text-ch-text placeholder:text-ch-muted transition-colors duration-100 hover:border-ch-rule focus:border-ch-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

/** Inline text action, such as "Sign up" or "Forgot password?". */
export const TEXT_LINK =
    'font-extrabold text-ch-accent underline-offset-4 transition-colors duration-100 hover:text-ch-accent-deep hover:underline';

/**
 * Two-pane signed-out layout. The left pane is the brand (matrix rain behind
 * a headline, as in the sidebar) and only shows on wide screens; the right
 * pane holds the form. Narrow screens get a ruled brand bar instead.
 */
export const AuthLayout: React.FC<{
    eyebrow: string;
    title: React.ReactNode;
    description?: React.ReactNode;
    panelEyebrow?: string;
    panelTitle?: React.ReactNode;
    panelLead?: React.ReactNode;
    footer?: React.ReactNode;
    children: React.ReactNode;
}> = ({
    eyebrow,
    title,
    description,
    panelEyebrow = 'Naggalama ICT Club',
    panelTitle = <>Code.<br />Connect.<br />Create.</>,
    panelLead = 'Challenges, duels, projects and chat for the club, all in one place.',
    footer,
    children,
}) => (
    <div className="ch-shell flex h-full min-h-0 overflow-hidden">
        <aside className="relative hidden w-[44%] max-w-[560px] flex-none flex-col justify-between overflow-hidden border-r-2 border-ch-rule lg:flex">
            <div className="pointer-events-none absolute inset-0 z-0">
                <MatrixRain dim={0.4} />
            </div>
            <div className="relative z-10 border-b-2 border-ch-rule bg-ch-bg px-10 py-6">
                <Wordmark />
            </div>
            {/* The rain shows only in the band between the two solid blocks,
                so it never runs behind text. */}
            <div className="relative z-10 border-t-2 border-ch-rule bg-ch-bg px-10 py-10">
                <p className={`mb-4 ${EYEBROW}`}>{panelEyebrow}</p>
                <h2 className="text-[52px] font-extrabold leading-[0.95] tracking-[-0.04em] text-ch-text">{panelTitle}</h2>
                <p className="mt-6 max-w-[36ch] border-l-2 border-ch-accent pl-4 text-[15px] leading-relaxed text-ch-muted">
                    {panelLead}
                </p>
            </div>
        </aside>

        <main className="ch-scroll flex min-w-0 flex-1 flex-col overflow-y-auto">
            <div className="flex-none border-b-2 border-ch-rule px-6 py-5 lg:hidden">
                <Wordmark />
            </div>
            <div className="flex flex-1 items-start justify-center px-6 pb-24 pt-10 sm:items-center sm:py-12">
                <div className="w-full max-w-[420px]">
                    <div className="mb-8 border-b-2 border-ch-rule pb-6">
                        <p className={`mb-2 ${EYEBROW}`}>{eyebrow}</p>
                        <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.02em] text-ch-text">{title}</h1>
                        {description && <p className="mt-2 text-[14.5px] leading-relaxed text-ch-muted">{description}</p>}
                    </div>
                    {children}
                    {footer && <div className="mt-8 border-t-2 border-ch-rule pt-6">{footer}</div>}
                </div>
            </div>
        </main>
    </div>
);

/** The CLUBHUB wordmark, as it appears at the top of the sidebar. */
export const Wordmark: React.FC = () => (
    <div className="flex flex-col">
        <span className="text-[18px] font-extrabold leading-none tracking-[-0.02em] text-ch-text">CLUBHUB</span>
        <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-ch-muted">Naggalama ICT</span>
    </div>
);

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'>;

/** Labelled input with an optional leading icon and a trailing slot. */
export const TextField: React.FC<
    InputProps & {
        id: string;
        label: React.ReactNode;
        icon?: React.ReactNode;
        labelAside?: React.ReactNode;
        trailing?: React.ReactNode;
        inputClassName?: string;
    }
> = ({ id, label, icon, labelAside, trailing, inputClassName = '', ...inputProps }) => (
    <div>
        <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={id} className={FIELD_LABEL}>{label}</label>
            {labelAside}
        </div>
        <div className="relative">
            {icon && (
                <span className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-ch-muted [&_svg]:h-[18px] [&_svg]:w-[18px]">
                    {icon}
                </span>
            )}
            <input
                id={id}
                className={`${FIELD_INPUT} ${icon ? 'pl-10' : 'pl-3'} ${trailing ? 'pr-11' : 'pr-3'} ${inputClassName}`}
                {...inputProps}
            />
            {trailing && <span className="absolute inset-y-0 right-0 flex items-center">{trailing}</span>}
        </div>
    </div>
);

/** Password input with its own show / hide toggle. */
export const PasswordField: React.FC<
    Omit<InputProps, 'type'> & { id: string; label: React.ReactNode; icon?: React.ReactNode; labelAside?: React.ReactNode }
> = props => {
    const [isVisible, setIsVisible] = useState(false);
    return (
        <TextField
            {...props}
            type={isVisible ? 'text' : 'password'}
            trailing={
                <button
                    type="button"
                    onClick={() => setIsVisible(v => !v)}
                    aria-label={isVisible ? 'Hide password' : 'Show password'}
                    aria-pressed={isVisible}
                    className="flex h-full w-11 items-center justify-center text-ch-muted transition-colors duration-100 hover:text-ch-text [&_svg]:h-[18px] [&_svg]:w-[18px]"
                >
                    {isVisible ? <EyeOffIcon /> : <EyeIcon />}
                </button>
            }
        />
    );
};

/** Error or confirmation line under a form. Errors are announced at once. */
export const FormNotice: React.FC<{ tone: 'error' | 'success'; children: React.ReactNode }> = ({ tone, children }) =>
    tone === 'error' ? (
        <div role="alert" className="border-l-2 border-red-600 bg-red-600/10 px-4 py-3 text-[13.5px] font-semibold text-red-700 dark:border-red-400 dark:text-red-300">
            {children}
        </div>
    ) : (
        <div role="status" className="border-l-2 border-ch-accent bg-ch-accent-soft px-4 py-3 text-[13.5px] font-semibold text-ch-text">
            {children}
        </div>
    );

/** Small square spinner for buttons that are waiting on the server. */
export const ButtonSpinner: React.FC = () => (
    <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-spin border-2 border-current border-t-transparent" />
);
