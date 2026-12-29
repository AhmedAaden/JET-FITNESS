import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
  Shield,
  ShieldAlert,
  User,
  Users,
  Video,
} from 'lucide-react';
import {
  formatFirebaseAuthError,
  resetPasswordWithEmail,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  signInWithMicrosoft,
  signUpWithEmail,
} from '../lib/firebase.ts';
import type { PortalMismatchError, UserRole } from '../shared/types.ts';
import { BrandMark } from './BrandMark.tsx';

interface AuthGateProps {
  errorMessage?: string | null;
  portalMismatchError?: PortalMismatchError | null;
  selectedPortal: UserRole;
  initialEmail?: string;
  verifyingPortal?: boolean;
  gymName?: string;
  logoUrl?: string;
  onOpenWebsite?: () => void;
  onOpenPortalModal: () => void;
  onSelectPortal: (role: UserRole) => void;
  onClearMismatch?: () => void;
  onSwitchToRegisteredPortal?: (registeredPortal: UserRole, email: string) => void;
  onAuthAttemptStart?: (targetPortal: UserRole) => void;
  onAuthAttemptCancel?: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';
type BusyAction = 'email' | 'reset' | 'google' | 'apple' | 'microsoft' | null;

interface PortalMeta {
  id: UserRole;
  label: string;
  headline: string;
  heroTitle: string;
  heroSummary: string;
  imageUrl: string;
  imageAlt: string;
  description: string;
  features: Array<{
    icon: React.ComponentType<{ className?: string }>;
    text: string;
  }>;
  accessNote: string;
}

const PORTALS: PortalMeta[] = [
  {
    id: 'client',
    label: 'Client',
    headline: 'Client Portal',
    heroTitle: 'Train with exact form and measurable weekly progress.',
    heroSummary:
      'Watch coach-demonstrated videos in slow motion, log completed sets, book classes, check in with QR, and claim exclusive JET FITNESS partner offers.',
    imageUrl: '/src/assets/images/thumb_barbell_squat_1798273398940.jpg',
    imageAlt: 'Strength training squat session inside JET FITNESS',
    description:
      'Access your assigned workout program, demonstration videos, class bookings, and member perks.',
    features: [
      { icon: Video, text: 'Step-by-step form videos with slow-motion replay' },
      { icon: ClipboardList, text: 'Track completed sets, weights, reps, and notes' },
      { icon: CheckCircle2, text: 'Book weekly classes and claim partner deals' },
    ],
    accessNote: 'New members register automatically in the Client Portal.',
  },
  {
    id: 'coach',
    label: 'Coach',
    headline: 'Coach Portal',
    heroTitle: 'Build structured plans and guide every rep with video.',
    heroSummary:
      'Upload real MP4, WebM, or MOV form guides, mark coaching checkpoints, assign multi-day blocks to clients, and monitor training adherence.',
    imageUrl: '/src/assets/images/thumb_overhead_press_1798273400697.jpg',
    imageAlt: 'Coach demonstrating overhead dumbbell press technique at JET FITNESS',
    description:
      'Manage your client roster, upload demonstration videos, build workout blocks, and publish member promotions.',
    features: [
      { icon: Video, text: 'Upload form clips with timestamped checkpoints' },
      { icon: ClipboardList, text: 'Author and assign multi-day strength programs' },
      { icon: Users, text: 'Monitor client logs, rosters, and offers' },
    ],
    accessNote: 'Verified against your registered Coach account role on the server.',
  },
  {
    id: 'admin',
    label: 'Admin',
    headline: 'Admin Portal',
    heroTitle: 'Operate every floor, team role, and revenue stream.',
    heroSummary:
      'Oversee memberships, staff permissions, class capacity, promotions, and access audit logs across the entire JET FITNESS club from one dashboard.',
    imageUrl: '/src/assets/images/thumb_cable_row_1798273400597.jpg',
    imageAlt: 'JET FITNESS training floor and studio coaching environment',
    description:
      'Full club administration including staff role privileges, subscriptions, scheduling, and website ads.',
    features: [
      { icon: Shield, text: 'Configure Coach, Client, and Admin permissions' },
      { icon: Users, text: 'Manage memberships, renewals, and attendance' },
      { icon: Globe, text: 'Control live ads and offers on the public site' },
    ],
    accessNote: 'Restricted to server-verified Admin accounts with audit logging.',
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  client: 'Client',
  coach: 'Coach',
  admin: 'Admin',
};

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16.365 12.663c-.022-2.275 1.856-3.368 1.94-3.42-1.057-1.547-2.703-1.758-3.287-1.782-1.399-.142-2.732.823-3.443.823-.71 0-1.807-.802-2.971-.78-1.529.023-2.938.89-3.725 2.26-1.588 2.754-.406 6.835 1.14 9.07.756 1.093 1.658 2.322 2.844 2.279 1.142-.045 1.573-.739 2.953-.739 1.38 0 1.768.739 2.975.716 1.228-.023 2.006-1.116 2.757-2.212.869-1.269 1.226-2.498 1.247-2.562-.027-.012-2.388-.917-2.41-3.633zM14.104 5.987c.629-.763 1.053-1.823.937-2.88-.906.036-2.002.604-2.652 1.366-.583.674-1.093 1.754-.956 2.79 1.011.078 2.042-.513 2.671-1.276z" />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 23 23" aria-hidden="true">
      <path fill="#f25022" d="M1 1h10v10H1z" />
      <path fill="#00a4ef" d="M1 12h10v10H1z" />
      <path fill="#7fba00" d="M12 1h10v10H12z" />
      <path fill="#ffb900" d="M12 12h10v10H12z" />
    </svg>
  );
}

