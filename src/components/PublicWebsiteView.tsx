import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Dumbbell,
  MapPin,
  Menu,
  QrCode,
  Tag,
  Target,
  Video,
  X,
} from 'lucide-react';
import type { GymAdDTO, PublicWebsiteDTO } from '../shared/types.ts';
import { formatMoney } from '../lib/currency.ts';
import { BrandMark } from './BrandMark.tsx';

interface PublicWebsiteViewProps {
  isAuthenticated: boolean;
  defaultLogoUrl?: string;
  onExit: () => void;
}

const CATEGORY_TABS = [
  'All',
  'Gear Offer',
  'Supplement Partner',
  'PT Promo',
  'Challenge',
  'Event',
];

const NAV_LINKS = [
  { href: '#about', label: 'About' },
  { href: '#services', label: 'Services' },
  { href: '#memberships', label: 'Memberships' },
  { href: '#classes', label: 'Classes' },
  { href: '#offers', label: 'Offers' },
];

const TRIAL_INTERESTS = [
  'Free Trial',
  'Personal Coaching',
  'Group Classes',
  'Membership Info',
] as const;

const SERVICES = [
  {
    number: '01',
    icon: Target,
    title: '1-on-1 Strength Coaching',
    description:
      'Custom multi-week workout plans built around your lifting experience, schedule, and performance benchmarks with clear tempo, rep, and load targets.',
    highlight: 'Personalised programming with weekly coach progression reviews.',
    featured: true,
  },
  {
    number: '02',
    icon: Video,
    title: 'Video Form Feedback',
    description:
      'Coach-recorded exercise demonstrations with slow-motion playback, rep looping, and timestamped technique cues for every movement.',
    highlight: 'Review exact form cues on your phone between sets.',
    featured: false,
  },
  {
    number: '03',
    icon: Calendar,
    title: 'Small-Group Classes',
    description:
      'Focused technique labs, posterior-chain mobility sessions, and conditioning blocks led directly on the lifting floor by senior coaches.',
    highlight: 'Capped floor capacity for real coaching attention.',
    featured: false,
  },
  {
    number: '04',
    icon: QrCode,
    title: 'QR Floor Access & Member Perks',
    description:
      'Fast contactless club check-in paired with ongoing member discounts on recovery gear, nutrition packs, and personal coaching audits.',
    highlight: 'Instant front-desk entry and live partner offers in one account.',
    featured: true,
  },
];

