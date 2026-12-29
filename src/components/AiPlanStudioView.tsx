import { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  FilePenLine,
  RefreshCw,
  Save,
  Sparkles,
  UserPlus,
  Video,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  calculateBodyMetrics,
  cmToFtIn,
  cmToIn,
  ftInToCm,
  inToCm,
  kgToLbs,
  lbsToKg,
} from '../lib/bodyMetrics.ts';
import type {
  ActivityLevel,
  AiGeneratedPlanDTO,
  BiologicalSex,
  MeasurementUnit,
  UserDTO,
  VideoAssetDTO,
} from '../shared/types.ts';
import type { PlanBuilderPayload } from './PlanBuilderModal.tsx';

interface AiPlanStudioViewProps {
  clients: UserDTO[];
  videos: VideoAssetDTO[];
  canManagePlans: boolean;
  onOpenInBuilder: (draft: PlanBuilderPayload) => void;
  onSavePlan: (payload: PlanBuilderPayload) => Promise<number | void>;
  onSaveAndAssign?: (payload: PlanBuilderPayload, clientId: number) => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const GOALS = ['Fat Loss', 'Hypertrophy', 'Strength', 'Conditioning', 'Mobility'] as const;
const EQUIPMENT_OPTIONS = [
  'Full Gym',
  'Dumbbells & Bench',
  'Home Garage Rack',
  'Bodyweight Only',
] as const;

const ACTIVITY_OPTIONS: Array<{ value: ActivityLevel; label: string }> = [
  { value: 'sedentary', label: 'Sedentary (desk job, little exercise)' },
  { value: 'light', label: 'Lightly active (1–2 workouts / wk)' },
  { value: 'moderate', label: 'Moderately active (3–4 workouts / wk)' },
  { value: 'active', label: 'Very active (5–6 workouts / wk)' },
  { value: 'athlete', label: 'Athlete (daily intense training)' },
];

function bmiBarPercent(bmi: number): number {
  const clamped = Math.max(15, Math.min(38, bmi));
  return ((clamped - 15) / (38 - 15)) * 100;
}

function bfBarPercent(sex: BiologicalSex, pct: number): number {
  const min = sex === 'male' ? 4 : 10;
  const max = sex === 'male' ? 38 : 44;
  const clamped = Math.max(min, Math.min(max, pct));
  return ((clamped - min) / (max - min)) * 100;
}

function toBuilderPayload(
  plan: AiGeneratedPlanDTO,
  status: 'draft' | 'published',
): PlanBuilderPayload {
  return {
    title: plan.title,
    goal: plan.goal,
    difficulty: plan.difficulty,
    durationWeeks: plan.durationWeeks,
    status,
    description: `${plan.description}\n\nAI Body Notes: ${plan.bodyAnalysis.summary}`.trim(),
    days: plan.days.map((d) => ({
      label: d.label,
      focusArea: d.focusArea,
      exercises: d.exercises.map((ex) => ({
        videoId: ex.videoId,
        exerciseName: ex.exerciseName,
        sets: ex.sets,
        reps: ex.reps,
        tempo: ex.tempo,
        restSec: ex.restSec,
        targetLoad: ex.targetLoad,
        coachNotes: ex.coachNotes,
      })),
    })),
  };
}

export function AiPlanStudioView({
  clients,
  videos,
  canManagePlans,
  onOpenInBuilder,
  onSavePlan,
  onSaveAndAssign,
  onNotify,
}: AiPlanStudioViewProps) {
  const [unit, setUnit] = useState<MeasurementUnit>('metric');
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [sex, setSex] = useState<BiologicalSex>('male');
  const [ageYears, setAgeYears] = useState<number>(29);

  // Store canonical measurements in cm / kg so switching units is lossless
  const [heightCm, setHeightCm] = useState<number>(178);
  const [weightKg, setWeightKg] = useState<number>(82);
  const [neckCm, setNeckCm] = useState<number>(38);
  const [waistCm, setWaistCm] = useState<number>(86);
  const [hipCm, setHipCm] = useState<number>(98);
  const [manualBfInput, setManualBfInput] = useState<string>('');

  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');
  const [goal, setGoal] = useState<(typeof GOALS)[number]>('Fat Loss');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    'Intermediate',
  );
  const [daysPerWeek, setDaysPerWeek] = useState<number>(4);
  const [durationWeeks, setDurationWeeks] = useState<number>(6);
  const [sessionMinutes, setSessionMinutes] = useState<number>(55);
  const [equipment, setEquipment] = useState<(typeof EQUIPMENT_OPTIONS)[number]>('Full Gym');
  const [notes, setNotes] = useState<string>('');

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedPlan, setGeneratedPlan] = useState<AiGeneratedPlanDTO | null>(null);
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const selectedClient = clients.find((c) => String(c.id) === selectedClientId) ?? null;

  const manualBodyFatPct =
    manualBfInput.trim() === '' ? null : Number.isFinite(Number(manualBfInput)) ? Number(manualBfInput) : null;

  const metrics = useMemo(
    () =>
      calculateBodyMetrics({
        sex,
        ageYears,
        heightCm,
        weightKg,
        neckCm,
        waistCm,
        hipCm,
        manualBodyFatPct,
        activityLevel,
        goal,
      }),
    [sex, ageYears, heightCm, weightKg, neckCm, waistCm, hipCm, manualBodyFatPct, activityLevel, goal],
  );

  const videoMap = useMemo(() => {
    const map = new Map<number, VideoAssetDTO>();
    for (const v of videos) map.set(v.id, v);
    return map;
  }, [videos]);

  const ftIn = cmToFtIn(heightCm);
  const fmtWeight = (kg: number) =>
    unit === 'imperial' ? `${kgToLbs(kg).toFixed(1)} lb` : `${kg.toFixed(1)} kg`;

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const client = clients.find((c) => String(c.id) === clientId);
    if (!client) return;
    if (client.trainingGoal) {
      const lower = client.trainingGoal.toLowerCase();
      if (lower.includes('fat') || lower.includes('lean') || lower.includes('weight')) setGoal('Fat Loss');
      else if (lower.includes('muscle') || lower.includes('hypertrophy') || lower.includes('size')) setGoal('Hypertrophy');
      else if (lower.includes('strength') || lower.includes('squat') || lower.includes('deadlift')) setGoal('Strength');
      else if (lower.includes('mobility') || lower.includes('flex')) setGoal('Mobility');
      else if (lower.includes('cardio') || lower.includes('endurance')) setGoal('Conditioning');
      setNotes((cur) => cur || `Client goal: ${client.trainingGoal}`);
    }
  };

  const handleGeneratePlan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const res = await authFetch('/api/ai/generate-plan', {
        method: 'POST',
        body: JSON.stringify({
          clientName: selectedClient?.fullName ?? '',
          sex,
          ageYears,
          heightCm,
          weightKg,
          neckCm,
          waistCm,
          hipCm,
          manualBodyFatPct,
          activityLevel,
          goal,
          difficulty,
          daysPerWeek,
          durationWeeks,
          sessionMinutes,
          equipment,
          notes: notes.trim(),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        plan?: AiGeneratedPlanDTO;
        error?: string;
      };
      if (!res.ok || !payload.plan) {
        throw new Error(payload.error || 'Unable to generate AI workout plan.');
      }
      setGeneratedPlan(payload.plan);
      setActiveDayIdx(0);
      onNotify(`Prepared ${payload.plan.days.length}-day AI workout plan.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI plan generation failed.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDirectly = async (assignToClient: boolean) => {
    if (!generatedPlan) return;
    setSaving(true);
    try {
      const payload = toBuilderPayload(generatedPlan, 'published');
      if (assignToClient && selectedClient && onSaveAndAssign) {
        await onSaveAndAssign(payload, selectedClient.id);
      } else {
        await onSavePlan(payload);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopySummary = async () => {
    if (!generatedPlan) return;
    const lines = [
      `${generatedPlan.title} (${generatedPlan.durationWeeks} weeks · ${generatedPlan.goal} · ${generatedPlan.difficulty})`,
      `BMI: ${metrics.bmi} (${metrics.bmiCategory})${metrics.bodyFatPct !== null ? ` · Body Fat: ${metrics.bodyFatPct}% (${metrics.bodyFatCategory})` : ''}`,
      `Daily Target: ${metrics.targetCaloriesKcal} kcal · ${metrics.proteinGrams}g protein`,
      '',
      generatedPlan.bodyAnalysis.summary,
      '',
      ...generatedPlan.days.flatMap((d) => [
        `## ${d.label} (${d.focusArea})`,
        ...d.exercises.map(
          (ex) => `- ${ex.exerciseName}: ${ex.sets} x ${ex.reps} | Tempo ${ex.tempo} | Rest ${ex.restSec}s | ${ex.targetLoad}`,
        ),
        '',
      ]),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      onNotify('Copied plan summary to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Unable to copy automatically.', 'error');
    }
  };

  const activeDay = generatedPlan?.days[activeDayIdx] ?? generatedPlan?.days[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Crisp White Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#0F172A]">
              AI Plan Studio
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#16A34A] whitespace-nowrap">
              <Sparkles className="h-3 w-3" />
              BMI · Body Fat · Plan AI
            </span>
          </div>
          <p className="mt-1 text-sm text-[#475569]">
            Calculate BMI, body fat percentage, lean mass, and daily targets — then let AI build a
            tailored multi-day workout linked to your video library.
          </p>
        </div>

        {/* Metric / Imperial Toggle */}
        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center rounded-lg border border-[#E2E8F0] bg-white p-1 shrink-0">
          {(['metric', 'imperial'] as MeasurementUnit[]).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUnit(u)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                unit === u
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {u === 'metric' ? 'Metric (cm / kg)' : 'Imperial (ft / lb)'}
            </button>
          ))}
        </div>
      </div>

      {/* Main White Two-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Body Composition Inputs & Plan Brief */}
        <form
          onSubmit={(e) => void handleGeneratePlan(e)}
          className="xl:col-span-5 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#FFFFFF]">
            <h2 className="text-sm font-semibold text-[#0F172A]">1. Body Metrics & Measurements</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Uses WHO BMI and U.S. Navy circumference equations for body fat estimation.
            </p>
          </div>

          <div className="p-5 space-y-4">
            {clients.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Client (optional)
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => handleSelectClient(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#16A34A]"
                >
                  <option value="">General profile (assign later)</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} {c.trainingGoal ? `— ${c.trainingGoal}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Sex & Age */}
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-7">
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Sex</label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
                  {(['male', 'female'] as BiologicalSex[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSex(s)}
                      className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                        sex === s
                          ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="col-span-5">
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Age (yrs)</label>
                <input
                  type="number"
                  min={14}
                  max={100}
                  value={ageYears}
                  onChange={(e) => setAgeYears(Number(e.target.value) || 25)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            {/* Height & Weight */}
            <div className="grid grid-cols-2 gap-3">
              {unit === 'metric' ? (
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={250}
                    step="0.5"
                    value={Math.round(heightCm * 10) / 10}
                    onChange={(e) => setHeightCm(Number(e.target.value) || 170)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Height (ft / in)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min={3}
                      max={8}
                      value={ftIn.ft}
                      onChange={(e) =>
                        setHeightCm(ftInToCm(Number(e.target.value) || 5, ftIn.inches))
                      }
                      aria-label="Height feet"
                      className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={11.9}
                      step="0.5"
                      value={ftIn.inches}
                      onChange={(e) =>
                        setHeightCm(ftInToCm(ftIn.ft, Number(e.target.value) || 0))
                      }
                      aria-label="Height inches"
                      className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Weight ({unit === 'metric' ? 'kg' : 'lb'})
                </label>
                <input
                  type="number"
                  min={unit === 'metric' ? 25 : 55}
                  max={unit === 'metric' ? 350 : 770}
                  step="0.5"
                  value={
                    unit === 'metric'
                      ? Math.round(weightKg * 10) / 10
                      : Math.round(kgToLbs(weightKg) * 10) / 10
                  }
                  onChange={(e) => {
                    const val = Number(e.target.value) || 70;
                    setWeightKg(unit === 'metric' ? val : lbsToKg(val));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            {/* Circumferences for U.S. Navy Body Fat */}
            <div className={`grid gap-3 ${sex === 'female' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Neck ({unit === 'metric' ? 'cm' : 'in'})
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={
                    unit === 'metric'
                      ? Math.round(neckCm * 10) / 10
                      : Math.round(cmToIn(neckCm) * 10) / 10
                  }
                  onChange={(e) => {
                    const v = Number(e.target.value) || 0;
                    setNeckCm(unit === 'metric' ? v : inToCm(v));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Waist ({unit === 'metric' ? 'cm' : 'in'})
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={
                    unit === 'metric'
                      ? Math.round(waistCm * 10) / 10
                      : Math.round(cmToIn(waistCm) * 10) / 10
                  }
                  onChange={(e) => {
                    const v = Number(e.target.value) || 0;
                    setWaistCm(unit === 'metric' ? v : inToCm(v));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              {sex === 'female' && (
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Hip ({unit === 'metric' ? 'cm' : 'in'})
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={
                      unit === 'metric'
                        ? Math.round(hipCm * 10) / 10
                        : Math.round(cmToIn(hipCm) * 10) / 10
                    }
                    onChange={(e) => {
                      const v = Number(e.target.value) || 0;
                      setHipCm(unit === 'metric' ? v : inToCm(v));
                    }}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Known body fat % (optional)
                </label>
                <input
                  type="number"
                  min={3}
                  max={60}
                  step="0.1"
                  value={manualBfInput}
                  onChange={(e) => setManualBfInput(e.target.value)}
                  placeholder="Override DEXA / caliper"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Activity level
                </label>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs text-[#0F172A] focus:outline-none focus:border-[#16A34A]"
                >
                  {ACTIVITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 border-t border-b border-[#E2E8F0] bg-[#FFFFFF]">
            <h2 className="text-sm font-semibold text-[#0F172A]">2. AI Training Plan Brief</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Customize schedule, experience, and equipment before generating.
            </p>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Goal</label>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as (typeof GOALS)[number])}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                >
                  {GOALS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')
                  }
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Days / wk</label>
                <select
                  value={daysPerWeek}
                  onChange={(e) => setDaysPerWeek(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                >
                  {[2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {d} days
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Weeks</label>
                <input
                  type="number"
                  min={2}
                  max={16}
                  value={durationWeeks}
                  onChange={(e) => setDurationWeeks(Math.max(2, Math.min(16, Number(e.target.value) || 6)))}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Min / sess</label>
                <input
                  type="number"
                  min={25}
                  max={120}
                  step={5}
                  value={sessionMinutes}
                  onChange={(e) =>
                    setSessionMinutes(Math.max(25, Math.min(120, Number(e.target.value) || 55)))
                  }
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">Equipment</label>
              <select
                value={equipment}
                onChange={(e) =>
                  setEquipment(e.target.value as (typeof EQUIPMENT_OPTIONS)[number])
                }
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
              >
                {EQUIPMENT_OPTIONS.map((eq) => (
                  <option key={eq} value={eq}>
                    {eq}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Injuries, focus areas, or notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Protect left knee, prioritize upper back posture, no heavy overhead pressing."
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              {generating ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Preparing AI Workout Plan...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Prepare AI Workout Plan
                </>
              )}
            </button>
          </div>
        </form>

        {/* RIGHT: Live Calculated Metrics + AI-Generated Plan */}
        <div className="xl:col-span-7 space-y-5">
          {/* Live KPI Row: BMI, Body Fat, Lean/Fat Mass, Daily Targets */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* BMI Card */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Body Mass Index (BMI)</p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#0F172A]">
                    {metrics.bmi.toFixed(1)}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    metrics.bmiCategory === 'Healthy'
                      ? 'text-[#16A34A]'
                      : metrics.bmiCategory === 'Obese'
                        ? 'text-[#DC2626]'
                        : 'text-[#D97706]'
                  }`}
                >
                  {metrics.bmiCategory}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="relative h-2 w-full rounded-full bg-[#F1F5F9] overflow-hidden flex">
                  <div className="h-full w-[15%] bg-[#CBD5E1]" />
                  <div className="h-full w-[28%] bg-[#BBF7D0]" />
                  <div className="h-full w-[22%] bg-[#FDE68A]" />
                  <div className="h-full flex-1 bg-[#FECACA]" />
                  <span
                    className="absolute top-0 bottom-0 w-1 rounded-full bg-[#0F172A]"
                    style={{ left: `calc(${bmiBarPercent(metrics.bmi)}% - 2px)` }}
                  />
                </div>
                <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
                  Healthy range: {fmtWeight(metrics.healthyWeightMinKg)} –{' '}
                  {fmtWeight(metrics.healthyWeightMaxKg)}
                </p>
              </div>
            </div>

            {/* Body Fat Card */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    Estimated Body Fat ({metrics.bodyFatMethod === 'manual' ? 'Manual' : 'U.S. Navy'})
                  </p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#0F172A]">
                    {metrics.bodyFatPct !== null ? `${metrics.bodyFatPct.toFixed(1)}%` : '—'}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#16A34A]">
                  {metrics.bodyFatCategory}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="relative h-2 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#16A34A] transition-all duration-200"
                    style={{
                      width:
                        metrics.bodyFatPct !== null
                          ? `${bfBarPercent(sex, metrics.bodyFatPct)}%`
                          : '0%',
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
                  {metrics.leanMassKg !== null && metrics.fatMassKg !== null
                    ? `Lean: ${fmtWeight(metrics.leanMassKg)} · Fat: ${fmtWeight(metrics.fatMassKg)}`
                    : 'Enter neck & waist (plus hip for female)'}
                </p>
              </div>
            </div>

            {/* Energy / Calories */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#64748B]">Daily Energy Target ({goal})</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                  {metrics.targetCaloriesKcal.toLocaleString('en-GB')}
                  <span className="ml-1 font-sans text-xs font-normal text-[#64748B]">kcal</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] font-mono tabular-nums">
                  BMR {metrics.bmrKcal.toLocaleString('en-GB')} · TDEE{' '}
                  {metrics.tdeeKcal.toLocaleString('en-GB')} kcal
                </p>
              </div>
              <Activity className="h-5 w-5 text-[#16A34A] shrink-0" />
            </div>

            {/* Protein Target */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#64748B]">Daily Protein Target</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                  {metrics.proteinGrams}
                  <span className="ml-1 font-sans text-xs font-normal text-[#64748B]">g / day</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  {metrics.leanMassKg !== null
                    ? 'Anchored to calculated lean mass'
                    : 'Estimated from bodyweight'}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-1 rounded-md tabular-nums">
                {metrics.proteinGrams * 4} kcal
              </span>
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="rounded-xl border border-red-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#991B1B]">{error}</p>
              <button
                type="button"
                onClick={() => void handleGeneratePlan()}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-[#991B1B] hover:bg-red-50 cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {/* AI Plan Output Surface (Clean White) */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
            {generating ? (
              <div className="p-5 sm:p-8 space-y-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F0FDF4] text-[#16A34A]">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Preparing your customized {daysPerWeek}-day plan...
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Matching BMI {metrics.bmi}, body fat{' '}
                      {metrics.bodyFatPct !== null ? `${metrics.bodyFatPct}%` : 'profile'}, and{' '}
                      {videos.length} library videos.
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-12 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] animate-pulse"
                    />
                  ))}
                </div>
              </div>
            ) : !generatedPlan ? (
              <div className="p-6 sm:p-10 text-center space-y-3">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#16A34A]">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div className="max-w-md mx-auto">
                  <h3 className="text-base font-semibold text-[#0F172A]">
                    Ready to prepare a tailored training plan
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    Review the calculated BMI, body fat %, lean mass, and daily targets above, then
                    select <span className="font-medium text-[#0F172A]">Prepare AI Workout Plan</span>{' '}
                    to build a multi-day block ready to edit, save, or assign.
                  </p>
                </div>
              </div>
            ) : (
              <div>
                {/* Plan Header */}
                <div className="p-5 sm:p-6 border-b border-[#E2E8F0] space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#16A34A]">
                        AI-Prepared Plan · {generatedPlan.goal} · {generatedPlan.difficulty} ·{' '}
                        {generatedPlan.durationWeeks} wks
                      </p>
                      <h2 className="mt-1 text-lg font-semibold text-[#0F172A]">
                        {generatedPlan.title}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                        {generatedPlan.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGeneratePlan()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Regenerate
                    </button>
                  </div>

                  {/* Concise AI Body Analysis Strip */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-3">
                      <p className="text-xs font-medium text-[#0F172A]">Coach Analysis</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#475569]">
                        {generatedPlan.bodyAnalysis.summary}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#64748B]">Calories</p>
                      <p className="mt-0.5 text-xs text-[#0F172A]">
                        {generatedPlan.bodyAnalysis.calorieGuideline}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#64748B]">Protein</p>
                      <p className="mt-0.5 text-xs text-[#0F172A]">
                        {generatedPlan.bodyAnalysis.proteinGuideline}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#64748B]">Cardio & Steps</p>
                      <p className="mt-0.5 text-xs text-[#0F172A]">
                        {generatedPlan.bodyAnalysis.cardioGuideline}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Day Selector Tabs */}
                <div className="px-5 pt-4 flex items-center gap-1 overflow-x-auto border-b border-[#E2E8F0]">
                  {generatedPlan.days.map((d, idx) => (
                    <button
                      key={d.label}
                      type="button"
                      onClick={() => setActiveDayIdx(idx)}
                      className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                        activeDayIdx === idx
                          ? 'border-[#16A34A] text-[#0F172A]'
                          : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      Day {idx + 1}
                    </button>
                  ))}
                </div>

                {/* Active Day Exercises */}
                {activeDay && (
                  <div className="p-5 space-y-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0F172A]">{activeDay.label}</h3>
                      {activeDay.focusArea && (
                        <p className="text-xs text-[#64748B]">{activeDay.focusArea}</p>
                      )}
                    </div>

                    <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] overflow-hidden">
                      {activeDay.exercises.map((ex, idx) => {
                        const linkedVideo = ex.videoId ? videoMap.get(ex.videoId) : undefined;
                        return (
                          <div key={`${ex.exerciseName}-${idx}`} className="p-3.5 bg-white">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <p className="text-sm font-semibold text-[#0F172A]">
                                  {ex.exerciseName}
                                </p>
                                {linkedVideo && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 text-[11px] font-medium text-[#16A34A]">
                                    <Video className="h-3 w-3" />
                                    Video linked
                                  </span>
                                )}
                              </div>
                              <p className="font-mono text-xs tabular-nums text-[#334155] sm:whitespace-nowrap shrink-0">
                                {ex.sets} × {ex.reps} · Tempo {ex.tempo} · Rest {ex.restSec}s
                              </p>
                            </div>
                            <p className="mt-1 sm:pl-6 text-xs text-[#475569]">
                              <span className="font-medium text-[#0F172A]">{ex.targetLoad}</span>
                              {ex.coachNotes ? ` — ${ex.coachNotes}` : ''}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Action Footer */}
                <div className="px-4 sm:px-5 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopySummary()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-3 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy Summary'}
                  </button>

                  {canManagePlans ? (
                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => onOpenInBuilder(toBuilderPayload(generatedPlan, 'draft'))}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-3.5 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
                      >
                        <FilePenLine className="h-3.5 w-3.5" />
                        Edit in Plan Builder
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSaveDirectly(false)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0F172A] bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 px-3.5 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {saving ? 'Saving...' : 'Save Plan'}
                      </button>

                      {selectedClient && onSaveAndAssign && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveDirectly(true)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Save & Assign to {selectedClient.fullName.split(' ')[0]}
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[#64748B]">
                      Share this summary with your coach to publish it to your workout player.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