export function AuthGate({
  errorMessage,
  portalMismatchError,
  selectedPortal,
  initialEmail = '',
  verifyingPortal = false,
  gymName = 'JET FITNESS',
  logoUrl,
  onOpenWebsite,
  onOpenPortalModal,
  onSelectPortal,
  onClearMismatch,
  onSwitchToRegisteredPortal,
  onAuthAttemptStart,
  onAuthAttemptCancel,
}: AuthGateProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  useEffect(() => {
    setLocalError(null);
    setSuccessMessage(null);
    // Registration is only offered for the Client portal
    if (selectedPortal !== 'client' && authMode === 'signup') {
      setAuthMode('signin');
    }
  }, [selectedPortal, authMode]);

  const portal = PORTALS.find((p) => p.id === selectedPortal) ?? PORTALS[0];
  const isBusy = busyAction !== null || verifyingPortal;

  const handleModeChange = (mode: AuthMode) => {
    setAuthMode(mode);
    setLocalError(null);
    setSuccessMessage(null);
    onClearMismatch?.();
  };

  const handleProviderSignIn = async (provider: 'google' | 'apple' | 'microsoft') => {
    setBusyAction(provider);
    setLocalError(null);
    setSuccessMessage(null);
    onClearMismatch?.();
    onAuthAttemptStart?.(selectedPortal);
    try {
      if (provider === 'google') {
        await signInWithGoogle();
      } else if (provider === 'apple') {
        await signInWithApple();
      } else {
        await signInWithMicrosoft();
      }
    } catch (err) {
      onAuthAttemptCancel?.();
      setLocalError(formatFirebaseAuthError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    onClearMismatch?.();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLocalError('Please enter your email address.');
      return;
    }

    if (authMode === 'reset') {
      setBusyAction('reset');
      try {
        await resetPasswordWithEmail(trimmedEmail);
        setSuccessMessage(`Password reset link sent to ${trimmedEmail}. Please check your inbox.`);
      } catch (err) {
        setLocalError(formatFirebaseAuthError(err));
      } finally {
        setBusyAction(null);
      }
      return;
    }

    if (authMode === 'signup' && fullName.trim().length < 2) {
      setLocalError('Please enter your full name.');
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    setBusyAction('email');
    onAuthAttemptStart?.(selectedPortal);
    try {
      if (authMode === 'signup') {
        await signUpWithEmail(fullName, trimmedEmail, password);
      } else {
        await signInWithEmail(trimmedEmail, password);
      }
    } catch (err) {
      onAuthAttemptCancel?.();
      setLocalError(formatFirebaseAuthError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const displayError = localError || errorMessage;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Crisp Minimal Top Brand Bar */}
      <header className="h-16 border-b border-[#E2E8F0] bg-[#FFFFFF] px-4 sm:px-8 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenWebsite}
          className="cursor-pointer text-left min-w-0"
        >
          <BrandMark name={gymName} logoUrl={logoUrl} size="md" />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPortalModal}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
          >
            <span>Choose portal</span>
          </button>

          {onOpenWebsite && (
            <button
              type="button"
              onClick={onOpenWebsite}
              className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-[#16A34A]" />
              <span className="hidden min-[390px]:inline">Website</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-3 sm:p-6 lg:p-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 items-stretch bg-[#FFFFFF] border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
          {/* Left: Dynamic Editorial Role Photography Panel */}
          <div className="relative lg:col-span-6 min-h-[220px] sm:min-h-[280px] lg:min-h-[620px] bg-[#0F172A]">
            <img
              key={portal.id}
              src={portal.imageUrl}
              alt={portal.imageAlt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-opacity duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/92 via-[#0F172A]/50 to-[#0F172A]/15" />

            <div className="absolute inset-x-0 top-0 p-5 sm:p-8 flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-white/85">
                {gymName} · {portal.label.toUpperCase()} ACCESS
              </span>
            </div>

            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 lg:p-9 text-white">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-balance">
                {portal.heroTitle}
              </h1>
              <p className="mt-2.5 text-sm text-white/80 leading-relaxed max-w-md hidden sm:block">
                {portal.heroSummary}
              </p>

              <ul className="mt-5 hidden lg:space-y-2.5 lg:block border-t border-white/15 pt-4">
                {portal.features.map((feat, idx) => {
                  const Icon = feat.icon;
                  return (
                    <li key={idx} className="flex items-center gap-2.5 text-xs text-white/90">
                      <Icon className="h-3.5 w-3.5 text-[#4ADE80] shrink-0" />
                      <span>{feat.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Right: Portal-Locked Sign In */}
          <div className="lg:col-span-6 p-5 sm:p-7 lg:p-9 flex flex-col justify-between bg-[#FFFFFF]">
            <div>
              {/* Destination Header + Change Portal popup trigger */}
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-[#16A34A]">
                  Destination · {portal.headline}
                </p>
                <button
                  type="button"
                  onClick={onOpenPortalModal}
                  className="text-xs font-semibold text-[#0F172A] underline underline-offset-4 transition-colors hover:text-[#16A34A] cursor-pointer whitespace-nowrap"
                >
                  Change portal
                </button>
              </div>

              {/* Compact Quick Switcher synced with Portal Selector Popup */}
              <div
                role="tablist"
                aria-label="Login portal role"
                className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1"
              >
                {PORTALS.map((item) => {
                  const active = selectedPortal === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        onClearMismatch?.();
                        setLocalError(null);
                        setSuccessMessage(null);
                        onSelectPortal(item.id);
                      }}
                      className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#0F172A] text-white shadow-sm'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-5">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
                  {authMode === 'reset' ? 'Reset Your Password' : portal.headline}
                </h2>
                <p className="mt-1 text-sm text-[#475569] leading-relaxed">
                  {authMode === 'reset'
                    ? 'Enter your account email and we will send you a secure reset link.'
                    : portal.description}
                </p>
              </div>

              {/* Authoritative Server-Side Portal Mismatch Alert */}
              {portalMismatchError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-[#991B1B]"
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#DC2626]" />
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <p className="font-medium leading-relaxed">{portalMismatchError.message}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onSwitchToRegisteredPortal?.(
                              portalMismatchError.registeredPortal,
                              portalMismatchError.email,
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                        >
                          <span>
                            Continue to {ROLE_LABELS[portalMismatchError.registeredPortal]} Portal
                          </span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClearMismatch?.();
                            setEmail('');
                            setPassword('');
                          }}
                          className="rounded-lg border border-red-200 bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#991B1B] hover:bg-red-100/60 cursor-pointer whitespace-nowrap"
                        >
                          Choose another account
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Mode Tabs: Sign In | Create Account (Client portal only) */}
              {authMode !== 'reset' && selectedPortal === 'client' ? (
                <div className="mt-5 flex border-b border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => handleModeChange('signin')}
                    className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                      authMode === 'signin'
                        ? 'border-[#16A34A] text-[#0F172A]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange('signup')}
                    className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                      authMode === 'signup'
                        ? 'border-[#16A34A] text-[#0F172A]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              ) : authMode === 'reset' ? (
                <button
                  type="button"
                  onClick={() => handleModeChange('signin')}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] hover:text-[#15803D] cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to sign in</span>
                </button>
              ) : null}

              {/* Email / Password Form */}
              <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3.5" noValidate>
                {authMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-full-name"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                      <input
                        id="auth-full-name"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Alex Morgan"
                        disabled={isBusy}
                        className="w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] pl-9 pr-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15 disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      disabled={isBusy}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] pl-9 pr-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15 disabled:opacity-60"
                    />
                  </div>
                </div>

                {authMode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-[#334155]"
                      >
                        Password
                      </label>
                      {authMode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => handleModeChange('reset')}
                          className="text-xs font-medium text-[#16A34A] hover:text-[#15803D] cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          authMode === 'signup' ? 'At least 6 characters' : 'Enter your password'
                        }
                        disabled={isBusy}
                        className="w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] pl-9 pr-10 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15 disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {displayError && !portalMismatchError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B] leading-relaxed">
                    {displayError}
                  </div>
                )}

                {successMessage && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-[#166534] leading-relaxed flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#16A34A]" />
                    <span>{successMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 cursor-pointer whitespace-nowrap min-h-[44px]"
                >
                  {verifyingPortal ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying {portal.label} Portal Access...</span>
                    </>
                  ) : busyAction === 'email' || busyAction === 'reset' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        {busyAction === 'reset'
                          ? 'Sending Reset Link...'
                          : authMode === 'signup'
                            ? 'Creating Account...'
                            : 'Signing In...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {authMode === 'reset'
                          ? 'Send Reset Link'
                          : authMode === 'signup'
                            ? 'Create Client Account'
                            : `Sign In to ${portal.label} Portal`}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Social Provider Divider & Buttons */}
              {authMode !== 'reset' && (
                <div className="mt-5">
                  <div className="relative flex items-center justify-center">
                    <div className="w-full border-t border-[#E2E8F0]" />
                    <span className="absolute bg-[#FFFFFF] px-3 text-[11px] font-medium text-[#64748B]">
                      or continue with
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 min-[390px]:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleProviderSignIn('google')}
                      disabled={isBusy}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] disabled:opacity-60 px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {busyAction === 'google' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#64748B]" />
                      ) : (
                        <GoogleIcon />
                      )}
                      <span>Google</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleProviderSignIn('apple')}
                      disabled={isBusy}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] disabled:opacity-60 px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {busyAction === 'apple' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#64748B]" />
                      ) : (
                        <AppleIcon />
                      )}
                      <span>Apple</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleProviderSignIn('microsoft')}
                      disabled={isBusy}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] disabled:opacity-60 px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {busyAction === 'microsoft' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#64748B]" />
                      ) : (
                        <MicrosoftIcon />
                      )}
                      <span>Microsoft</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-[#E2E8F0] space-y-2.5">
              {onOpenWebsite && (
                <button
                  type="button"
                  onClick={onOpenWebsite}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Globe className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span>Explore {gymName} Website & Offers</span>
                </button>
              )}

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B] text-center">
                <Lock className="h-3 w-3 shrink-0" />
                <span>{portal.accessNote}</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
