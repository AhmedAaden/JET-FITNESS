import { useMemo, useState } from 'react';
import { Play, Search, Upload, Video } from 'lucide-react';
import type { VideoAssetDTO } from '../shared/types.ts';
import { formatBytes } from './VideoPlayerModal.tsx';

interface VideoLibraryViewProps {
  videos: VideoAssetDTO[];
  loading: boolean;
  canEdit: boolean;
  onOpenUpload: () => void;
  onSelectVideo: (video: VideoAssetDTO) => void;
}

const MUSCLE_FILTERS = ['All', 'Legs', 'Posterior Chain', 'Back', 'Shoulders', 'Chest', 'Core', 'Full Body'];

export function VideoLibraryView({
  videos,
  loading,
  canEdit,
  onOpenUpload,
  onSelectVideo,
}: VideoLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos.filter((v) => {
      const matchMuscle = muscleFilter === 'All' || v.muscleGroup === muscleFilter;
      const matchQuery =
        !q ||
        v.title.toLowerCase().includes(q) ||
        v.equipment.toLowerCase().includes(q) ||
        v.muscleGroup.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q);
      return matchMuscle && matchQuery;
    });
  }, [videos, query, muscleFilter]);

  const uploadedCount = useMemo(
    () => videos.filter((v) => Boolean(v.streamUrl)).length,
    [videos],
  );

  return (
    <div className="space-y-6">
      {/* Header summary row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">Video Library</h1>
          <p className="mt-1 text-sm text-[#475569]">
            <span className="font-mono tabular-nums">{videos.length}</span> form guides ·{' '}
            <span className="font-mono tabular-nums">{uploadedCount}</span> uploaded video clips ready for client playback
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercise, muscle, equipment..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#16A34A]"
          />
        </div>
      </div>

      {/* Segmented muscle filter */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {MUSCLE_FILTERS.map((group) => (
          <button
            key={group}
            type="button"
            onClick={() => setMuscleFilter(group)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              muscleFilter === group
                ? 'bg-[#0F172A] text-white'
                : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {group}
          </button>
        ))}
      </div>

      {/* Loading skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="aspect-video bg-[#F1F5F9] animate-pulse" />
              <div className="p-4 space-y-2">
                <div className="h-3 w-32 bg-[#F1F5F9] rounded animate-pulse" />
                <div className="h-4 w-48 bg-[#F1F5F9] rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center">
          <Video className="h-8 w-8 mx-auto text-[#94A3B8]" />
          <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
            {videos.length === 0 ? 'No demonstration videos yet' : 'No matching exercises found'}
          </h3>
          <p className="mt-1 text-sm text-[#64748B] max-w-md mx-auto">
            {videos.length === 0
              ? 'Upload your first MP4, WebM, or MOV form clip so you can attach it directly to client workout plans.'
              : 'Try clearing your search term or switching the muscle group filter.'}
          </p>
          {canEdit && videos.length === 0 && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              Upload First Video
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((video) => (
            <article
              key={video.id}
              onClick={() => onSelectVideo(video)}
              className="group rounded-xl border border-[#E2E8F0] bg-white overflow-hidden hover:border-[#94A3B8] transition-colors cursor-pointer flex flex-col"
            >
              <div className="relative aspect-video bg-[#0F172A] overflow-hidden">
                {video.posterUrl ? (
                  <img
                    src={video.posterUrl}
                    alt={video.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/60">
                    <Video className="h-8 w-8" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="h-11 w-11 rounded-full bg-white/90 text-[#0F172A] flex items-center justify-center group-hover:bg-white transition-colors">
                    <Play className="h-4 w-4 ml-0.5 fill-current" />
                  </span>
                </div>
                <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-xs text-white font-mono tabular-nums">
                  <span>{video.streamUrl ? 'Video uploaded' : 'Attach video clip'}</span>
                  {video.durationSec > 0 && <span>{video.durationSec}s</span>}
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs text-[#64748B]">
                    {video.muscleGroup} · {video.equipment} · {video.difficulty}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-[#0F172A] leading-snug">
                    {video.title}
                  </h3>
                  {video.description && (
                    <p className="mt-1.5 text-xs text-[#475569] line-clamp-2 leading-relaxed">
                      {video.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
                  <span className="font-mono tabular-nums">
                    {video.cues.length} cues · {video.markers.length} markers
                  </span>
                  <span className="font-mono tabular-nums">{formatBytes(video.fileSizeBytes)}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
