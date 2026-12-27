import React, { useEffect, useRef } from 'react';
import { Wordmark } from './AuthKit';
import CodeGlobe from './CodeGlobe';
import { BTN_PRIMARY, BTN_SECONDARY } from './SplitKit';

interface WelcomeProps {
  onNavigateToLogin: () => void;
  onNavigateToSignUp: () => void;
  onNavigateToPatronLogin: () => void;
  onNavigateToFreeRunner: () => void;
}

const CONTAINER = 'mx-auto w-full max-w-[1360px] px-5 sm:px-10';

const Welcome: React.FC<WelcomeProps> = ({ onNavigateToLogin, onNavigateToSignUp, onNavigateToPatronLogin, onNavigateToFreeRunner }) => {
  // The document itself never scrolls (see index.html), so this element does. Focusing
  // it lets the arrow, Space and Page keys work before anything is clicked.
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => scrollerRef.current?.focus({ preventScroll: true }), []);

  return (
    <div ref={scrollerRef} tabIndex={-1} className="ch-shell ch-scroll flex h-full flex-col overflow-y-auto overflow-x-hidden outline-none">
      <header className={`${CONTAINER} flex flex-none items-center justify-between gap-3 py-4`}>
        <Wordmark />
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-3">
          <button
            type="button"
            onClick={onNavigateToPatronLogin}
            className="whitespace-nowrap px-1.5 py-3 text-[14px] font-medium underline-offset-4 hover:underline sm:px-3"
          >
            Patron access
          </button>
          <button type="button" onClick={onNavigateToLogin} className={`${BTN_SECONDARY} whitespace-nowrap max-sm:px-3`}>
            Log in
          </button>
        </nav>
      </header>

      <main className={`${CONTAINER} grid flex-1 items-center gap-10 py-8 lg:grid-cols-[5fr_6fr] lg:gap-8 lg:py-4`}>
        <div className="min-w-0">
          <h1 className="text-[44px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[64px] xl:text-[76px]">
            Write code from Naggalama
          </h1>
          <p className="mt-6 max-w-[36ch] text-pretty text-[18px] leading-[1.55]">
            Challenges, live duels, games and projects for the ICT Club at St. Joseph’s SSS
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={onNavigateToSignUp} className={`${BTN_PRIMARY} px-6 py-3.5 text-[15px]`}>
              Create an account
            </button>
            <button type="button" onClick={onNavigateToFreeRunner} className={`${BTN_SECONDARY} px-6 py-3 text-[15px]`}>
              Open the Code Runner
            </button>
          </div>
        </div>
        <CodeGlobe className="mx-auto aspect-square w-full max-w-[440px] lg:max-w-[min(100%,calc(100dvh-196px))]" />
      </main>

      <footer className={`${CONTAINER} flex flex-none flex-col gap-1 py-5 text-[13px] sm:flex-row sm:justify-between`}>
        <p>&copy; {new Date().getFullYear()} ICT Club Hub, Naggalama</p>
        <p>Designed &amp; developed by HAKIM</p>
      </footer>
    </div>
  );
};

export default Welcome;
