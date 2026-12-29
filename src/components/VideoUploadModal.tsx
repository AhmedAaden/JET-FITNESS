import { useEffect, useRef, useState } from 'react';
import { UploadCloud, X, Plus, Trash2, Film, Clock } from 'lucide-react';
import { getAuthToken } from '../lib/firebase.ts';
import type { VideoAssetDTO, VideoCueMarker } from '../shared/types.ts';

interface VideoUploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (video: VideoAssetDTO) => void;
}

const MUSCLE_GROUPS = ['Legs', 'Posterior Chain', 'Back', 'Chest', 'Shoulders', 'Core', 'Full Body'];
const EQUIPMENT_LIST = ['Barbell', 'Dumbbells', 'Cable Machine', 'Kettlebell', 'Machine', 'Bodyweight'];

export function VideoUploadModal({ open, onClose, onUploaded }: VideoUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [dragging, setDragging] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [muscleGroup, setMuscleGroup] = useState('Legs');
  const [equipment, setEquipment] = useState('Barbell');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [cueInput, setCueInput] = useState('');
  const [cues, setCues] = useState<string[]>([
    'Keep a neutral spine and brace before initiating the rep',
  ]);
  const [markers, setMarkers] = useState<VideoCueMarker[]>([]);
  const [markerLabel, setMarkerLabel] = useState('');
  const [markerTime, setMarkerTime] = useState(0);
  const [markerNote, setMarkerNote] = useState('');

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const resetForm = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setDurationSec(0);
    setTitle('');
    setDescription('');
    setMuscleGroup('Legs');
    setEquipment('Barbell');
    setDifficulty('Intermediate');
    setCueInput('');
    setCues(['Keep a neutral spine and brace before initiating the rep']);
    setMarkers([]);
    setMarkerLabel('');
    setMarkerTime(0);
    setMarkerNote('');
    setProgress(0);
    setError(null);
  };

  const handleClose = () => {
    if (uploading) return;
    resetForm();
    onClose();
  };

  const acceptFile = (incoming: File | undefined) => {
    if (!incoming) return;
    const allowedMimes = [
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'video/x-m4v',
      'video/x-matroska',
      'video/ogg',
      'video/3gpp',
    ];
    const ext = incoming.name.toLowerCase().split('.').pop() ?? '';
    const allowedExts = ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv', 'ogg', '3gp'];
    const mimeOk = allowedMimes.includes(incoming.type);
    const extOk = allowedExts.includes(ext);
    if (!mimeOk && !extOk) {
      setError('Unsupported format. Please upload an MP4, WebM, MOV, M4V, or MKV video.');
      return;
    }
    if (incoming.size > 50 * 1024 * 1024) {
      setError('Video exceeds the 50 MB upload limit. Trim or compress the clip and retry.');
      return;
    }
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(incoming);
    setFile(incoming);
    setPreviewUrl(nextUrl);
    if (!title.trim()) {
      const cleaned = incoming.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(cleaned.slice(0, 80));
    }
  };

  const addCue = () => {
    const trimmed = cueInput.trim();
    if (!trimmed) return;
    setCues((prev) => [...prev, trimmed].slice(0, 15));
    setCueInput('');
  };

  const captureCurrentTimestamp = () => {
    const t = previewVideoRef.current?.currentTime ?? 0;
    setMarkerTime(Math.round(t));
  };

  const addMarker = () => {
    const label = markerLabel.trim();
    if (!label) return;
    setMarkers((prev) =>
      [...prev, { timeSec: Math.max(0, Math.round(markerTime)), label, note: markerNote.trim() }].sort(
        (a, b) => a.timeSec - b.timeSec,
      ),
    );
    setMarkerLabel('');
    setMarkerNote('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 2) {
      setError('Enter an exercise title before saving.');
      return;
    }
    setError(null);
    setUploading(true);
    setProgress(5);

    try {
      const token = await getAuthToken();
      const formData = new FormData();
      if (file) formData.append('video', file);
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('muscleGroup', muscleGroup);
      formData.append('equipment', equipment);
      formData.append('difficulty', difficulty);
      formData.append('durationSec', String(Math.round(durationSec)));
      formData.append('cues', JSON.stringify(cues));
      formData.append('markers', JSON.stringify(markers));

      const result = await new Promise<VideoAssetDTO>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/videos/upload');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const pct = Math.min(96, Math.round((evt.loaded / evt.total) * 100));
            setProgress(pct);
          }
        };

        xhr.onload = () => {
          try {
            const payload = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300 && payload.video) {
              setProgress(100);
              resolve(payload.video as VideoAssetDTO);
            } else {
              reject(new Error(payload.error || 'Video upload failed.'));
            }
          } catch {
            reject(new Error('Unexpected server response during upload.'));
          }
        };

        xhr.onerror = () => reject(new Error('Network error while uploading video.'));
        xhr.send(formData);
      });

      onUploaded(result);
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload video.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={handleClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white border border-[#E2E8F0] rounded-xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">Upload Workout Form Video</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Attach an MP4, WebM, or MOV demonstration clip (up to 50 MB) with cues clients can review
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={uploading}
            aria-label="Close uploader"
            className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Dropzone + Live Video Preview */}
          <div className="lg:col-span-6 space-y-4">
            {previewUrl ? (
              <div className="rounded-lg border border-[#E2E8F0] overflow-hidden bg-black">
                <video
                  ref={previewVideoRef}
                  src={previewUrl}
                  controls
                  playsInline
                  onLoadedMetadata={(e) => {
                    setDurationSec(Math.round(e.currentTarget.duration || 0));
                  }}
                  className="w-full aspect-video object-contain"
                />
                <div className="bg-white px-3.5 py-2.5 flex items-center justify-between gap-3 border-t border-[#E2E8F0] text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Film className="h-4 w-4 text-[#16A34A] shrink-0" />
                    <span className="truncate font-medium text-[#0F172A]">{file?.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (previewUrl) URL.revokeObjectURL(previewUrl);
                      setFile(null);
                      setPreviewUrl(null);
                      setDurationSec(0);
                    }}
                    className="text-[#DC2626] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  acceptFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-lg border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
                  dragging
                    ? 'border-[#16A34A] bg-emerald-50'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8]'
                }`}
              >
                <UploadCloud className="h-9 w-9 mx-auto text-[#475569]" />
                <p className="mt-3 text-sm font-medium text-[#0F172A]">
                  Drop your coaching video here, or click to browse
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  MP4, WebM, MOV, or M4V · Maximum 50 MB · Streamed securely with slow-mo replay
                </p>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,.mp4,.webm,.mov,.m4v,.mkv,.ogv,.3gp"
              className="hidden"
              onChange={(e) => acceptFile(e.target.files?.[0])}
            />

            {/* Timestamp Marker Builder */}
            <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-[#0F172A]">Timestamp form checkpoints</h3>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={captureCurrentTimestamp}
                    className="inline-flex items-center gap-1 text-xs text-[#16A34A] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <Clock className="h-3 w-3" />
                    Use current time
                  </button>
                )}
              </div>

              <div className="grid grid-cols-12 gap-2">
                <input
                  type="number"
                  min={0}
                  value={markerTime}
                  onChange={(e) => setMarkerTime(Number(e.target.value) || 0)}
                  placeholder="Sec"
                  aria-label="Marker second"
                  className="col-span-3 rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
                <input
                  type="text"
                  value={markerLabel}
                  onChange={(e) => setMarkerLabel(e.target.value)}
                  placeholder="Label (e.g. Bottom Position)"
                  className="col-span-6 rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs focus:outline-none focus:border-[#16A34A]"
                />
                <button
                  type="button"
                  onClick={addMarker}
                  className="col-span-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-2 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
                >
                  Add
                </button>
              </div>
              <input
                type="text"
                value={markerNote}
                onChange={(e) => setMarkerNote(e.target.value)}
                placeholder="Optional note at this timestamp (e.g. Keep knees stacked over toes)"
                className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs focus:outline-none focus:border-[#16A34A]"
              />

              {markers.length > 0 && (
                <div className="space-y-1.5">
                  {markers.map((m, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs"
                    >
                      <span className="truncate">
                        <span className="font-mono tabular-nums text-[#16A34A] mr-2">
                          {m.timeSec}s
                        </span>
                        <span className="font-medium text-[#0F172A]">{m.label}</span>
                        {m.note ? <span className="text-[#64748B]"> · {m.note}</span> : null}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMarkers((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                        aria-label="Remove marker"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Metadata & Coaching Cues */}
          <div className="lg:col-span-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Exercise title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bulgarian Split Squat — Knee Alignment"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Muscle group</label>
                <select
                  value={muscleGroup}
                  onChange={(e) => setMuscleGroup(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs bg-white focus:outline-none focus:border-[#16A34A]"
                >
                  {MUSCLE_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Equipment</label>
                <select
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs bg-white focus:outline-none focus:border-[#16A34A]"
                >
                  {EQUIPMENT_LIST.map((eq) => (
                    <option key={eq} value={eq}>
                      {eq}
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
                  className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs bg-white focus:outline-none focus:border-[#16A34A]"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Coach summary
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain what the client should watch for in this demonstration."
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Form cues checklist
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cueInput}
                  onChange={(e) => setCueInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCue();
                    }
                  }}
                  placeholder="Add a cue (e.g. Drive elbows straight back)"
                  className="flex-1 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:outline-none focus:border-[#16A34A]"
                />
                <button
                  type="button"
                  onClick={addCue}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-3 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
              <ul className="mt-2.5 space-y-1.5">
                {cues.map((cue, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs text-[#334155]"
                  >
                    <span className="truncate">{cue}</span>
                    <button
                      type="button"
                      onClick={() => setCues((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#64748B] hover:text-[#DC2626] shrink-0 cursor-pointer"
                      aria-label="Remove cue"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#475569]">
                <span>Uploading video to JET FITNESS...</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full bg-[#16A34A] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={uploading}
              className="rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-5 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            >
              {uploading
                ? 'Saving...'
                : file
                  ? 'Upload & Save to Library'
                  : 'Save Form Guide'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
