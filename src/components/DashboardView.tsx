import {
  ArrowRight,
  Check,
  CreditCard,
  Play,
  Plus,
  QrCode,
  TrendingUp,
  Upload,
  UserPlus,
} from 'lucide-react';
import type {
  AssignmentDTO,
  AttendanceLogDTO,
  CurrencyCode,
  DashboardMetricsDTO,
  SubscriptionDTO,
  VideoAssetDTO,
  WorkoutPlanDTO,
} from '../shared/types.ts';
import { formatMoney } from '../lib/currency.ts';

export type OverviewNavTarget =
  | 'videos'
  | 'plans'
  | 'player'
  | 'clients'
  | 'memberships'
  | 'checkin'
  | 'ads';

export interface KpiCardItem {
  label: string;
  value: number | string;
  detail: string;
  delta?: string;
  onClick?: () => void;
}

export interface DashboardViewProps {
  metrics: DashboardMetricsDTO | null;
  videos: VideoAssetDTO[];
  plans?: WorkoutPlanDTO[];
  assignments: AssignmentDTO[];
  subscriptions?: SubscriptionDTO[];
  attendance?: AttendanceLogDTO[];
  clientCount?: number;
  currency?: CurrencyCode;
  loading?: boolean;
  needsSeed: boolean;
  seeding: boolean;
  canEdit: boolean;
  onInitializeStarterData: () => void;
  onOpenUpload: () => void;
  onOpenNewPlan: () => void;
  onSelectVideo: (video: VideoAssetDTO) => void;
  onOpenAssignment: (assignmentId: number) => void;
  onNavigate: (tab: OverviewNavTarget) => void;
}

function fmtDuration(sec: number): string {
  if (!sec || sec <= 0) return '';
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function fmtShortDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function KpiCard({ item }: { item: KpiCardItem }) {
  const Tag = item.onClick ? 'button' : 'div';
  return (
    <Tag
      type={item.onClick ? 'button' : undefined}
      onClick={item.onClick}
      className={`text-left rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 transition-colors ${
        item.onClick ? 'hover:border-[#94A3B8] cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[#64748B] truncate">{item.label}</p>
        {item.delta ? (
          <span className="font-mono text-[11px] font-medium text-[#16A34A] tabular-nums whitespace-nowrap shrink-0">
            {item.delta}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
        {item.value}
      </p>
      <p className="mt-1 text-xs text-[#475569] truncate">{item.detail}</p>
    </Tag>
  );
}

function VideoCard({
  video,
  onSelect,
}: {
  video: VideoAssetDTO;
  onSelect: (video: VideoAssetDTO) => void;
}) {
  const durationLabel = fmtDuration(video.durationSec);
  const uploadDate = fmtShortDate(video.createdAt);

  return (
    <article
      onClick={() => onSelect(video)}
      className="group flex flex-col rounded-xl border border-[#E2E8F0] bg-white overflow-hidden hover:border-[#94A3B8] transition-colors cursor-pointer"
    >
      <div className="relative aspect-video bg-[#0F172A] overflow-hidden">
        {video.posterUrl ? (
          <img
            src={video.posterUrl}
            alt={video.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="h-9 w-9 rounded-full bg-white/95 text-[#0F172A] flex items-center justify-center shadow-sm transition-transform duration-150 group-hover:scale-105">
            <Play className="h-3.5 w-3.5 ml-0.5 fill-current" />
          </span>
        </span>
        <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-white/95">
          <span>{video.streamUrl ? 'Uploaded' : 'Attach clip'}</span>
          {durationLabel ? <span>{durationLabel}</span> : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-3.5 gap-2">
        <div>
          <p className="text-[11px] text-[#64748B] truncate">
            {video.muscleGroup} · {video.equipment}
          </p>
          <h3 className="mt-0.5 text-sm font-semibold text-[#0F172A] line-clamp-1">
            {video.title}
          </h3>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-[11px] text-[#64748B]">
          <span className="font-medium text-[#334155] truncate">{video.coachName}</span>
          {uploadDate ? <span className="font-mono tabular-nums shrink-0">{uploadDate}</span> : null}
        </div>
      </div>
    </article>
  );
}

function UploadClipTile({
  onClick,
  compact = false,
}: {
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC]/70 hover:bg-white hover:border-[#16A34A] transition-colors cursor-pointer text-center ${
        compact ? 'min-h-[168px] p-4' : 'min-h-[214px] p-5'
      }`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] group-hover:border-[#16A34A] group-hover:text-[#16A34A] transition-colors">
        <Upload className="h-4 w-4" />
      </span>
      <div>
        <p className="text-xs font-semibold text-[#0F172A]">+ Upload clip</p>
        <p className="mt-0.5 text-[11px] text-[#64748B]">MP4, WebM, or MOV</p>
      </div>
    </button>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div className="space-y-2">
          <div className="h-7 w-44 rounded-lg bg-[#E2E8F0]/70 animate-pulse" />
          <div className="h-4 w-80 max-w-full rounded bg-[#E2E8F0]/60 animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-1 min-[390px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-[104px] rounded-xl border border-[#E2E8F0] bg-white animate-pulse"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-[220px] rounded-xl border border-[#E2E8F0] bg-white animate-pulse"
          />
        ))}
      </div>
      <div className="h-[180px] rounded-xl border border-[#E2E8F0] bg-white animate-pulse" />
    </div>
  );
}

