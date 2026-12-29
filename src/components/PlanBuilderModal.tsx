import { useEffect, useState } from 'react';
import { Plus, Trash2, Video, X } from 'lucide-react';
import type { VideoAssetDTO, WorkoutPlanDTO } from '../shared/types.ts';

export interface PlanBuilderPayload {
  title: string;
  goal: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  durationWeeks: number;
  status: 'draft' | 'published';
  description: string;
  days: Array<{
    label: string;
    focusArea: string;
    exercises: Array<{
      videoId: number | null;
      exerciseName: string;
      sets: number;
      reps: string;
      tempo: string;
      restSec: number;
      targetLoad: string;
      coachNotes: string;
    }>;
  }>;
}

interface PlanBuilderModalProps {
  open: boolean;
  editingPlan: WorkoutPlanDTO | null;
  initialDraft?: PlanBuilderPayload | null;
  videos: VideoAssetDTO[];
  onClose: () => void;
  onSave: (payload: PlanBuilderPayload, planId?: number) => Promise<void>;
  onQuickUploadVideo: () => void;
}

const GOALS = ['Strength', 'Hypertrophy', 'Mobility', 'Fat Loss', 'Conditioning'];

function defaultDay(index: number) {
  return {
    label: `Day ${index + 1} — Training Session`,
    focusArea: '',
    exercises: [
      {
        videoId: null as number | null,
        exerciseName: '',
        sets: 3,
        reps: '8-10',
        tempo: '3-1-1-0',
        restSec: 90,
        targetLoad: 'RPE 7.5',
        coachNotes: '',
      },
    ],
  };
}

