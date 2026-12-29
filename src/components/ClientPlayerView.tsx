import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Dumbbell,
  Play,
  Repeat,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AssignmentDTO, GymAdDTO, PlanExerciseDTO } from '../shared/types.ts';

interface ClientPlayerViewProps {
  assignments: AssignmentDTO[];
  activeAssignment: AssignmentDTO | null;
  loading: boolean;
  canAttachVideo: boolean;
  partnerAds?: GymAdDTO[];
  onOpenWebsite?: () => void;
  onSelectAssignment: (assignmentId: number) => void;
  onLogSet: (
    assignmentId: number,
    payload: {
      exerciseId: number;
      setNumber: number;
      completedReps: string;
      weightKg: string;
      clientNote: string;
    },
  ) => Promise<void>;
  onDeleteLog: (logId: number) => Promise<void>;
  onOpenUploadForExercise: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ClientPlayerView({
  assignments,
  activeAssignment,
  loading,
  canAttachVideo,
  partnerAds = [],
  onOpenWebsite,
  onSelectAssignment,
  onLogSet,
  onDeleteLog,
  onOpenUploadForExercise,
}: ClientPlayerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(true);

  const [repsInput, setRepsInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [logging, setLogging] = useState(false);
  const [copiedAdId, setCopiedAdId] = useState<number | null>(null);

  const handleCopyAdCode = async (ad: GymAdDTO) => {
    if (!ad.promoCode) return;
    try {
      await navigator.clipboard.writeText(ad.promoCode);
    } catch {
      // Ignore iframe clipboard errors
    }
    setCopiedAdId(ad.id);
    window.setTimeout(() => setCopiedAdId((curr) => (curr === ad.id ? null : curr)), 2000);
    fetch(`/api/public/ads/${ad.id}/click`, { method: 'POST' }).catch(() => {});
  };

  const days = activeAssignment?.days ?? [];
  const activeDay = days[selectedDayIdx] ?? days[0];
  const exercises = activeDay?.exercises ?? [];

  useEffect(() => {
    setSelectedDayIdx(0);
  }, [activeAssignment?.id]);

  useEffect(() => {
    if (exercises.length > 0) {
      const stillExists = exercises.some((ex) => ex.id === selectedExerciseId);
      if (!stillExists) {
        setSelectedExerciseId(exercises[0].id);
        setRepsInput(exercises[0].reps);
      }
    } else {
      setSelectedExerciseId(null);
    }
  }, [activeDay?.id, exercises.length]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, selectedExerciseId]);

  const activeExercise: PlanExerciseDTO | null =
    exercises.find((ex) => ex.id === selectedExerciseId) ?? exercises[0] ?? null;

  const exerciseLogs = (activeAssignment?.logs ?? []).filter(
    (l) => l.exerciseId === activeExercise?.id,
  );

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment || !activeExercise || !repsInput.trim()) return;
    setLogging(true);
    try {
      await onLogSet(activeAssignment.id, {
        exerciseId: activeExercise.id,
        setNumber: exerciseLogs.length + 1,
        completedReps: repsInput.trim(),
        weightKg: weightInput.trim(),
        clientNote: noteInput.trim(),
      });
      setNoteInput('');
    } finally {
      setLogging(false);
    }
  };

  const jumpTo = (sec: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.min(sec, el.duration || sec);
    el.play().catch(() => {});
  };

  if (loading && !activeAssignment) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 rounded bg-[#F1F5F9] animate-pulse" />
        <div className="h-96 rounded-xl border border-[#E2E8F0] bg-white animate-pulse" />
      </div>
    );
  }

  if (assignments.length === 0) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center">
        <Dumbbell className="h-8 w-8 mx-auto text-[#94A3B8]" />
        <h2 className="mt-3 text-base font-semibold text-[#0F172A]">
          No assigned workouts yet
        </h2>
        <p className="mt-1 text-sm text-[#64748B] max-w-md mx-auto">
          Once a coach assigns a workout plan to a client, the client can watch form videos, jump
          between coaching checkpoints, and log completed sets here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Assignment Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            Client Workout Player
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Follow assigned training days, review exact form videos in slow motion, and log sets
          </p>
        </div>

        <div className="w-full lg:w-80">
          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
            Active assignment
          </label>
          <select
            value={activeAssignment?.id ?? ''}
            onChange={(e) => onSelectAssignment(Number(e.target.value))}
            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#16A34A]"
          >
            {assignments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.clientName} — {a.planTitle}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeAssignment && (
        <>
          {/* Compact assignment summary */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">
                {activeAssignment.clientName} · Coached by {activeAssignment.coachName} · Start{' '}
                <span className="font-mono tabular-nums">{activeAssignment.startDate}</span>
              </p>
              <h2 className="mt-0.5 text-base font-semibold text-[#0F172A]">
                {activeAssignment.planTitle}
              </h2>
              {activeAssignment.welcomeNote && (
                <p className="mt-1 text-xs text-[#475569]">{activeAssignment.welcomeNote}</p>
              )}
            </div>
            <div className="shrink-0 text-left md:text-right">
              <p className="text-xs text-[#64748B]">Sets logged</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-[#0F172A]">
                {activeAssignment.logs?.length ?? activeAssignment.completedSets}
              </p>
            </div>
          </div>

          {/* Day tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {days.map((day, idx) => (
              <button
                key={day.id}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDayIdx === idx
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {day.label}
              </button>
            ))}
          </div>

          {/* Split Player Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Exercise Queue */}
            <div className="lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <p className="text-xs font-medium text-[#0F172A]">
                  {activeDay?.focusArea || 'Training exercises'}
                </p>
                <p className="text-xs text-[#64748B] font-mono tabular-nums">
                  {exercises.length} prescribed exercises
                </p>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {exercises.map((ex, idx) => {
                  const isSelected = activeExercise?.id === ex.id;
                  const countLogged = (activeAssignment.logs ?? []).filter(
                    (l) => l.exerciseId === ex.id,
                  ).length;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        setSelectedExerciseId(ex.id);
                        setRepsInput(ex.reps);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#F1F5F9]' : 'bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-[#0F172A] leading-snug">
                          {idx + 1}. {ex.exerciseName}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[#16A34A] shrink-0">
                          {countLogged}/{ex.sets}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-mono tabular-nums text-[#64748B]">
                        {ex.sets} × {ex.reps} · Tempo {ex.tempo} · Rest {ex.restSec}s
                      </p>
                      <p className="mt-1 text-xs text-[#475569]">
                        {ex.video?.streamUrl
                          ? 'Coach video attached'
                          : ex.video
                            ? 'Form guide poster linked'
                            : 'No video linked'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Exercise Video + Set Logger */}
            <div className="lg:col-span-8 space-y-5">
              {activeExercise && (
                <>
                  <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
                    <div className="relative aspect-video bg-[#0F172A]">
                      {activeExercise.video?.streamUrl ? (
                        <video
                          ref={videoRef}
                          src={activeExercise.video.streamUrl}
                          poster={activeExercise.video.posterUrl || undefined}
                          controls
                          loop={loop}
                          playsInline
                          className="w-full h-full object-contain bg-black"
                        />
                      ) : (
                        <div className="relative w-full h-full">
                          {activeExercise.video?.posterUrl ? (
                            <img
                              src={activeExercise.video.posterUrl}
                              alt={activeExercise.exerciseName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-80"
                            />
                          ) : null}
                          <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center p-6 text-center text-white">
                            <Play className="h-8 w-8 text-white/80 mb-2" />
                            <p className="text-sm font-medium">
                              Coach demonstration clip not uploaded yet
                            </p>
                            <p className="mt-1 text-xs text-white/75 max-w-sm">
                              Review the prescribed cues below, or ask your coach to attach a video
                              demonstration from the Video Library.
                            </p>
                            {canAttachVideo && (
                              <button
                                type="button"
                                onClick={onOpenUploadForExercise}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                              >
                                <Upload className="h-3.5 w-3.5" />
                                Upload Demo Video
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Video controls row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLoop((v) => !v)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium cursor-pointer ${
                            loop
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-white border border-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          <Repeat className="h-3.5 w-3.5" />
                          Loop rep
                        </button>
                        <span className="text-[#64748B] font-mono tabular-nums">
                          {activeExercise.targetLoad || 'Follow coach notes'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-[#64748B] mr-1">Speed</span>
                        {[0.5, 0.75, 1, 1.25].map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => setSpeed(rate)}
                            className={`rounded-md px-2 py-1 font-mono tabular-nums cursor-pointer ${
                              speed === rate
                                ? 'bg-[#0F172A] text-white'
                                : 'bg-white border border-[#E2E8F0] text-[#475569]'
                            }`}
                          >
                            {rate}×
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-5 space-y-5">
                      <div>
                        <h3 className="text-lg font-semibold text-[#0F172A]">
                          {activeExercise.exerciseName}
                        </h3>
                        <p className="mt-1 text-xs font-mono tabular-nums text-[#475569]">
                          {activeExercise.sets} sets · {activeExercise.reps} reps · Tempo{' '}
                          {activeExercise.tempo} · Rest {activeExercise.restSec}s
                        </p>
                        {activeExercise.coachNotes && (
                          <p className="mt-2.5 text-sm text-[#334155] leading-relaxed">
                            {activeExercise.coachNotes}
                          </p>
                        )}
                      </div>

                      {/* Timestamp checkpoints */}
                      {activeExercise.video && activeExercise.video.markers.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-[#64748B] mb-2">
                            Coach form checkpoints
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {activeExercise.video.markers.map((marker, idx) => (
                              <button
                                key={idx}
                                type="button"
                                disabled={!activeExercise.video?.streamUrl}
                                onClick={() => jumpTo(marker.timeSec)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] disabled:opacity-60 px-3 py-1.5 text-xs text-[#0F172A] cursor-pointer"
                              >
                                <Clock className="h-3 w-3 text-[#16A34A]" />
                                <span className="font-mono tabular-nums text-[#16A34A]">
                                  {fmtTime(marker.timeSec)}
                                </span>
                                <span>{marker.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Cues */}
                      {activeExercise.video && activeExercise.video.cues.length > 0 && (
                        <ul className="space-y-2 border-t border-[#E2E8F0] pt-4">
                          {activeExercise.video.cues.map((cue, idx) => (
                            <li key={idx} className="flex items-start gap-2.5 text-xs text-[#334155]">
                              <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                              <span>{cue}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Set Logger */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-[#0F172A]">Log completed set</h3>
                    <form
                      onSubmit={handleLogSubmit}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3"
                    >
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-[#64748B] mb-1">Weight (kg)</label>
                        <input
                          type="text"
                          value={weightInput}
                          onChange={(e) => setWeightInput(e.target.value)}
                          placeholder="60"
                          className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-[#64748B] mb-1">Reps</label>
                        <input
                          type="text"
                          required
                          value={repsInput}
                          onChange={(e) => setRepsInput(e.target.value)}
                          placeholder="8"
                          className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Form note (optional)
                        </label>
                        <input
                          type="text"
                          value={noteInput}
                          onChange={(e) => setNoteInput(e.target.value)}
                          placeholder="Felt controlled on descent"
                          className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-end">
                        <button
                          type="submit"
                          disabled={logging}
                          className="w-full rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-3 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                        >
                          {logging ? 'Saving...' : 'Log Set'}
                        </button>
                      </div>
                    </form>

                    {exerciseLogs.length > 0 && (
                      <div className="border-t border-[#E2E8F0] pt-3 divide-y divide-[#E2E8F0]">
                        {exerciseLogs.map((log) => (
                          <div
                            key={log.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                                Set {log.setNumber}
                              </span>
                              <span className="font-mono tabular-nums text-[#475569]">
                                {log.weightKg ? `${log.weightKg} kg × ` : ''}
                                {log.completedReps} reps
                              </span>
                              {log.clientNote && (
                                <span className="text-[#64748B]">· {log.clientNote}</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteLog(log.id)}
                              aria-label="Delete logged set"
                              className="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {partnerAds.length > 0 && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">Member offers & partner perks</h3>
              <p className="text-xs text-[#64748B]">Exclusive deals from your gym and training partners</p>
            </div>
            {onOpenWebsite && (
              <button
                type="button"
                onClick={onOpenWebsite}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] hover:underline cursor-pointer"
              >
                See all offers
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {partnerAds.slice(0, 2).map((ad) => (
              <div
                key={ad.id}
                className="flex items-center gap-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                {ad.imageUrl && (
                  <img
                    src={ad.imageUrl}
                    alt={ad.title}
                    className="h-16 w-24 shrink-0 rounded-md object-cover border border-[#E2E8F0]"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-[#64748B] truncate">
                    {ad.advertiser} · {ad.category}
                  </p>
                  <p className="text-sm font-semibold text-[#0F172A] truncate">{ad.title}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    {ad.promoCode ? (
                      <button
                        type="button"
                        onClick={() => void handleCopyAdCode(ad)}
                        className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        {ad.promoCode}
                        {copiedAdId === ad.id ? (
                          <Check className="h-3 w-3 text-[#16A34A]" />
                        ) : (
                          <Copy className="h-3 w-3 text-[#64748B]" />
                        )}
                      </button>
                    ) : null}
                    {ad.ctaUrl && (ad.ctaUrl.startsWith('https://') || ad.ctaUrl.startsWith('http://')) && (
                      <a
                        href={ad.ctaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          fetch(`/api/public/ads/${ad.id}/click`, { method: 'POST' }).catch(() => {});
                        }}
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#16A34A] hover:underline"
                      >
                        {ad.ctaLabel}
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
