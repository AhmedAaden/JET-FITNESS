import { useEffect, useRef } from 'react';
import { ArrowRight, Check, Dumbbell, Shield, Users, X } from 'lucide-react';
import type { UserRole } from '../shared/types.ts';

interface PortalSelectorModalProps {
  open: boolean;
  gymName?: string;
  selectedPortal?: UserRole;
  onSelect: (role: UserRole) => void;
  onClose: () => void;
}

interface PortalOption {
  id: UserRole;
  title: string;
  summary: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PORTAL_OPTIONS: PortalOption[] = [
  {
    id: 'client',
    title: 'Client Portal',
    summary: 'Workouts, form videos, class bookings, and member offers.',
    detail: 'Track sets, follow coach demos, and check in with QR.',
    icon: Dumbbell,
  },
  {
    id: 'coach',
    title: 'Coach Portal',
    summary: 'Client rosters, plan builder, AI Plan Studio, and video uploads.',
    detail: 'Assign programs, review adherence, and guide form.',
    icon: Users,
  },
  {
    id: 'admin',
    title: 'Admin Portal',
    summary: 'Staff roles, memberships, website ads, leads, and audit logs.',
    detail: 'Manage club permissions, settings, and access checks.',
    icon: Shield,
  },
];

export function PortalSelectorModal({
  open,
  gymName = 'JET FITNESS',
  selectedPortal,
  onSelect,
  onClose,
}: PortalSelectorModalProps) {
  const firstButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    firstButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-selector-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <p className="text-xs font-medium text-[#16A34A]">{gymName}</p>
            <h2
              id="portal-selector-title"
              className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F172A]"
            >
              Select Your Portal
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Choose where you want to sign in. Your account role will be verified after login.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close portal selector"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Three Balanced Single-Elevation Portal Cards */}
        <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3 sm:gap-4 sm:p-7">
          {PORTAL_OPTIONS.map((option, index) => {
            const Icon = option.icon;
            const active = selectedPortal === option.id;
            return (
              <button
                key={option.id}
                ref={index === 0 ? firstButtonRef : undefined}
                type="button"
                onClick={() => onSelect(option.id)}
                className={`group flex min-h-[168px] flex-col justify-between rounded-xl border p-5 text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-offset-2 ${
                  active
                    ? 'border-[#16A34A] bg-[#F0FDF4]/60'
                    : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#16A34A] hover:bg-[#F8FAFC]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                        active
                          ? 'bg-[#16A34A] text-white'
                          : 'bg-[#F8FAFC] text-[#0F172A] group-hover:bg-[#16A34A] group-hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    {active && <Check className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />}
                  </div>

                  <h3 className="mt-4 font-display text-base font-bold text-[#0F172A]">
                    {option.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                    {option.summary}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs font-semibold text-[#16A34A]">
                  <span className="whitespace-nowrap">Continue</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>

        <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-xs text-[#64748B] sm:px-7">
          Accounts are strictly verified against their registered {gymName} portal role on the server.
        </div>
      </div>
    </div>
  );
}