function SafeImage({
  src,
  alt,
  className,
  fallbackLabel,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#14532D] px-6 text-center text-white/80 ${className ?? ''}`}
      >
        <Dumbbell className="h-8 w-8 text-[#4ADE80]/80" />
        {fallbackLabel && (
          <p className="mt-2.5 max-w-xs text-xs font-medium text-white/75">{fallbackLabel}</p>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function PublicWebsiteView({
  isAuthenticated,
  defaultLogoUrl,
  onExit,
}: PublicWebsiteViewProps) {
  const [data, setData] = useState<PublicWebsiteDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [claimedId, setClaimedId] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Free Trial inquiry form state
  const [trialName, setTrialName] = useState('');
  const [trialEmail, setTrialEmail] = useState('');
  const [trialPhone, setTrialPhone] = useState('');
  const [trialInterest, setTrialInterest] = useState<string>('Free Trial');
  const [trialMessage, setTrialMessage] = useState('');
  const [trialSubmitting, setTrialSubmitting] = useState(false);
  const [trialSubmitted, setTrialSubmitted] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch('/api/public/website')
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load club details right now.');
        return (await res.json()) as PublicWebsiteDTO;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load website.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const featuredAd = useMemo(() => {
    if (!data?.ads?.length) return null;
    return data.ads.find((a) => a.placement === 'hero') ?? data.ads[0];
  }, [data]);

  const gridAds = useMemo(() => {
    const all = data?.ads ?? [];
    const pool =
      selectedCategory === 'All'
        ? featuredAd && all.length > 1
          ? all.filter((a) => a.id !== featuredAd.id)
          : all
        : all.filter((a) => a.category === selectedCategory);
    return pool;
  }, [data, featuredAd, selectedCategory]);

  const availableCategories = useMemo(() => {
    const present = new Set((data?.ads ?? []).map((a) => a.category));
    return CATEGORY_TABS.filter((c) => c === 'All' || present.has(c));
  }, [data]);

  const handleCopyCode = async (ad: GymAdDTO) => {
    if (!ad.promoCode) return;
    try {
      await navigator.clipboard.writeText(ad.promoCode);
    } catch {
      // Fallback still gives confirmation toast
    }
    setCopiedId(ad.id);
    window.setTimeout(() => setCopiedId((curr) => (curr === ad.id ? null : curr)), 2000);
  };

  const handleClaimAd = async (ad: GymAdDTO) => {
    setClaimedId(ad.id);
    window.setTimeout(() => setClaimedId((curr) => (curr === ad.id ? null : curr)), 2500);
    try {
      await fetch(`/api/public/ads/${ad.id}/click`, { method: 'POST' });
    } catch {
      // Non-blocking analytics increment
    }
    if (ad.ctaUrl && (ad.ctaUrl.startsWith('https://') || ad.ctaUrl.startsWith('http://'))) {
      const anchor = document.createElement('a');
      anchor.href = ad.ctaUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } else if (ad.promoCode) {
      await handleCopyCode(ad);
    }
  };

  const handleTrialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrialSubmitting(true);
    setTrialError(null);
    try {
      const res = await fetch('/api/public/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trialName.trim(),
          email: trialEmail.trim(),
          phone: trialPhone.trim(),
          interest: trialInterest,
          message: trialMessage.trim(),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || 'Could not submit your inquiry right now.');
      }
      setTrialSubmitted(true);
      setTrialName('');
      setTrialEmail('');
      setTrialPhone('');
      setTrialInterest('Free Trial');
      setTrialMessage('');
    } catch (err) {
      setTrialError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setTrialSubmitting(false);
    }
  };

  const gymName = data?.gym?.name ?? 'JET FITNESS';
  const gymCity = data?.gym?.city ?? 'London';
  const gymCurrency = data?.gym?.currency ?? 'GBP';
  const gymLogoUrl = data?.gym?.logoUrl || defaultLogoUrl;
  const totalPlans = data?.membershipPlans?.length ?? 0;
  const totalClasses = data?.classes?.length ?? 0;
  const totalOffers = data?.ads?.length ?? 0;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F172A]">
      {/* Sticky Single-Row 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <BrandMark name={gymName} logoUrl={gymLogoUrl} size="md" />
          </button>

          <nav className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap shrink-0 text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A] hover:underline underline-offset-4"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#15803D] cursor-pointer"
            >
              {isAuthenticated ? (
                <>
                  <ArrowLeft className="h-4 w-4" />
                  Studio
                </>
              ) : (
                'Sign In'
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="inline-flex md:hidden items-center justify-center rounded-lg border border-[#E2E8F0] p-2 text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Responsive Mobile Menu */}
        {mobileNavOpen && (
          <div className="border-t border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3 md:hidden">
            <nav className="flex flex-col space-y-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileNavOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                >
                  {link.label}
                </a>
              ))}
              <a
                href="#trial"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-semibold text-[#16A34A] hover:bg-[#F0FDF4]"
              >
                Book Free Trial
              </a>
            </nav>
          </div>
        )}
      </header>

      <main>
        {loading ? (
          <div className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-8">
            <div className="h-[420px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]" />
            <div className="grid gap-5 md:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-56 animate-pulse rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
                />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-10 text-center">
              <p className="text-sm font-medium text-[#DC2626]">{error}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                Try Again
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* 1. Brand-First Hero Split + Full-Width Club Facts Strip */}
            <section className="border-b border-[#E2E8F0] bg-[#FFFFFF]">
              <div className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:px-8 sm:pt-12 sm:pb-14">
                <div className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
                  <div className="flex flex-col justify-center lg:col-span-6">
                    <p className="text-xs font-medium text-[#16A34A]">
                      {gymCity} · High performance training club
                    </p>
                    <h1
                      className="mt-3 font-display font-bold tracking-tight text-[#0F172A] leading-[1.08] text-balance"
                      style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.5rem)' }}
                    >
                      Structured strength coaching built around every rep.
                    </h1>
                    <p className="mt-5 max-w-lg text-base leading-relaxed text-[#475569]">
                      Personalised training blocks, coach-filmed video form cues, capped
                      small-group classes, and member partner offers under one roof at {gymName}.
                    </p>

                    <div className="mt-8 flex flex-wrap items-center gap-3">
                      <a
                        href="#trial"
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#16A34A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#15803D]"
                      >
                        Book Free Trial
                        <ArrowRight className="h-4 w-4" />
                      </a>
                      <a
                        href="#memberships"
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-5 py-3 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
                      >
                        View Memberships
                      </a>
                    </div>

                    <p className="mt-6 text-xs text-[#64748B]">
                      Already a member, coach, or admin?{' '}
                      <button
                        type="button"
                        onClick={onExit}
                        className="font-semibold text-[#0F172A] underline underline-offset-4 hover:text-[#16A34A] cursor-pointer"
                      >
                        {isAuthenticated ? 'Return to your studio' : 'Sign in to your portal'}
                      </button>
                    </p>
                  </div>

                  <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#0F172A] aspect-[16/11] lg:aspect-auto lg:min-h-[420px] lg:col-span-6">
                    <SafeImage
                      src="/src/assets/images/thumb_barbell_squat_1798273398940.jpg"
                      alt={`Strength coaching session inside ${gymName}`}
                      fallbackLabel={`${gymName} Training Floor`}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/70 via-[#0F172A]/10 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white">
                      <p className="text-xs font-medium text-white/80">
                        Coaching · Video Form Library · Floor Classes
                      </p>
                      <p className="mt-1 font-display text-lg font-semibold leading-snug">
                        Every movement backed by clear technique checkpoints.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Full-Width 4-Column Highlights Strip */}
                <div className="mt-10 grid grid-cols-2 gap-6 border-t border-[#E2E8F0] pt-8 md:grid-cols-4">
                  <div>
                    <p className="font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                      1:1
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">Coach-authored workout plans</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                      {totalPlans > 0 ? totalPlans : 3}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">Flexible membership tiers</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                      {totalClasses > 0 ? totalClasses : 'Weekly'}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">Small-group floor classes</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                      {totalOffers > 0 ? `${totalOffers} Active` : '7 Days'}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {totalOffers > 0 ? 'Member partner offers' : 'Open club training floor'}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. About Us — Alternating Editorial Split (Image Left) */}
            <section id="about" className="scroll-mt-16 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
                <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
                  <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#0F172A] aspect-[16/10] lg:aspect-[4/3] lg:col-span-6">
                    <SafeImage
                      src="/src/assets/images/thumb_romanian_deadlift_1798273401677.jpg"
                      alt={`Coaching Romanian deadlift technique inside ${gymName}`}
                      fallbackLabel="Hands-On Coaching"
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="lg:col-span-6">
                    <p className="text-xs font-medium text-[#16A34A]">About {gymName}</p>
                    <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl text-balance">
                      Hands-on floor coaching paired with clear digital plans.
                    </h2>
                    <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#475569]">
                      Every member at our {gymCity} club follows a structured program backed by
                      coach-filmed demonstrations so you know exact setup, tempo, and rep targets
                      before touching the barbell.
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                      Whether you are building your first training habit or pushing advanced
                      strength numbers, your workouts, form videos, class bookings, and QR check-in
                      stay organised in one workspace.
                    </p>

                    <div className="mt-7 grid grid-cols-1 gap-4 border-t border-[#E2E8F0] pt-6 sm:grid-cols-2">
                      <div>
                        <p className="font-display text-sm font-bold text-[#0F172A]">
                          Technique-first floor
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                          Slow-motion form references and timestamped coaching cues on key lifts.
                        </p>
                      </div>
                      <div>
                        <p className="font-display text-sm font-bold text-[#0F172A]">
                          Measurable progress
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                          Log weights, reps, BMI, and body-fat trends alongside your coach.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 3. Services — Asymmetric Editorial Bento Grid */}
            <section id="services" className="scroll-mt-16 border-b border-[#E2E8F0] bg-[#FFFFFF]">
              <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#16A34A]">Services</p>
                    <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl text-balance">
                      Everything needed to train with consistency.
                    </h2>
                  </div>
                  <p className="max-w-xs text-sm text-[#64748B]">
                    Structured support for clients, coaches, and everyday club members.
                  </p>
                </div>

                <div className="mt-8 grid gap-5 md:grid-cols-3">
                  {SERVICES.map((service) => {
                    const Icon = service.icon;
                    return (
                      <article
                        key={service.number}
                        className={`flex flex-col justify-between rounded-2xl border border-[#E2E8F0] p-6 sm:p-7 transition-colors hover:border-[#CBD5E1] ${
                          service.featured
                            ? 'bg-[#F8FAFC] md:col-span-2'
                            : 'bg-[#FFFFFF] md:col-span-1'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="font-mono text-xs font-medium text-[#64748B] tabular-nums">
                              {service.number}.
                            </span>
                            <Icon className="h-5 w-5 text-[#16A34A]" />
                          </div>
                          <h3 className="mt-4 font-display text-lg font-bold tracking-tight text-[#0F172A]">
                            {service.title}
                          </h3>
                          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#475569]">
                            {service.description}
                          </p>
                        </div>

                        <p className="mt-6 border-t border-[#E2E8F0] pt-4 text-xs font-medium text-[#334155]">
                          {service.highlight}
                        </p>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 4. Membership Plans */}
            {data && data.membershipPlans.length > 0 && (
              <section
                id="memberships"
                className="scroll-mt-16 border-b border-[#E2E8F0] bg-[#F8FAFC]"
              >
                <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#16A34A]">Memberships</p>
                      <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                        Straightforward monthly access.
                      </h2>
                    </div>
                    <p className="text-sm text-[#64748B]">
                      All active plans include QR entry and partner offer access.
                    </p>
                  </div>

                  <div className="mt-8 grid gap-5 md:grid-cols-3">
                    {data.membershipPlans.map((plan, idx) => {
                      const highlighted =
                        data.membershipPlans.length === 3 ? idx === 1 : idx === 0;
                      return (
                        <article
                          key={plan.id}
                          className={`flex flex-col rounded-2xl border p-6 sm:p-7 ${
                            highlighted
                              ? 'border-[#16A34A] bg-[#FFFFFF]'
                              : 'border-[#E2E8F0] bg-[#FFFFFF]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                                {plan.name}
                              </h3>
                              <p className="mt-1 text-xs text-[#64748B]">{plan.targetAudience}</p>
                            </div>
                            {highlighted && (
                              <span className="text-xs font-semibold text-[#16A34A] whitespace-nowrap">
                                Popular
                              </span>
                            )}
                          </div>

                          <p className="mt-6 font-mono text-3xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                            {formatMoney(plan.priceCents, gymCurrency)}
                            <span className="ml-1.5 font-sans text-sm font-normal text-[#64748B]">
                              / {plan.durationDays} days
                            </span>
                          </p>

                          <ul className="mt-6 flex-1 space-y-2.5 border-t border-[#E2E8F0] pt-5 text-sm text-[#334155]">
                            <li className="flex items-center gap-2 tabular-nums">
                              <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                              {plan.classesPerMonth >= 99
                                ? 'Unlimited group classes'
                                : `${plan.classesPerMonth} group classes per month`}
                            </li>
                            <li className="flex items-center gap-2 tabular-nums">
                              <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                              {plan.ptSessionsPerMonth > 0
                                ? `${plan.ptSessionsPerMonth} personal coaching sessions`
                                : 'Open lifting floor & plan tracking'}
                            </li>
                            <li className="flex items-center gap-2">
                              <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                              {plan.videoLibraryAccess
                                ? 'Full HD form video library'
                                : 'Core exercise demonstrations'}
                            </li>
                          </ul>

                          <button
                            type="button"
                            onClick={onExit}
                            className={`mt-7 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                              highlighted
                                ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                                : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:border-[#0F172A] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            {isAuthenticated ? 'Manage in Studio' : 'Sign In to Join'}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* 5. Weekly Group Classes Schedule */}
            {data && data.classes.length > 0 && (
              <section
                id="classes"
                className="scroll-mt-16 border-b border-[#E2E8F0] bg-[#FFFFFF]"
              >
                <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#16A34A]">Class Timetable</p>
                      <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                        Weekly group sessions.
                      </h2>
                    </div>
                    <p className="text-sm text-[#64748B]">
                      Sign in to reserve your platform or floor spot.
                    </p>
                  </div>

                  <div className="mt-8 divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                    {data.classes.map((cls) => (
                      <div
                        key={cls.id}
                        className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 sm:w-1/2">
                          <p className="font-display text-base font-bold text-[#0F172A]">
                            {cls.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#64748B]">
                            {cls.category} · {cls.room}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 sm:w-1/2 sm:justify-end">
                          <p className="font-mono text-xs text-[#334155] tabular-nums">
                            {cls.dayLabel} · {cls.timeLabel} · {cls.durationMin} min ·{' '}
                            {cls.capacity} spots
                          </p>
                          <button
                            type="button"
                            onClick={onExit}
                            className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#16A34A] hover:text-[#15803D] hover:underline underline-offset-4 cursor-pointer"
                          >
                            {isAuthenticated ? 'Book' : 'Reserve'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* 6. Partner Ads & Member Offers */}
            <section id="offers" className="scroll-mt-16 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#16A34A]">Member Perks & Ads</p>
                    <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                      Current partner offers.
                    </h2>
                    <p className="mt-1 text-sm text-[#64748B]">
                      Copy any promo code or open an offer link directly.
                    </p>
                  </div>

                  {availableCategories.length > 2 && (
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-1">
                      {availableCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            selectedCategory === cat
                              ? 'bg-[#0F172A] text-white'
                              : 'text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Featured Spotlight Offer */}
                {featuredAd && selectedCategory === 'All' && (
                  <article className="mt-8 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF]">
                    <div className="grid items-stretch lg:grid-cols-12">
                      <div className="relative aspect-[16/10] bg-[#0F172A] lg:aspect-auto lg:col-span-5">
                        <SafeImage
                          src={featuredAd.imageUrl}
                          alt={featuredAd.title}
                          fallbackLabel={featuredAd.advertiser}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                        <div>
                          <p className="text-xs text-[#64748B] tabular-nums">
                            <span className="font-semibold text-[#16A34A]">Featured</span> ·{' '}
                            {featuredAd.advertiser} · {featuredAd.category}
                            {featuredAd.validUntil ? ` · Valid until ${featuredAd.validUntil}` : ''}
                          </p>
                          <h3 className="mt-2 font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">
                            {featuredAd.title}
                          </h3>
                          <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                            {featuredAd.summary}
                          </p>
                        </div>

                        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] pt-5">
                          <button
                            type="button"
                            onClick={() => void handleClaimAd(featuredAd)}
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer"
                          >
                            {claimedId === featuredAd.id && !featuredAd.ctaUrl ? (
                              <>
                                <Check className="h-4 w-4" />
                                Code Copied
                              </>
                            ) : (
                              <>
                                {featuredAd.ctaLabel}
                                {featuredAd.ctaUrl && <ArrowUpRight className="h-4 w-4" />}
                              </>
                            )}
                          </button>

                          {featuredAd.promoCode && (
                            <button
                              type="button"
                              onClick={() => void handleCopyCode(featuredAd)}
                              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                            >
                              <Tag className="h-3.5 w-3.5 text-[#16A34A]" />
                              {featuredAd.promoCode}
                              {copiedId === featuredAd.id ? (
                                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5 text-[#64748B]" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                )}

                {gridAds.length === 0 ? (
                  <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-8 text-center text-sm text-[#64748B]">
                    No promotions in this category right now.
                  </div>
                ) : (
                  <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {gridAds.map((ad) => (
                      <article
                        key={ad.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-[#F1F5F9]">
                          <SafeImage
                            src={ad.imageUrl}
                            alt={ad.title}
                            fallbackLabel={ad.advertiser}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="flex flex-1 flex-col p-5">
                          <p className="text-xs text-[#64748B]">
                            <span className="font-medium text-[#0F172A]">{ad.advertiser}</span> ·{' '}
                            {ad.category}
                          </p>
                          <h3 className="mt-1.5 font-display text-base font-bold leading-snug text-[#0F172A]">
                            {ad.title}
                          </h3>
                          <p className="mt-2 flex-1 text-sm leading-relaxed text-[#475569]">
                            {ad.summary}
                          </p>

                          {ad.validUntil && (
                            <p className="mt-3 text-xs text-[#64748B] tabular-nums">
                              Valid until {ad.validUntil}
                            </p>
                          )}

                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
                            {ad.promoCode ? (
                              <button
                                type="button"
                                onClick={() => void handleCopyCode(ad)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                {ad.promoCode}
                                {copiedId === ad.id ? (
                                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5 text-[#64748B]" />
                                )}
                              </button>
                            ) : (
                              <span className="text-xs text-[#64748B]">Member perk</span>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleClaimAd(ad)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold text-[#16A34A] transition-colors hover:bg-[#F0FDF4] cursor-pointer"
                            >
                              {claimedId === ad.id && !ad.ctaUrl ? 'Copied' : ad.ctaLabel}
                              {ad.ctaUrl && <ArrowUpRight className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* 7. Book a Free Trial / Inquiry Section */}
            <section id="trial" className="scroll-mt-16 bg-[#FFFFFF]">
              <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
                <div className="grid overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] lg:grid-cols-12">
                  <div className="flex flex-col justify-between gap-6 bg-[#0F172A] p-7 text-white sm:p-10 lg:col-span-5">
                    <div>
                      <p className="text-xs font-medium text-[#4ADE80]">Free trial visit</p>
                      <h2 className="mt-2 font-display text-2xl font-bold tracking-tight leading-tight sm:text-3xl text-balance">
                        Book your complimentary session.
                      </h2>
                      <p className="mt-3 text-sm leading-relaxed text-white/75">
                        Tour the lifting floor, meet a coach for a quick movement check, and see how{' '}
                        {gymName} pairs hands-on coaching with video-guided plans.
                      </p>
                    </div>

                    <div className="space-y-2.5 border-t border-white/15 pt-5 text-xs text-white/85">
                      <p className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" />
                        Complimentary 1-day floor pass in {gymCity}
                      </p>
                      <p className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" />
                        Optional 15-minute coaching consultation
                      </p>
                      <p className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" />
                        No payment details required
                      </p>
                    </div>
                  </div>

                  <div className="p-7 sm:p-10 lg:col-span-7">
                    {trialSubmitted ? (
                      <div className="flex h-full flex-col items-start justify-center space-y-4 py-6">
                        <CheckCircle2 className="h-9 w-9 text-[#16A34A]" />
                        <div>
                          <h3 className="font-display text-xl font-bold text-[#0F172A]">
                            Request received
                          </h3>
                          <p className="mt-1.5 max-w-md text-sm text-[#475569]">
                            Thanks for reaching out to {gymName}. A coach will contact you shortly
                            to confirm your free trial slot.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTrialSubmitted(false)}
                          className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          Send another inquiry
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleTrialSubmit(e)} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="trial-name"
                              className="mb-1 block text-xs font-medium text-[#0F172A]"
                            >
                              Full name
                            </label>
                            <input
                              id="trial-name"
                              type="text"
                              required
                              value={trialName}
                              onChange={(e) => setTrialName(e.target.value)}
                              placeholder="Alex Mercer"
                              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="trial-email"
                              className="mb-1 block text-xs font-medium text-[#0F172A]"
                            >
                              Email address
                            </label>
                            <input
                              id="trial-email"
                              type="email"
                              required
                              value={trialEmail}
                              onChange={(e) => setTrialEmail(e.target.value)}
                              placeholder="alex@example.com"
                              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15"
                            />
                          </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="trial-phone"
                              className="mb-1 block text-xs font-medium text-[#0F172A]"
                            >
                              Phone (optional)
                            </label>
                            <input
                              id="trial-phone"
                              type="tel"
                              value={trialPhone}
                              onChange={(e) => setTrialPhone(e.target.value)}
                              placeholder="+44 7700 900123"
                              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="trial-interest"
                              className="mb-1 block text-xs font-medium text-[#0F172A]"
                            >
                              What are you interested in?
                            </label>
                            <select
                              id="trial-interest"
                              value={trialInterest}
                              onChange={(e) => setTrialInterest(e.target.value)}
                              className="w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15"
                            >
                              {TRIAL_INTERESTS.map((item) => (
                                <option key={item} value={item}>
                                  {item}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="trial-message"
                            className="mb-1 block text-xs font-medium text-[#0F172A]"
                          >
                            Training goals or preferred time (optional)
                          </label>
                          <textarea
                            id="trial-message"
                            rows={3}
                            value={trialMessage}
                            onChange={(e) => setTrialMessage(e.target.value)}
                            placeholder="Tell us what you'd like to work on or when you'd like to visit..."
                            className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/15"
                          />
                        </div>

                        {trialError && (
                          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B]">
                            {trialError}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <p className="text-xs text-[#64748B]">
                            Inquiries go straight to the {gymName} coaching desk.
                          </p>
                          <button
                            type="submit"
                            disabled={trialSubmitting}
                            className="whitespace-nowrap rounded-lg bg-[#16A34A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-60 cursor-pointer"
                          >
                            {trialSubmitting ? 'Sending...' : 'Request Free Trial'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Quiet Mirrored Footer */}
      <footer className="border-t border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-3">
            <BrandMark name={gymName} logoUrl={gymLogoUrl} size="sm" />
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
              {gymCity}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="hover:text-[#0F172A]">
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={onExit}
              className="font-semibold text-[#0F172A] hover:underline underline-offset-4 cursor-pointer"
            >
              {isAuthenticated ? 'Return to Studio' : 'Client · Coach · Admin Sign In'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