export function PlanBuilderModal({
  open,
  editingPlan,
  initialDraft = null,
  videos,
  onClose,
  onSave,
  onQuickUploadVideo,
}: PlanBuilderModalProps) {
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('Strength');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [durationWeeks, setDurationWeeks] = useState(6);
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [description, setDescription] = useState('');
  const [days, setDays] = useState<PlanBuilderPayload['days']>([defaultDay(0)]);
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingPlan) {
      setTitle(editingPlan.title);
      setGoal(editingPlan.goal);
      setDifficulty(
        editingPlan.difficulty === 'Beginner' || editingPlan.difficulty === 'Advanced'
          ? editingPlan.difficulty
          : 'Intermediate',
      );
      setDurationWeeks(editingPlan.durationWeeks);
      setStatus(editingPlan.status);
      setDescription(editingPlan.description);
      const mappedDays =
        editingPlan.days && editingPlan.days.length > 0
          ? editingPlan.days.map((d) => ({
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
            }))
          : [defaultDay(0)];
      setDays(mappedDays);
      setActiveDayIdx(0);
    } else if (initialDraft) {
      setTitle(initialDraft.title);
      setGoal(initialDraft.goal);
      setDifficulty(initialDraft.difficulty);
      setDurationWeeks(initialDraft.durationWeeks);
      setStatus(initialDraft.status);
      setDescription(initialDraft.description);
      setDays(initialDraft.days.length > 0 ? initialDraft.days : [defaultDay(0)]);
      setActiveDayIdx(0);
    } else {
      setTitle('');
      setGoal('Strength');
      setDifficulty('Intermediate');
      setDurationWeeks(6);
      setStatus('published');
      setDescription('');
      setDays([defaultDay(0)]);
      setActiveDayIdx(0);
    }
    setError(null);
  }, [open, editingPlan, initialDraft]);

  if (!open) return null;

  const currentDay = days[activeDayIdx] ?? days[0];

  const updateDay = (idx: number, patch: Partial<PlanBuilderPayload['days'][number]>) => {
    setDays((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const addDay = () => {
    const nextIdx = days.length;
    setDays((prev) => [...prev, defaultDay(nextIdx)]);
    setActiveDayIdx(nextIdx);
  };

  const removeDay = (idx: number) => {
    if (days.length <= 1) return;
    setDays((prev) => prev.filter((_, i) => i !== idx));
    setActiveDayIdx((cur) => Math.max(0, Math.min(cur, days.length - 2)));
  };

  const addExercise = (dayIdx: number) => {
    setDays((prev) =>
      prev.map((d, i) =>
        i === dayIdx
          ? {
              ...d,
              exercises: [
                ...d.exercises,
                {
                  videoId: null,
                  exerciseName: '',
                  sets: 3,
                  reps: '10',
                  tempo: '3-1-1-0',
                  restSec: 90,
                  targetLoad: '',
                  coachNotes: '',
                },
              ],
            }
          : d,
      ),
    );
  };

  const updateExercise = (
    dayIdx: number,
    exIdx: number,
    patch: Partial<PlanBuilderPayload['days'][number]['exercises'][number]>,
  ) => {
    setDays((prev) =>
      prev.map((d, i) =>
        i === dayIdx
          ? {
              ...d,
              exercises: d.exercises.map((ex, j) => (j === exIdx ? { ...ex, ...patch } : ex)),
            }
          : d,
      ),
    );
  };

  const removeExercise = (dayIdx: number, exIdx: number) => {
    setDays((prev) =>
      prev.map((d, i) =>
        i === dayIdx ? { ...d, exercises: d.exercises.filter((_, j) => j !== exIdx) } : d,
      ),
    );
  };

  const handleSubmit = async (e: React.FormEvent, nextStatus: 'draft' | 'published') => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError('Enter a workout plan title.');
      return;
    }

    const sanitizedDays = days.map((d, idx) => ({
      label: d.label.trim() || `Day ${idx + 1}`,
      focusArea: d.focusArea.trim(),
      exercises: d.exercises
        .filter((ex) => ex.exerciseName.trim().length > 0)
        .map((ex) => ({
          ...ex,
          exerciseName: ex.exerciseName.trim(),
          reps: ex.reps.trim() || '10',
          tempo: ex.tempo.trim() || '3-1-1-0',
          sets: Math.max(1, Number(ex.sets) || 3),
          restSec: Math.max(0, Number(ex.restSec) || 0),
        })),
    }));

    if (sanitizedDays.every((d) => d.exercises.length === 0)) {
      setError('Add at least one named exercise before saving the plan.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          goal,
          difficulty,
          durationWeeks: Math.max(1, Math.min(52, Number(durationWeeks) || 6)),
          status: nextStatus,
          description: description.trim(),
          days: sanitizedDays,
        },
        editingPlan?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save workout plan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-2 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => handleSubmit(e, status)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl bg-white border border-[#E2E8F0] rounded-xl overflow-hidden max-h-[94vh] sm:max-h-[92vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4 border-b border-[#E2E8F0] gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[#0F172A]">
              {editingPlan ? 'Edit Workout Plan' : 'New Workout Plan'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Build multi-day training blocks and link your uploaded demonstration videos to each exercise
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plan builder"
            className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6">
          {/* Plan Details */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-[#0F172A] mb-1">Plan title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 8-Week Strength Progression"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#0F172A] mb-1">Goal</label>
              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
              >
                {GOALS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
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
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#0F172A] mb-1">Weeks</label>
              <input
                type="number"
                min={1}
                max={52}
                value={durationWeeks}
                onChange={(e) => setDurationWeeks(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
              />
            </div>
            <div className="md:col-span-12">
              <label className="block text-xs font-medium text-[#0F172A] mb-1">Program overview</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Summarize the progression rules, expected weekly schedule, and key focus."
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>
          </div>

          {/* Day Selector Tabs */}
          <div className="border-t border-[#E2E8F0] pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {days.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveDayIdx(idx)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      activeDayIdx === idx
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    Day {idx + 1}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={addDay}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-dashed border-[#CBD5E1] text-[#475569] hover:border-[#16A34A] hover:text-[#16A34A] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Day
                </button>
              </div>

              {days.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeDay(activeDayIdx)}
                  className="text-xs text-[#DC2626] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Remove Day {activeDayIdx + 1}
                </button>
              )}
            </div>

            {currentDay && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#64748B] mb-1">
                      Session title
                    </label>
                    <input
                      type="text"
                      value={currentDay.label}
                      onChange={(e) => updateDay(activeDayIdx, { label: e.target.value })}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#64748B] mb-1">
                      Focus area
                    </label>
                    <input
                      type="text"
                      value={currentDay.focusArea}
                      onChange={(e) => updateDay(activeDayIdx, { focusArea: e.target.value })}
                      placeholder="e.g. Quads & Posterior Chain"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                </div>

                {/* Exercise Rows */}
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {currentDay.exercises.map((ex, exIdx) => (
                    <div key={exIdx} className="p-4 space-y-3 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-mono tabular-nums font-medium text-[#64748B]">
                          Exercise {exIdx + 1}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={onQuickUploadVideo}
                            className="inline-flex items-center gap-1 text-xs text-[#16A34A] hover:underline cursor-pointer whitespace-nowrap"
                          >
                            <Video className="h-3.5 w-3.5" />
                            Upload new clip
                          </button>
                          <button
                            type="button"
                            onClick={() => removeExercise(activeDayIdx, exIdx)}
                            aria-label="Remove exercise"
                            className="text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-5">
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            Exercise name
                          </label>
                          <input
                            type="text"
                            value={ex.exerciseName}
                            onChange={(e) =>
                              updateExercise(activeDayIdx, exIdx, { exerciseName: e.target.value })
                            }
                            placeholder="e.g. Barbell Back Squat"
                            className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-sm focus:outline-none focus:border-[#16A34A]"
                          />
                        </div>
                        <div className="md:col-span-7">
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            Linked form demonstration video
                          </label>
                          <select
                            value={ex.videoId ?? ''}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : null;
                              const picked = videos.find((v) => v.id === val);
                              updateExercise(activeDayIdx, exIdx, {
                                videoId: val,
                                exerciseName:
                                  !ex.exerciseName.trim() && picked
                                    ? picked.title
                                    : ex.exerciseName,
                              });
                            }}
                            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm focus:outline-none focus:border-[#16A34A]"
                          >
                            <option value="">No video attached</option>
                            {videos.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.title} ({v.streamUrl ? 'Video Ready' : 'Guide Poster'})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">Sets</label>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={ex.sets}
                            onChange={(e) =>
                              updateExercise(activeDayIdx, exIdx, {
                                sets: Number(e.target.value) || 1,
                              })
                            }
                            className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">Reps</label>
                          <input
                            type="text"
                            value={ex.reps}
                            onChange={(e) =>
                              updateExercise(activeDayIdx, exIdx, { reps: e.target.value })
                            }
                            placeholder="8-10"
                            className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">Tempo</label>
                          <input
                            type="text"
                            value={ex.tempo}
                            onChange={(e) =>
                              updateExercise(activeDayIdx, exIdx, { tempo: e.target.value })
                            }
                            placeholder="3-1-1-0"
                            className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">Rest (sec)</label>
                          <input
                            type="number"
                            min={0}
                            value={ex.restSec}
                            onChange={(e) =>
                              updateExercise(activeDayIdx, exIdx, {
                                restSec: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <label className="block text-[11px] text-[#64748B] mb-1">Target load</label>
                          <input
                            type="text"
                            value={ex.targetLoad}
                            onChange={(e) =>
                              updateExercise(activeDayIdx, exIdx, { targetLoad: e.target.value })
                            }
                            placeholder="RPE 8"
                            className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#16A34A]"
                          />
                        </div>
                      </div>

                      <input
                        type="text"
                        value={ex.coachNotes}
                        onChange={(e) =>
                          updateExercise(activeDayIdx, exIdx, { coachNotes: e.target.value })
                        }
                        placeholder="Optional coach note for this exercise..."
                        className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs focus:outline-none focus:border-[#16A34A]"
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => addExercise(activeDayIdx)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-3.5 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Exercise to Day {activeDayIdx + 1}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={(e) => {
                  setStatus('draft');
                  handleSubmit(e, 'draft');
                }}
                className="rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={(e) => {
                  setStatus('published');
                  handleSubmit(e, 'published');
                }}
                className="rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-5 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
              >
                {saving ? 'Saving...' : 'Publish Plan'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