export function DashboardView({
  metrics,
  videos,
  plans = [],
  assignments,
  subscriptions = [],
  attendance = [],
  clientCount,
  currency = 'GBP',
  loading = false,
  needsSeed,
  seeding,
  canEdit,
  onInitializeStarterData,
  onOpenUpload,
  onOpenNewPlan,
  onSelectVideo,
  onOpenAssignment,
  onNavigate,
}: DashboardViewProps) {
  if (loading && !metrics) {
    return <OverviewSkeleton />;
  }

  const uploadedClipsCount = videos.filter((v) => Boolean(v.streamUrl)).length;
  const draftPlansCount = plans.filter((p) => p.status === 'draft').length;
  const publishedPlansCount = metrics?.publishedPlans ?? plans.filter((p) => p.status === 'published').length;
  const activeAssignmentsCount = metrics?.activeAssignments ?? assignments.filter((a) => a.status === 'active').length;
  const totalClients = clientCount ?? metrics?.activeClients ?? 0;

  // Live secondary operations metrics computed from loaded records
  const activeSubscriptions = subscriptions.filter((s) => s.status === 'active' || s.status === 'expiring');
  const monthlyRevenueCents = activeSubscriptions.reduce((sum, s) => sum + (s.priceCents || 0), 0);
  const expiringRenewals = metrics?.expiringSubscriptions ?? 0;
  const recentCheckIns = metrics?.recentCheckIns ?? attendance.length;
  const lastCheckInDate = attendance[0]?.checkedInAt ? fmtShortDate(attendance[0].checkedInAt) : '';

  const kpis: KpiCardItem[] = [
    {
      label: 'Active clients',
      value: totalClients,
      detail: `${activeAssignmentsCount} assigned ${activeAssignmentsCount === 1 ? 'program' : 'programs'}`,
      onClick: () => onNavigate('clients'),
    },
    {
      label: 'Form videos',
      value: metrics?.totalVideos ?? videos.length,
      detail: `${uploadedClipsCount} uploaded ${uploadedClipsCount === 1 ? 'clip' : 'clips'}`,
      onClick: () => onNavigate('videos'),
    },
    {
      label: 'Published plans',
      value: publishedPlansCount,
      detail: draftPlansCount > 0 ? `${draftPlansCount} draft${draftPlansCount === 1 ? '' : 's'} in progress` : 'Ready to assign',
      onClick: () => onNavigate('plans'),
    },
    {
      label: 'Sets logged (7d)',
      value: metrics?.completedSetsThisWeek ?? 0,
      detail:
        activeAssignmentsCount > 0
          ? `Across ${activeAssignmentsCount} active ${activeAssignmentsCount === 1 ? 'plan' : 'plans'}`
          : 'Waiting for first workout log',
      delta: (metrics?.completedSetsThisWeek ?? 0) > 0 ? 'Live 7d' : undefined,
      onClick: () => onNavigate('player'),
    },
  ];

  // Fill up to 4 cards in the Recent form videos grid with interactive upload tiles
  const visibleVideos = videos.slice(0, 4);
  const placeholderCount = canEdit ? Math.max(0, 4 - visibleVideos.length) : 0;

  // Setup checklist state for actionable empty assignments panel
  const checklistSteps = [
    {
      label: 'Upload a demonstration form video',
      done: uploadedClipsCount > 0,
      actionLabel: 'Upload',
      onAction: onOpenUpload,
    },
    {
      label: 'Build and publish a workout plan',
      done: publishedPlansCount > 0,
      actionLabel: 'Create plan',
      onAction: onOpenNewPlan,
    },
    {
      label: 'Assign the plan to an active client',
      done: assignments.length > 0,
      actionLabel: totalClients > 0 ? 'Assign' : 'Add client',
      onAction: () => onNavigate(totalClients > 0 ? 'plans' : 'clients'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">Coach Studio</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Upload form demonstrations, assign multi-day workout plans, and follow client progress.
          </p>
        </div>

        {needsSeed && canEdit && (
          <button
            type="button"
            disabled={seeding}
            onClick={onInitializeStarterData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] hover:border-[#94A3B8] disabled:opacity-60 px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {seeding ? 'Loading sample data...' : 'Load Starter Data'}
          </button>
        )}
      </div>

      {/* Primary KPI Row (4 equal single-elevation cards) */}
      <div className="grid grid-cols-1 min-[390px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpis.map((item) => (
          <KpiCard key={item.label} item={item} />
        ))}
      </div>

      {/* Recent Form Videos — Responsive 4-Column Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">Recent form videos</h2>
            <span className="font-mono text-xs text-[#64748B] tabular-nums">
              {videos.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('videos')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {visibleVideos.length === 0 && !canEdit ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
            No coaching form videos have been published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visibleVideos.map((video) => (
              <VideoCard key={video.id} video={video} onSelect={onSelectVideo} />
            ))}
            {Array.from({ length: placeholderCount }).map((_, idx) => (
              <UploadClipTile
                key={`upload-slot-${idx}`}
                compact={visibleVideos.length === 0}
                onClick={onOpenUpload}
              />
            ))}
          </div>
        )}
      </section>

      {/* Active Client Assignments */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#0F172A]">Active client assignments</h2>
          <div className="flex items-center gap-4">
            {canEdit && assignments.length > 0 && (
              <button
                type="button"
                onClick={onOpenNewPlan}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A] hover:underline cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                New Plan
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('player')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              Open player
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          {assignments.length === 0 ? (
            <div className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
              <div className="space-y-3 max-w-xl">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    No active client assignments yet
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Complete these quick steps to launch your first coached program and start tracking client sets.
                  </p>
                </div>

                <ul className="space-y-2">
                  {checklistSteps.map((step, idx) => (
                    <li
                      key={step.label}
                      className="flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold ${
                            step.done
                              ? 'bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]'
                              : 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]'
                          }`}
                        >
                          {step.done ? <Check className="h-3 w-3" /> : idx + 1}
                        </span>
                        <span className={step.done ? 'text-[#64748B] line-through' : 'text-[#0F172A]'}>
                          {step.label}
                        </span>
                      </div>
                      {!step.done && canEdit && (
                        <button
                          type="button"
                          onClick={step.onAction}
                          className="text-[11px] font-medium text-[#16A34A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {step.actionLabel}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenNewPlan}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create Workout Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('plans')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-4 py-2 text-xs font-medium text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#64748B]" />
                    Assign to Client
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                    <th className="py-3 px-5">Client</th>
                    <th className="py-3 px-4">Workout Plan</th>
                    <th className="py-3 px-4">Started</th>
                    <th className="py-3 px-4 text-right">Sets Logged</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {assignments.slice(0, 6).map((a) => (
                    <tr key={a.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-5 font-medium text-[#0F172A] whitespace-nowrap">
                        {a.clientName}
                      </td>
                      <td className="py-3.5 px-4 text-[#334155]">
                        <span>{a.planTitle}</span>
                        <span className="text-xs text-[#64748B] ml-2">· {a.planGoal}</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                        {a.startDate}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A] whitespace-nowrap">
                        {a.completedSets}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenAssignment(a.id)}
                          className="text-xs font-medium text-[#16A34A] hover:underline cursor-pointer"
                        >
                          Review Workout
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Secondary Club Operations Context Row */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('checkin')}
          className="text-left rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 hover:border-[#94A3B8] transition-colors cursor-pointer flex items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">QR check-in activity</p>
            <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#0F172A]">
              {recentCheckIns}
            </p>
            <p className="mt-0.5 text-xs text-[#475569] truncate">
              {lastCheckInDate ? `Latest scan · ${lastCheckInDate}` : 'No member scans recorded yet'}
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
            <QrCode className="h-4 w-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('memberships')}
          className="text-left rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 hover:border-[#94A3B8] transition-colors cursor-pointer flex items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">Membership revenue (est.)</p>
            <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#0F172A]">
              {formatMoney(monthlyRevenueCents, currency)}
            </p>
            <p className="mt-0.5 text-xs text-[#475569] truncate">
              {activeSubscriptions.length > 0
                ? `${activeSubscriptions.length} active billing ${activeSubscriptions.length === 1 ? 'cycle' : 'cycles'}`
                : 'No active subscriptions yet'}
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
            <TrendingUp className="h-4 w-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('memberships')}
          className="text-left rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 hover:border-[#94A3B8] transition-colors cursor-pointer flex items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">Membership renewals</p>
            <p
              className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                expiringRenewals > 0 ? 'text-[#D97706]' : 'text-[#0F172A]'
              }`}
            >
              {expiringRenewals}
            </p>
            <p className="mt-0.5 text-xs text-[#475569] truncate">
              {expiringRenewals > 0 ? 'Expiring within 7 days' : 'All renewals up to date'}
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
            <CreditCard className="h-4 w-4" />
          </span>
        </button>
      </section>
    </div>
  );
}
