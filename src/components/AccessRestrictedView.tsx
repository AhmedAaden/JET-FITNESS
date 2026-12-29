import { ArrowRight, LogOut, ShieldAlert } from 'lucide-react';
import type { UserRole } from '../shared/types.ts';
import { BrandMark } from './BrandMark.tsx';

interface AccessRestrictedViewProps {
  gymName?: string;
  logoUrl?: string;
  attemptedPortal: UserRole;
  registeredPortal: UserRole;
  userEmail: string;
  onGoToRegisteredPortal: () => void;
  onSignOut: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  client: 'Client',
  coach: 'Coach',
  admin: 'Admin',
};

export function AccessRestrictedView({
  gymName = 'JET FITNESS',
  logoUrl,
  attemptedPortal,
  registeredPortal,
  userEmail,
  onGoToRegisteredPortal,
  onSignOut,
}: AccessRestrictedViewProps) {
  const attemptedLabel = ROLE_LABELS[attemptedPortal];
  const registeredLabel = ROLE_LABELS[registeredPortal];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="h-16 border-b border-[#E2E8F0] bg-[#FFFFFF] px-4 sm:px-8 flex items-center justify-between">
        <BrandMark name={gymName} logoUrl={logoUrl} size="md" />
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-[#DC2626]">
            <ShieldAlert className="h-5 w-5" />
          </div>

          <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            <span className="font-medium text-[#0F172A]">{userEmail}</span> is registered as a{' '}
            <span className="font-semibold text-[#0F172A]">{registeredLabel}</span> and cannot open
            the <span className="font-semibold text-[#0F172A]">{attemptedLabel} Portal</span>.
          </p>

          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#991B1B] leading-relaxed">
            This portal requires verified {attemptedLabel} access on the server. If you need
            different portal access, contact a {gymName} administrator.
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onGoToRegisteredPortal}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#15803D] cursor-pointer whitespace-nowrap"
            >
              <span>Open {registeredLabel} Portal</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
            >
              Choose another account
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
