import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Repeat,
  Upload,
  X,
  Clock,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import type { VideoAssetDTO } from '../shared/types.ts';

interface VideoPlayerModalProps {
  video: VideoAssetDTO | null;
  canEdit: boolean;
  onClose: () => void;
  onAttachFile?: (videoId: number, file: File, durationSec: number) => Promise<void>;
  onDelete?: (videoId: number) => Promise<void>;
}

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return 'Guide only';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function VideoPlayerModal({
  video,
  canEdit,
  onClose,
  onAttachFile,
  onDelete,
}: VideoPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSpeed(1);
    setPlaying(false);
    setCurrentTime(0);
    setConfirmDelete(false);
    setError(null);
  }, [video?.id]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed]);

  if (!video) return null;

  const jumpTo = (sec: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.min(sec, el.duration || sec);
    el.play().catch(() => {});
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file || !onAttachFile) return;
    const allowedMimes = [
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'video/x-m4v',
      'video/x-matroska',
      'video/ogg',
      'video/3gpp',
    ];
    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    const allowedExts = ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv', 'ogg', '3gp'];
    if (!allowedMimes.includes(file.type) && !allowedExts.includes(ext)) {
      setError('Select an MP4, WebM, MOV, M4V, or MKV video file.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('Video exceeds the 50 MB size limit.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const durationSec = await new Promise<number>((resolve) => {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => {
          URL.revokeObjectURL(probe.src);
          resolve(Math.round(probe.duration || 0));
        };
        probe.onerror = () => resolve(0);
        probe.src = URL.createObjectURL(file);
      });
      await onAttachFile(video.id, file, durationSec);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload video file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    setError(null);
    try {
      await onDelete(video.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete video.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white border border-[#E2E8F0] rounded-xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E2E8F0]">
          <div className="min-w-0">
            <p className="text-xs text-[#64748B]">
              {video.muscleGroup} · {video.equipment} · {video.difficulty} · {formatBytes(video.fileSizeBytes)}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#0F172A] truncate">
              {video.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          {/* Left: Video Canvas */}
          <div className="lg:col-span-7 bg-[#0F172A] flex flex-col">
            <div className="relative aspect-video w-full bg-[#0F172A]">
              {video.streamUrl ? (
                <video
                  ref={videoRef}
                  src={video.streamUrl}
                  poster={video.posterUrl || undefined}
                  controls
                  loop={loop}
                  playsInline
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <div className="relative w-full h-full">
                  {video.posterUrl ? (
                    <img
                      src={video.posterUrl}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-80"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center p-6 text-center text-white">
                    <p className="text-sm font-medium">No video clip uploaded for this guide yet</p>
                    <p className="mt-1.5 text-xs text-white/75 max-w-sm">
                      Upload an MP4, WebM, or MOV demonstration so clients can watch your exact form
                      in slow motion and jump between timestamp markers.
                    </p>
                    {canEdit && onAttachFile && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploading ? 'Uploading video...' : 'Upload Form Video'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Playback Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-white/10 text-xs text-white">
              <div className="flex items-center gap-2">
                {video.streamUrl && (
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex items-center gap-1.5 rounded-md bg-white/10 hover:bg-white/20 px-2.5 py-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {playing ? 'Pause' : 'Play'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLoop((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 cursor-pointer whitespace-nowrap ${
                    loop ? 'bg-[#16A34A] text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  Loop
                </button>
                {video.streamUrl && (
                  <span className="font-mono tabular-nums text-white/75 ml-1">
                    {formatSeconds(currentTime)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                <span className="text-white/60 mr-1">Speed</span>
                {[0.5, 0.75, 1, 1.25].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setSpeed(rate)}
                    className={`rounded-md px-2 py-1 font-mono tabular-nums cursor-pointer whitespace-nowrap ${
                      speed === rate
                        ? 'bg-white text-[#0F172A] font-medium'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            </div>

            {canEdit && onAttachFile && (
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,.mp4,.webm,.mov,.m4v,.mkv,.ogv,.3gp"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            )}
          </div>

          {/* Right: Technique Cues & Timestamps */}
          <div className="lg:col-span-5 p-6 space-y-6 bg-white">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B]">
                {error}
              </div>
            )}

            {video.description && (
              <div>
                <h3 className="text-xs font-medium text-[#64748B] mb-1.5">Coach overview</h3>
                <p className="text-sm text-[#334155] leading-relaxed">{video.description}</p>
              </div>
            )}

            {/* Timestamp Markers */}
            {video.markers.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-[#64748B] mb-2">Form checkpoints</h3>
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {video.markers.map((marker, idx) => (
                    <button
                      key={`${marker.timeSec}-${idx}`}
                      type="button"
                      disabled={!video.streamUrl}
                      onClick={() => jumpTo(marker.timeSec)}
                      className="w-full text-left px-3.5 py-2.5 flex items-start gap-3 hover:bg-[#F8FAFC] disabled:hover:bg-white disabled:cursor-default cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-medium text-[#16A34A] shrink-0 mt-0.5">
                        <Clock className="h-3 w-3" />
                        {formatSeconds(marker.timeSec)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A]">{marker.label}</p>
                        {marker.note && (
                          <p className="text-xs text-[#475569] mt-0.5">{marker.note}</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Technique Checklist */}
            <div>
              <h3 className="text-xs font-medium text-[#64748B] mb-2">Key form cues</h3>
              {video.cues.length === 0 ? (
                <p className="text-xs text-[#64748B]">No written cues added yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {video.cues.map((cue, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-[#334155]">
                      <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                      <span className="leading-snug">{cue}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {canEdit && (
              <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                {onAttachFile && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {video.streamUrl ? 'Replace Video' : 'Attach Video File'}
                  </button>
                )}

                {onDelete && !confirmDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}

                {onDelete && confirmDelete && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="rounded-lg bg-[#DC2626] hover:bg-red-700 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
