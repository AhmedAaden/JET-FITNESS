import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  attendanceLogs,
  classBookings,
  clientAssignments,
  clubLeads,
  gymAds,
  gymClasses,
  gyms,
  membershipPlans,
  planDays,
  planExercises,
  portalAuditLogs,
  rolePermissions,
  subscriptions,
  users,
  videoAssets,
  workoutLogs,
  workoutPlans,
  type VideoCueMarker,
} from './src/db/schema.ts';
import { seedStarterGymData } from './src/db/seed.ts';
import {
  ALL_PERMISSIONS,
  ensureRolePermissionsSeeded,
  getRoleMatrixForGym,
  invalidateRoleMatrixCache,
  invalidateUserCache,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type {
  ActivityLevel,
  AdPlacement,
  AiGeneratedPlanDTO,
  ClubLeadDTO,
  CurrencyCode,
  DefaultLanding,
  GymAdDTO,
  GymDTO,
  LeadStatus,
  PermissionKey,
  PlanDayDTO,
  PortalAuditLogDTO,
  UserRole,
  VideoAssetDTO,
} from './src/shared/types.ts';
import { calculateBodyMetrics } from './src/lib/bodyMetrics.ts';
import { formatGeminiError, getGeminiClient } from './src/lib/gemini.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] ?? 3000);
const UPLOAD_DIR = path.resolve(__dirname, 'uploads', 'videos');
const AD_UPLOAD_DIR = path.resolve(__dirname, 'uploads', 'ads');
const LOGO_UPLOAD_DIR = path.resolve(__dirname, 'uploads', 'branding');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AD_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(LOGO_UPLOAD_DIR, { recursive: true });

const ALLOWED_LOGO_MIMES = new Map<string, string>([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/svg+xml', '.svg'],
]);

const ALLOWED_LOGO_EXTS = new Map<string, string>([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
]);

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, LOGO_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const extFromName = path.extname(file.originalname).toLowerCase();
    const ext =
      ALLOWED_LOGO_MIMES.get(file.mimetype) ??
      (ALLOWED_LOGO_EXTS.has(extFromName)
        ? extFromName === '.jpeg'
          ? '.jpg'
          : extFromName
        : '.png');
    cb(null, `logo-${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const logoUpload = multer({
  storage: logoStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_LOGO_MIMES.has(file.mimetype) && !ALLOWED_LOGO_EXTS.has(ext)) {
      cb(new Error('Only PNG, JPG, WebP, or SVG logo files up to 2 MB are supported.'));
      return;
    }
    cb(null, true);
  },
});

function serializeGym(row: typeof gyms.$inferSelect): GymDTO {
  const defaultLanding: DefaultLanding = row.defaultLanding === 'login' ? 'login' : 'website';
  const currency: CurrencyCode =
    row.currency === 'USD' || row.currency === 'EUR' ? row.currency : 'GBP';
  const logoUrl = row.logoFileName
    ? `/api/public/branding/${encodeURIComponent(path.basename(row.logoFileName))}`
    : row.logoUrl || '';
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    slug: row.slug,
    logoUrl,
    defaultLanding,
    currency,
  };
}

function serializeLead(row: typeof clubLeads.$inferSelect): ClubLeadDTO {
  const status: LeadStatus =
    row.status === 'contacted' || row.status === 'converted' || row.status === 'archived'
      ? row.status
      : 'new';
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    interest: row.interest,
    message: row.message,
    status,
    createdAt: row.createdAt.toISOString(),
  };
}

const createLeadSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z.string().trim().email('Enter a valid email address').max(160),
  phone: z.string().trim().max(40).default(''),
  interest: z.string().trim().max(80).default('Free Trial'),
  message: z.string().trim().max(600).default(''),
});

const updateGymSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Club name must be at least 2 characters').max(80),
  city: z.string().trim().min(2, 'City must be at least 2 characters').max(80),
  defaultLanding: z.enum(['website', 'login']),
  currency: z.enum(['GBP', 'USD', 'EUR']),
});

const STREAM_SECRET =
  process.env['VIDEO_STREAM_SECRET'] || crypto.randomBytes(32).toString('hex');

const ALLOWED_VIDEO_MIMES = new Map<string, string>([
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
  ['video/quicktime', '.mov'],
  ['video/x-m4v', '.m4v'],
  ['video/x-matroska', '.mkv'],
  ['video/ogg', '.ogv'],
  ['video/3gpp', '.3gp'],
]);

const ALLOWED_VIDEO_EXTS = new Map<string, string>([
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mov', 'video/quicktime'],
  ['.m4v', 'video/x-m4v'],
  ['.mkv', 'video/x-matroska'],
  ['.ogv', 'video/ogg'],
  ['.ogg', 'video/ogg'],
  ['.3gp', 'video/3gpp'],
]);

const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

function signStreamToken(videoId: number, gymId: number): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 6;
  const payload = `${videoId}.${gymId}.${exp}`;
  const sig = crypto.createHmac('sha256', STREAM_SECRET).update(payload).digest('hex');
  return `${exp}.${sig}`;
}

function verifyStreamToken(videoId: number, gymId: number, token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const payload = `${videoId}.${gymId}.${exp}`;
  const expected = crypto.createHmac('sha256', STREAM_SECRET).update(payload).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function serializeVideo(
  row: typeof videoAssets.$inferSelect,
  coachName: string,
): VideoAssetDTO {
  let streamUrl: string | null = null;
  if (row.fileName) {
    const token = signStreamToken(row.id, row.gymId);
    streamUrl = `/api/videos/${row.id}/stream?token=${encodeURIComponent(token)}`;
  }
  return {
    id: row.id,
    gymId: row.gymId,
    coachId: row.coachId,
    coachName,
    title: row.title,
    description: row.description,
    muscleGroup: row.muscleGroup,
    equipment: row.equipment,
    difficulty: row.difficulty,
    fileName: row.fileName,
    originalName: row.originalName,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    durationSec: row.durationSec,
    posterUrl: row.posterUrl,
    streamUrl,
    cues: Array.isArray(row.cues) ? row.cues : [],
    markers: Array.isArray(row.markers) ? row.markers : [],
    createdAt: row.createdAt.toISOString(),
  };
}

function ensureGymId(req: AuthRequest): number {
  const gymId = req.appUser?.gymId;
  if (!gymId) {
    throw new Error('Workspace gym is not assigned to this account.');
  }
  return gymId;
}

function safeParseInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function parseJsonArray<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatZodError(err: z.ZodError): string {
  const first = err.issues[0];
  if (!first) return 'Please check the form fields and try again.';
  const field = first.path.join('.');
  return field ? `${field}: ${first.message}` : first.message;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const extFromName = path.extname(file.originalname).toLowerCase();
    const ext = ALLOWED_VIDEO_MIMES.get(file.mimetype) ?? (ALLOWED_VIDEO_EXTS.has(extFromName) ? extFromName : '.mp4');
    const unique = `${Date.now()}-${crypto.randomUUID()}`;
    cb(null, `${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_VIDEO_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_VIDEO_MIMES.has(file.mimetype);
    const extOk = ALLOWED_VIDEO_EXTS.has(ext);
    if (!mimeOk && !extOk) {
      cb(new Error('Only MP4, WebM, MOV, M4V, MKV, or OGG video files are supported.'));
      return;
    }
    cb(null, true);
  },
});

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

const ALLOWED_IMAGE_EXTS = new Map<string, string>([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
]);

const MAX_AD_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const adImageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, AD_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const extFromName = path.extname(file.originalname).toLowerCase();
    const ext =
      ALLOWED_IMAGE_MIMES.get(file.mimetype) ??
      (ALLOWED_IMAGE_EXTS.has(extFromName) ? (extFromName === '.jpeg' ? '.jpg' : extFromName) : '.jpg');
    cb(null, `ad-${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const adImageUpload = multer({
  storage: adImageStorage,
  limits: { fileSize: MAX_AD_IMAGE_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_IMAGE_MIMES.has(file.mimetype);
    const extOk = ALLOWED_IMAGE_EXTS.has(ext);
    if (!mimeOk && !extOk) {
      cb(new Error('Only JPG, PNG, WebP, or GIF banner images are supported.'));
      return;
    }
    cb(null, true);
  },
});

function sanitizeCtaUrl(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

function serializeAd(row: typeof gymAds.$inferSelect): GymAdDTO {
  const placement: AdPlacement =
    row.placement === 'hero' || row.placement === 'client_player' ? row.placement : 'website_grid';
  const status: 'active' | 'paused' = row.status === 'paused' ? 'paused' : 'active';
  const resolvedImageUrl = row.imageFileName
    ? `/api/public/ads/media/${encodeURIComponent(path.basename(row.imageFileName))}`
    : row.imageUrl;
  return {
    id: row.id,
    title: row.title,
    advertiser: row.advertiser,
    category: row.category,
    placement,
    summary: row.summary,
    imageUrl: resolvedImageUrl,
    promoCode: row.promoCode,
    ctaLabel: row.ctaLabel,
    ctaUrl: row.ctaUrl,
    validUntil: row.validUntil,
    status,
    clicksCount: row.clicksCount,
    createdAt: row.createdAt.toISOString(),
  };
}

function parseAdFields(body: Record<string, unknown>) {
  const title = String(body['title'] ?? '').trim().slice(0, 120);
  const advertiser = String(body['advertiser'] ?? 'Gym Partner').trim().slice(0, 80) || 'Gym Partner';
  const category = String(body['category'] ?? 'Promotion').trim().slice(0, 60) || 'Promotion';
  const placementRaw = String(body['placement'] ?? 'website_grid');
  const placement: AdPlacement =
    placementRaw === 'hero' || placementRaw === 'client_player' ? placementRaw : 'website_grid';
  const summary = String(body['summary'] ?? '').trim().slice(0, 500);
  const promoCode = String(body['promoCode'] ?? '').trim().toUpperCase().slice(0, 32);
  const ctaLabel = String(body['ctaLabel'] ?? 'Claim Offer').trim().slice(0, 48) || 'Claim Offer';
  const rawCtaUrl = String(body['ctaUrl'] ?? '').trim();
  const ctaUrl = sanitizeCtaUrl(rawCtaUrl);
  const validUntilRaw = String(body['validUntil'] ?? '').trim();
  const validUntil = /^\d{4}-\d{2}-\d{2}$/.test(validUntilRaw) ? validUntilRaw : '';
  const status: 'active' | 'paused' = String(body['status'] ?? 'active') === 'paused' ? 'paused' : 'active';
  const presetImageUrl = String(body['imageUrl'] ?? '').trim().slice(0, 300);
  const imageUrl =
    presetImageUrl.startsWith('/src/assets/images/') || presetImageUrl.startsWith('https://') || presetImageUrl.startsWith('http://')
      ? presetImageUrl
      : '/src/assets/images/ad_banner_recovery_gear_1798275361519.jpg';

  return {
    title,
    advertiser,
    category,
    placement,
    summary,
    promoCode,
    ctaLabel,
    ctaUrl,
    ctaUrlInvalid: Boolean(rawCtaUrl && !ctaUrl),
    validUntil,
    status,
    imageUrl,
  };
}

// Validation schemas
const videoMarkerSchema = z.object({
  timeSec: z.number().min(0).max(36000),
  label: z.string().trim().min(1).max(80),
  note: z.string().trim().max(300).default(''),
});

const planExerciseInputSchema = z.object({
  videoId: z.number().int().positive().nullable().optional(),
  exerciseName: z.string().trim().min(1, 'Exercise name is required').max(120),
  sets: z.number().int().min(1).max(30),
  reps: z.string().trim().min(1).max(40),
  tempo: z.string().trim().max(24).default('3-1-1-0'),
  restSec: z.number().int().min(0).max(900),
  targetLoad: z.string().trim().max(60).default(''),
  coachNotes: z.string().trim().max(600).default(''),
});

const planDayInputSchema = z.object({
  label: z.string().trim().min(1).max(120),
  focusArea: z.string().trim().max(120).default(''),
  exercises: z.array(planExerciseInputSchema).min(0).max(40),
});

const planPayloadSchema = z.object({
  title: z.string().trim().min(2, 'Enter at least 2 characters for the plan title').max(140),
  goal: z.string().trim().min(1).max(60),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  durationWeeks: z.number().int().min(1).max(52),
  status: z.enum(['draft', 'published']),
  description: z.string().trim().max(1000).default(''),
  days: z.array(planDayInputSchema).min(1).max(14),
});

const assignmentCreateSchema = z.object({
  planId: z.number().int().positive(),
  clientIds: z.array(z.number().int().positive()).min(1, 'Select at least one client').max(50),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD start date'),
  welcomeNote: z.string().trim().max(600).default(''),
});

const workoutLogSchema = z.object({
  exerciseId: z.number().int().positive(),
  setNumber: z.number().int().min(1).max(30),
  completedReps: z.string().trim().min(1, 'Enter completed reps').max(30),
  weightKg: z.string().trim().max(30).default(''),
  clientNote: z.string().trim().max(400).default(''),
});

const createClientSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the member full name').max(120),
  email: z.string().trim().email('Enter a valid email address').max(160),
  phone: z.string().trim().max(40).default(''),
  trainingGoal: z.string().trim().max(240).default(''),
  planId: z.number().int().positive().optional(),
  role: z.enum(['admin', 'coach', 'client']).optional(),
});

const createClassSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.string().trim().min(1).max(50),
  room: z.string().trim().min(1).max(80),
  dayLabel: z.string().trim().min(1).max(20),
  timeLabel: z.string().trim().min(1).max(20),
  durationMin: z.number().int().min(15).max(180),
  capacity: z.number().int().min(1).max(100),
});

const updateVideoMetaSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(1000).optional(),
  muscleGroup: z.string().trim().min(1).max(60).optional(),
  equipment: z.string().trim().min(1).max(60).optional(),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
  cues: z.array(z.string().trim().min(1).max(240)).max(15).optional(),
  markers: z.array(videoMarkerSchema).max(20).optional(),
});

const updateRolePermissionsSchema = z.object({
  role: z.enum(['admin', 'coach', 'client']),
  permissions: z.array(
    z.enum([
      'manage_roles',
      'manage_clients',
      'upload_videos',
      'manage_plans',
      'manage_memberships',
      'manage_classes',
      'manage_ads',
      'view_analytics',
      'book_classes',
      'log_workouts',
    ]),
  ),
});

async function loadPlanDaysWithExercises(planId: number): Promise<PlanDayDTO[]> {
  const days = await db
    .select()
    .from(planDays)
    .where(eq(planDays.planId, planId))
    .orderBy(asc(planDays.dayOrder), asc(planDays.id));

  if (days.length === 0) return [];
  const dayIds = days.map((d) => d.id);
  const exercises = await db
    .select()
    .from(planExercises)
    .where(inArray(planExercises.dayId, dayIds))
    .orderBy(asc(planExercises.sortOrder), asc(planExercises.id));

  const videoIds = Array.from(
    new Set(exercises.map((e) => e.videoId).filter((v): v is number => v !== null)),
  );

  const videoMap = new Map<number, VideoAssetDTO>();
  if (videoIds.length > 0) {
    const vidRows = await db
      .select({
        video: videoAssets,
        coachName: users.fullName,
      })
      .from(videoAssets)
      .leftJoin(users, eq(videoAssets.coachId, users.id))
      .where(inArray(videoAssets.id, videoIds));

    for (const r of vidRows) {
      videoMap.set(r.video.id, serializeVideo(r.video, r.coachName ?? 'Coach'));
    }
  }

  return days.map((day) => ({
    id: day.id,
    planId: day.planId,
    dayOrder: day.dayOrder,
    label: day.label,
    focusArea: day.focusArea,
    exercises: exercises
      .filter((ex) => ex.dayId === day.id)
      .map((ex) => ({
        id: ex.id,
        dayId: ex.dayId,
        videoId: ex.videoId,
        exerciseName: ex.exerciseName,
        sets: ex.sets,
        reps: ex.reps,
        tempo: ex.tempo,
        restSec: ex.restSec,
        targetLoad: ex.targetLoad,
        coachNotes: ex.coachNotes,
        sortOrder: ex.sortOrder,
        video: ex.videoId ? videoMap.get(ex.videoId) ?? null : null,
      })),
  }));
}

// Helper query functions reused by both /api/bootstrap and individual endpoints
async function loadWorkspaceSnapshot(gymId: number, currentUserId: number) {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  // Run sequentially in two small batches so we never exhaust pg.Pool(max: 10)
  const [gymRows, allUsers, videoRows, planRows] = await Promise.all([
    db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1),
    db.select().from(users).where(eq(users.gymId, gymId)).orderBy(asc(users.id)),
    db
      .select({ video: videoAssets, coachName: users.fullName })
      .from(videoAssets)
      .leftJoin(users, eq(videoAssets.coachId, users.id))
      .where(eq(videoAssets.gymId, gymId))
      .orderBy(desc(videoAssets.createdAt)),
    db
      .select({ plan: workoutPlans, coachName: users.fullName })
      .from(workoutPlans)
      .leftJoin(users, eq(workoutPlans.coachId, users.id))
      .where(eq(workoutPlans.gymId, gymId))
      .orderBy(desc(workoutPlans.updatedAt)),
  ]);

  const [tierRows, subRows, classRows, attendanceRows] = await Promise.all([
    db
      .select()
      .from(membershipPlans)
      .where(eq(membershipPlans.gymId, gymId))
      .orderBy(asc(membershipPlans.priceCents)),
    db
      .select({
        sub: subscriptions,
        memberName: users.fullName,
        memberEmail: users.email,
        planName: membershipPlans.name,
        priceCents: membershipPlans.priceCents,
      })
      .from(subscriptions)
      .innerJoin(users, eq(subscriptions.memberId, users.id))
      .innerJoin(membershipPlans, eq(subscriptions.planId, membershipPlans.id))
      .where(eq(subscriptions.gymId, gymId))
      .orderBy(asc(subscriptions.endDate)),
    db
      .select({ cls: gymClasses, coachName: users.fullName })
      .from(gymClasses)
      .leftJoin(users, eq(gymClasses.coachId, users.id))
      .where(eq(gymClasses.gymId, gymId))
      .orderBy(asc(gymClasses.id)),
    db
      .select({ log: attendanceLogs, memberName: users.fullName })
      .from(attendanceLogs)
      .innerJoin(users, eq(attendanceLogs.memberId, users.id))
      .where(eq(attendanceLogs.gymId, gymId))
      .orderBy(desc(attendanceLogs.checkedInAt))
      .limit(20),
  ]);

  const [assignRows, adRows, leadRows] = await Promise.all([
    db
      .select({
        assignment: clientAssignments,
        planTitle: workoutPlans.title,
        planGoal: workoutPlans.goal,
        planDifficulty: workoutPlans.difficulty,
        durationWeeks: workoutPlans.durationWeeks,
        clientName: users.fullName,
        clientAvatar: users.avatarUrl,
      })
      .from(clientAssignments)
      .innerJoin(workoutPlans, eq(clientAssignments.planId, workoutPlans.id))
      .innerJoin(users, eq(clientAssignments.clientId, users.id))
      .where(eq(clientAssignments.gymId, gymId))
      .orderBy(desc(clientAssignments.createdAt)),
    db
      .select()
      .from(gymAds)
      .where(eq(gymAds.gymId, gymId))
      .orderBy(desc(gymAds.createdAt)),
    db
      .select()
      .from(clubLeads)
      .where(eq(clubLeads.gymId, gymId))
      .orderBy(desc(clubLeads.createdAt)),
  ]);

  const userById = new Map<number, (typeof allUsers)[number]>();
  for (const u of allUsers) userById.set(u.id, u);

  // Plan stats
  const planIds = planRows.map((r) => r.plan.id);
  const dayCounts = new Map<number, number>();
  const exerciseCounts = new Map<number, number>();
  const assignCounts = new Map<number, number>();

  if (planIds.length > 0) {
    const days = await db
      .select({ id: planDays.id, planId: planDays.planId })
      .from(planDays)
      .where(inArray(planDays.planId, planIds));
    const dayToPlan = new Map<number, number>();
    for (const d of days) {
      dayCounts.set(d.planId, (dayCounts.get(d.planId) ?? 0) + 1);
      dayToPlan.set(d.id, d.planId);
    }
    if (days.length > 0) {
      const exs = await db
        .select({ dayId: planExercises.dayId })
        .from(planExercises)
        .where(inArray(planExercises.dayId, days.map((d) => d.id)));
      for (const ex of exs) {
        const pId = dayToPlan.get(ex.dayId);
        if (pId) exerciseCounts.set(pId, (exerciseCounts.get(pId) ?? 0) + 1);
      }
    }
    for (const a of assignRows) {
      assignCounts.set(a.assignment.planId, (assignCounts.get(a.assignment.planId) ?? 0) + 1);
    }
  }

  // Assignment log counts
  const assignmentIds = assignRows.map((r) => r.assignment.id);
  const logCounts = new Map<number, number>();
  let recentLogsCount = 0;
  if (assignmentIds.length > 0) {
    const logs = await db
      .select({
        assignmentId: workoutLogs.assignmentId,
        completedAt: workoutLogs.completedAt,
      })
      .from(workoutLogs)
      .where(inArray(workoutLogs.assignmentId, assignmentIds));
    for (const l of logs) {
      logCounts.set(l.assignmentId, (logCounts.get(l.assignmentId) ?? 0) + 1);
      if (l.completedAt >= sevenDaysAgo) recentLogsCount++;
    }
  }

  // Class bookings
  const classIds = classRows.map((r) => r.cls.id);
  const bookingCounts = new Map<number, number>();
  const myBookings = new Set<number>();
  if (classIds.length > 0) {
    const bookings = await db
      .select()
      .from(classBookings)
      .where(inArray(classBookings.classId, classIds));
    for (const b of bookings) {
      bookingCounts.set(b.classId, (bookingCounts.get(b.classId) ?? 0) + 1);
      if (b.memberId === currentUserId) myBookings.add(b.classId);
    }
  }

  // Subscription lookup per member
  const subByMember = new Map<number, (typeof subRows)[number]>();
  const activeSubCountByPlan = new Map<number, number>();
  for (const s of subRows) {
    if (!subByMember.has(s.sub.memberId)) subByMember.set(s.sub.memberId, s);
    if (s.sub.status === 'active') {
      activeSubCountByPlan.set(s.sub.planId, (activeSubCountByPlan.get(s.sub.planId) ?? 0) + 1);
    }
  }

  const activePlanByClient = new Map<number, string>();
  for (const a of assignRows) {
    if (a.assignment.status === 'active' && !activePlanByClient.has(a.assignment.clientId)) {
      activePlanByClient.set(a.assignment.clientId, a.planTitle);
    }
  }

  const clientsList = allUsers
    .filter((u) => u.role === 'client')
    .map((c) => {
      const sub = subByMember.get(c.id);
      return {
        id: c.id,
        uid: c.uid,
        email: c.email,
        fullName: c.fullName,
        role: c.role as UserRole,
        isOwner: c.isOwner,
        gymId: c.gymId,
        phone: c.phone,
        avatarUrl: c.avatarUrl,
        trainingGoal: c.trainingGoal,
        subscriptionStatus: sub?.sub.status ?? 'none',
        subscriptionPlan: sub?.planName ?? 'Unassigned',
        subscriptionEndDate: sub?.sub.endDate ?? '',
        activePlanTitle: activePlanByClient.get(c.id) ?? null,
        createdAt: c.createdAt.toISOString(),
      };
    });

  const teamMembers = allUsers.map((u) => ({
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    role: u.role as UserRole,
    isOwner: u.isOwner,
    gymId: u.gymId,
    phone: u.phone,
    avatarUrl: u.avatarUrl,
    trainingGoal: u.trainingGoal,
    activePlanTitle: activePlanByClient.get(u.id) ?? null,
    createdAt: u.createdAt.toISOString(),
  }));

  const roleMatrix = await getRoleMatrixForGym(gymId);

  return {
    gym: gymRows[0] ? serializeGym(gymRows[0]) : null,
    needsSeed: planRows.length === 0,
    roleMatrix,
    permissionCatalog: ALL_PERMISSIONS,
    metrics: {
      activeClients: clientsList.length,
      totalVideos: videoRows.length,
      publishedPlans: planRows.filter((p) => p.plan.status === 'published').length,
      activeAssignments: assignRows.filter((a) => a.assignment.status === 'active').length,
      completedSetsThisWeek: recentLogsCount,
      expiringSubscriptions: subRows.filter((s) => s.sub.status === 'expiring').length,
      recentCheckIns: attendanceRows.length,
      upcomingClasses: classRows.length,
    },
    videos: videoRows.map((r) => serializeVideo(r.video, r.coachName ?? 'Coach')),
    plans: planRows.map((r) => ({
      id: r.plan.id,
      gymId: r.plan.gymId,
      coachId: r.plan.coachId,
      coachName: r.coachName ?? 'Coach',
      title: r.plan.title,
      goal: r.plan.goal,
      difficulty: r.plan.difficulty,
      durationWeeks: r.plan.durationWeeks,
      status: r.plan.status as 'draft' | 'published',
      description: r.plan.description,
      createdAt: r.plan.createdAt.toISOString(),
      updatedAt: r.plan.updatedAt.toISOString(),
      assignmentCount: assignCounts.get(r.plan.id) ?? 0,
      dayCount: dayCounts.get(r.plan.id) ?? 0,
      exerciseCount: exerciseCounts.get(r.plan.id) ?? 0,
    })),
    assignments: assignRows.map((r) => ({
      id: r.assignment.id,
      planId: r.assignment.planId,
      planTitle: r.planTitle,
      planGoal: r.planGoal,
      planDifficulty: r.planDifficulty,
      durationWeeks: r.durationWeeks,
      clientId: r.assignment.clientId,
      clientName: r.clientName,
      clientAvatar: r.clientAvatar,
      coachId: r.assignment.coachId,
      coachName: userById.get(r.assignment.coachId)?.fullName ?? 'Coach',
      startDate: r.assignment.startDate,
      status: r.assignment.status as 'active' | 'paused' | 'completed',
      welcomeNote: r.assignment.welcomeNote,
      createdAt: r.assignment.createdAt.toISOString(),
      totalExercises: exerciseCounts.get(r.assignment.planId) ?? 0,
      completedSets: logCounts.get(r.assignment.id) ?? 0,
    })),
    clients: clientsList,
    teamMembers,
    membershipPlans: tierRows.map((t) => ({
      ...t,
      subscriberCount: activeSubCountByPlan.get(t.id) ?? 0,
    })),
    subscriptions: subRows.map((r) => ({
      id: r.sub.id,
      memberId: r.sub.memberId,
      memberName: r.memberName,
      memberEmail: r.memberEmail,
      planId: r.sub.planId,
      planName: r.planName,
      priceCents: r.priceCents,
      startDate: r.sub.startDate,
      endDate: r.sub.endDate,
      status: r.sub.status as 'active' | 'expiring' | 'expired' | 'paused',
      autoRenew: r.sub.autoRenew,
    })),
    classes: classRows.map((r) => ({
      id: r.cls.id,
      title: r.cls.title,
      category: r.cls.category,
      room: r.cls.room,
      dayLabel: r.cls.dayLabel,
      timeLabel: r.cls.timeLabel,
      durationMin: r.cls.durationMin,
      capacity: r.cls.capacity,
      coachName: r.coachName ?? 'Coach',
      bookedCount: bookingCounts.get(r.cls.id) ?? 0,
      isBookedByMe: myBookings.has(r.cls.id),
    })),
    attendance: attendanceRows.map((r) => ({
      id: r.log.id,
      memberId: r.log.memberId,
      memberName: r.memberName,
      checkInToken: r.log.checkInToken,
      checkedInAt: r.log.checkedInAt.toISOString(),
    })),
    ads: adRows.map(serializeAd),
    leads: leadRows.map(serializeLead),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Single fast workspace bootstrap (prevents 10-way concurrent connection pool storms)
  app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.appUser!;
      const gymId = ensureGymId(req);
      const snapshot = await loadWorkspaceSnapshot(gymId, user.id);
      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          isOwner: user.isOwner,
          gymId: user.gymId,
          phone: user.phone,
          avatarUrl: user.avatarUrl,
          trainingGoal: user.trainingGoal,
        },
        permissions: req.permissions ?? [],
        ...snapshot,
      });
    } catch (error) {
      console.error('GET /api/bootstrap failed:', error);
      res.status(500).json({ error: 'Unable to load gym workspace data.' });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.appUser!;
      const gymId = ensureGymId(req);
      const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
      const planCountRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(workoutPlans)
        .where(eq(workoutPlans.gymId, gymId));

      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          isOwner: user.isOwner,
          gymId: user.gymId,
          phone: user.phone,
          avatarUrl: user.avatarUrl,
          trainingGoal: user.trainingGoal,
        },
        permissions: req.permissions ?? [],
        gym: gym ?? null,
        needsSeed: (planCountRows[0]?.count ?? 0) === 0,
      });
    } catch (error) {
      console.error('GET /api/auth/me failed:', error);
      res.status(500).json({ error: 'Unable to load account details.' });
    }
  });

  const ROLE_DISPLAY_NAMES: Record<UserRole, string> = {
    client: 'Client',
    coach: 'Coach',
    admin: 'Admin',
  };

  // Authoritative server-side portal verification gate (blocks cross-portal login with HTTP 403)
  app.post('/api/auth/verify-portal', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = z
        .object({
          targetPortal: z.enum(['client', 'coach', 'admin']),
        })
        .safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const user = req.appUser!;
      const gymId = ensureGymId(req);
      const targetPortal = parsed.data.targetPortal;
      const registeredPortal: UserRole = user.isOwner
        ? 'admin'
        : user.role === 'admin' || user.role === 'coach'
          ? user.role
          : 'client';

      if (registeredPortal !== targetPortal) {
        await db.insert(portalAuditLogs).values({
          gymId,
          userId: user.id,
          email: user.email,
          attemptedPortal: targetPortal,
          registeredPortal,
          eventType: 'PORTAL_ACCESS_DENIED',
        });

        const registeredLabel = ROLE_DISPLAY_NAMES[registeredPortal];
        const attemptedLabel = ROLE_DISPLAY_NAMES[targetPortal];
        res.status(403).json({
          code: 'REGISTERED_PORTAL_MISMATCH',
          error: `Access restricted: This account is registered as a ${registeredLabel} and cannot sign in to the ${attemptedLabel} Portal.`,
          registeredPortal,
          attemptedPortal: targetPortal,
          email: user.email,
        });
        return;
      }

      await db.insert(portalAuditLogs).values({
        gymId,
        userId: user.id,
        email: user.email,
        attemptedPortal: targetPortal,
        registeredPortal,
        eventType: 'PORTAL_ACCESS_GRANTED',
      });

      res.json({
        ok: true,
        registeredPortal,
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          isOwner: user.isOwner,
          gymId: user.gymId,
          phone: user.phone,
          avatarUrl: user.avatarUrl,
          trainingGoal: user.trainingGoal,
        },
      });
    } catch (error) {
      console.error('POST /api/auth/verify-portal failed:', error);
      res.status(500).json({ error: 'Unable to verify portal access right now.' });
    }
  });

  app.get(
    '/api/roles/audit-logs',
    requireAuth,
    requirePermission('manage_roles'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const rows = await db
          .select()
          .from(portalAuditLogs)
          .where(eq(portalAuditLogs.gymId, gymId))
          .orderBy(desc(portalAuditLogs.createdAt))
          .limit(30);

        const logs: PortalAuditLogDTO[] = rows.map((row) => ({
          id: row.id,
          email: row.email,
          attemptedPortal: row.attemptedPortal as UserRole,
          registeredPortal: row.registeredPortal as UserRole,
          eventType:
            row.eventType === 'PORTAL_ACCESS_DENIED'
              ? 'PORTAL_ACCESS_DENIED'
              : 'PORTAL_ACCESS_GRANTED',
          createdAt: row.createdAt.toISOString(),
        }));

        res.json({ logs });
      } catch (error) {
        console.error('GET /api/roles/audit-logs failed:', error);
        res.status(500).json({ error: 'Unable to load portal access logs.' });
      }
    },
  );

  // Explicit one-click starter data initialization
  app.post(
    '/api/seed',
    requireAuth,
    requirePermission('manage_plans'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        await ensureRolePermissionsSeeded(gymId);
        const result = await seedStarterGymData(req.appUser!);
        invalidateUserCache();
        res.json(result);
      } catch (error) {
        console.error('POST /api/seed failed:', error);
        res.status(500).json({ error: 'Unable to initialize starter workspace.' });
      }
    },
  );

  /* ───────────── ROLE & PRIVILEGE MANAGEMENT (RBAC) ───────────── */

  app.get('/api/roles', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const gymId = ensureGymId(req);
      const matrix = await getRoleMatrixForGym(gymId);
      const allUsers = await db
        .select()
        .from(users)
        .where(eq(users.gymId, gymId))
        .orderBy(asc(users.id));

      res.json({
        roleMatrix: matrix,
        permissionCatalog: ALL_PERMISSIONS,
        members: allUsers.map((u) => ({
          id: u.id,
          uid: u.uid,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          isOwner: u.isOwner,
          phone: u.phone,
          avatarUrl: u.avatarUrl,
          trainingGoal: u.trainingGoal,
          createdAt: u.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('GET /api/roles failed:', error);
      res.status(500).json({ error: 'Unable to load role settings.' });
    }
  });

  app.patch(
    '/api/roles/permissions',
    requireAuth,
    requirePermission('manage_roles'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const parsed = updateRolePermissionsSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const { role } = parsed.data;
        const nextPermissions = Array.from(new Set(parsed.data.permissions)) as PermissionKey[];
        if (role === 'admin' && !nextPermissions.includes('manage_roles')) {
          nextPermissions.unshift('manage_roles');
        }

        await db
          .insert(rolePermissions)
          .values({
            gymId,
            role,
            permissions: nextPermissions,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [rolePermissions.gymId, rolePermissions.role],
            set: { permissions: nextPermissions, updatedAt: new Date() },
          });

        invalidateRoleMatrixCache(gymId);
        const updatedMatrix = await getRoleMatrixForGym(gymId);
        res.json({ roleMatrix: updatedMatrix });
      } catch (error) {
        console.error('PATCH /api/roles/permissions failed:', error);
        res.status(500).json({ error: 'Unable to save role privileges.' });
      }
    },
  );

  app.patch(
    '/api/users/:id/role',
    requireAuth,
    requirePermission('manage_roles'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const targetId = safeParseInt(req.params['id']);
        if (!targetId) {
          res.status(400).json({ error: 'Invalid user ID.' });
          return;
        }
        const parsed = z.object({ role: z.enum(['admin', 'coach', 'client']) }).safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }

        const [target] = await db
          .select()
          .from(users)
          .where(and(eq(users.id, targetId), eq(users.gymId, gymId)))
          .limit(1);

        if (!target) {
          res.status(404).json({ error: 'Member not found in this gym.' });
          return;
        }
        if (target.isOwner && parsed.data.role !== 'admin') {
          res.status(400).json({ error: 'The gym owner must remain an Admin to prevent lockout.' });
          return;
        }

        const [updated] = await db
          .update(users)
          .set({ role: parsed.data.role })
          .where(eq(users.id, targetId))
          .returning();

        invalidateUserCache(target.uid);
        res.json({ user: updated });
      } catch (error) {
        console.error('PATCH /api/users/:id/role failed:', error);
        res.status(500).json({ error: 'Unable to update member role.' });
      }
    },
  );

  app.post(
    '/api/users',
    requireAuth,
    requirePermission('manage_roles'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const parsed = createClientSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const { fullName, email, phone, trainingGoal, role = 'coach' } = parsed.data;
        const uid = `staff-${gymId}-${crypto.randomUUID()}`;
        const [created] = await db
          .insert(users)
          .values({
            uid,
            email,
            fullName,
            role,
            isOwner: false,
            gymId,
            phone,
            trainingGoal,
          })
          .returning();

        res.status(201).json({ user: created });
      } catch (error) {
        console.error('POST /api/users failed:', error);
        res.status(500).json({ error: 'Unable to create member profile.' });
      }
    },
  );

  /* ─────────────────────────── VIDEOS ─────────────────────────── */

  app.get('/api/videos', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const gymId = ensureGymId(req);
      const rows = await db
        .select({ video: videoAssets, coachName: users.fullName })
        .from(videoAssets)
        .leftJoin(users, eq(videoAssets.coachId, users.id))
        .where(eq(videoAssets.gymId, gymId))
        .orderBy(desc(videoAssets.createdAt));

      res.json({
        videos: rows.map((r) => serializeVideo(r.video, r.coachName ?? 'Coach')),
      });
    } catch (error) {
      console.error('GET /api/videos failed:', error);
      res.status(500).json({ error: 'Unable to load video library.' });
    }
  });

  app.post(
    '/api/videos/upload',
    requireAuth,
    requirePermission('upload_videos'),
    (req: Request, res: Response, next: NextFunction) => {
      upload.single('video')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          res
            .status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
            .json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Video exceeds the 50 MB upload limit.' : err.message });
          return;
        }
        if (err instanceof Error) {
          res.status(400).json({ error: err.message });
          return;
        }
        next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      const file = req.file;
      try {
        const gymId = ensureGymId(req);
        const coach = req.appUser!;

        const title = String(req.body?.title ?? '').trim();
        if (title.length < 2 || title.length > 140) {
          if (file) fs.unlink(file.path, () => {});
          res.status(400).json({ error: 'Title must be between 2 and 140 characters.' });
          return;
        }

        const description = String(req.body?.description ?? '').trim().slice(0, 1000);
        const muscleGroup = String(req.body?.muscleGroup ?? 'Full Body').trim().slice(0, 60);
        const equipment = String(req.body?.equipment ?? 'Bodyweight').trim().slice(0, 60);
        const difficultyRaw = String(req.body?.difficulty ?? 'Intermediate');
        const difficulty =
          difficultyRaw === 'Beginner' || difficultyRaw === 'Advanced'
            ? difficultyRaw
            : 'Intermediate';
        const durationSec = Math.max(
          0,
          Math.min(36000, Math.round(Number(req.body?.durationSec ?? 0) || 0)),
        );

        const cuesRaw = parseJsonArray<unknown[]>(req.body?.cues, []);
        const cues = cuesRaw
          .map((c) => String(c ?? '').trim())
          .filter((c) => c.length > 0 && c.length <= 240)
          .slice(0, 15);

        const markersRaw = parseJsonArray<unknown[]>(req.body?.markers, []);
        const markers: VideoCueMarker[] = [];
        for (const item of markersRaw.slice(0, 20)) {
          const check = videoMarkerSchema.safeParse(item);
          if (check.success) markers.push(check.data);
        }

        const ext = file ? path.extname(file.originalname).toLowerCase() : '';
        const resolvedMime =
          file && ALLOWED_VIDEO_MIMES.has(file.mimetype)
            ? file.mimetype
            : ALLOWED_VIDEO_EXTS.get(ext) ?? 'video/mp4';

        const posterPool = new Map<string, string>([
          ['Legs', '/src/assets/images/thumb_barbell_squat_1798273398940.jpg'],
          ['Posterior Chain', '/src/assets/images/thumb_romanian_deadlift_1798273401677.jpg'],
          ['Shoulders', '/src/assets/images/thumb_overhead_press_1798273400697.jpg'],
          ['Back', '/src/assets/images/thumb_cable_row_1798273400597.jpg'],
        ]);
        const posterUrl =
          posterPool.get(muscleGroup) ?? '/src/assets/images/thumb_barbell_squat_1798273398940.jpg';

        const [created] = await db
          .insert(videoAssets)
          .values({
            gymId,
            coachId: coach.id,
            title,
            description,
            muscleGroup,
            equipment,
            difficulty,
            fileName: file ? file.filename : null,
            originalName: file ? file.originalname.slice(0, 180) : null,
            mimeType: file ? resolvedMime : null,
            fileSizeBytes: file ? file.size : 0,
            durationSec,
            posterUrl,
            cues,
            markers,
          })
          .returning();

        res.status(201).json({ video: serializeVideo(created, coach.fullName) });
      } catch (error) {
        if (file) fs.unlink(file.path, () => {});
        console.error('POST /api/videos/upload failed:', error);
        res.status(500).json({ error: 'Unable to save video demonstration.' });
      }
    },
  );

  app.patch(
    '/api/videos/:id',
    requireAuth,
    requirePermission('upload_videos'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const videoId = safeParseInt(req.params['id']);
        if (!videoId) {
          res.status(400).json({ error: 'Invalid video ID.' });
          return;
        }
        const parsed = updateVideoMetaSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }

        const [updated] = await db
          .update(videoAssets)
          .set(parsed.data)
          .where(and(eq(videoAssets.id, videoId), eq(videoAssets.gymId, gymId)))
          .returning();

        if (!updated) {
          res.status(404).json({ error: 'Video not found.' });
          return;
        }

        res.json({ video: serializeVideo(updated, req.appUser!.fullName) });
      } catch (error) {
        console.error('PATCH /api/videos/:id failed:', error);
        res.status(500).json({ error: 'Unable to update video metadata.' });
      }
    },
  );

  app.post(
    '/api/videos/:id/attach-file',
    requireAuth,
    requirePermission('upload_videos'),
    (req: Request, res: Response, next: NextFunction) => {
      upload.single('video')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          res
            .status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
            .json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Video exceeds the 50 MB upload limit.' : err.message });
          return;
        }
        if (err instanceof Error) {
          res.status(400).json({ error: err.message });
          return;
        }
        next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a video file to upload.' });
        return;
      }
      try {
        const gymId = ensureGymId(req);
        const videoId = safeParseInt(req.params['id']);
        if (!videoId) {
          fs.unlink(file.path, () => {});
          res.status(400).json({ error: 'Invalid video ID.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(videoAssets)
          .where(and(eq(videoAssets.id, videoId), eq(videoAssets.gymId, gymId)))
          .limit(1);

        if (!existing) {
          fs.unlink(file.path, () => {});
          res.status(404).json({ error: 'Video guide not found.' });
          return;
        }

        const ext = path.extname(file.originalname).toLowerCase();
        const resolvedMime = ALLOWED_VIDEO_MIMES.has(file.mimetype)
          ? file.mimetype
          : ALLOWED_VIDEO_EXTS.get(ext) ?? 'video/mp4';

        const durationSec = Math.max(
          0,
          Math.min(36000, Math.round(Number(req.body?.durationSec ?? existing.durationSec) || 0)),
        );

        const [updated] = await db
          .update(videoAssets)
          .set({
            fileName: file.filename,
            originalName: file.originalname.slice(0, 180),
            mimeType: resolvedMime,
            fileSizeBytes: file.size,
            durationSec,
          })
          .where(eq(videoAssets.id, videoId))
          .returning();

        if (existing.fileName) {
          const oldPath = path.join(UPLOAD_DIR, path.basename(existing.fileName));
          if (oldPath.startsWith(UPLOAD_DIR) && fs.existsSync(oldPath)) {
            fs.unlink(oldPath, () => {});
          }
        }

        res.json({ video: serializeVideo(updated, req.appUser!.fullName) });
      } catch (error) {
        fs.unlink(file.path, () => {});
        console.error('POST /api/videos/:id/attach-file failed:', error);
        res.status(500).json({ error: 'Unable to attach video file.' });
      }
    },
  );

  app.get('/api/videos/:id/stream', async (req: Request, res: Response) => {
    try {
      const videoId = safeParseInt(req.params['id']);
      const token = String(req.query['token'] ?? '');
      if (!videoId || !token) {
        res.status(401).json({ error: 'Invalid video stream request.' });
        return;
      }

      const [video] = await db
        .select()
        .from(videoAssets)
        .where(eq(videoAssets.id, videoId))
        .limit(1);

      if (!video || !video.fileName) {
        res.status(404).json({ error: 'Video file not available.' });
        return;
      }

      if (!verifyStreamToken(video.id, video.gymId, token)) {
        res.status(403).json({ error: 'Stream link expired. Refresh the page.' });
        return;
      }

      const safeFile = path.basename(video.fileName);
      const filePath = path.join(UPLOAD_DIR, safeFile);
      if (!filePath.startsWith(UPLOAD_DIR) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Video file missing on server.' });
        return;
      }

      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const contentType = video.mimeType ?? 'video/mp4';
      const range = req.headers.range;

      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        if (isNaN(start) || isNaN(end) || start >= fileSize || end >= fileSize || start > end) {
          res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
          return;
        }
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=3600',
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Length': fileSize,
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=3600',
        });
        fs.createReadStream(filePath).pipe(res);
      }
    } catch (error) {
      console.error('GET /api/videos/:id/stream failed:', error);
      res.status(500).json({ error: 'Unable to stream video.' });
    }
  });

  app.delete(
    '/api/videos/:id',
    requireAuth,
    requirePermission('upload_videos'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const videoId = safeParseInt(req.params['id']);
        if (!videoId) {
          res.status(400).json({ error: 'Invalid video ID.' });
          return;
        }

        const [deleted] = await db
          .delete(videoAssets)
          .where(and(eq(videoAssets.id, videoId), eq(videoAssets.gymId, gymId)))
          .returning();

        if (!deleted) {
          res.status(404).json({ error: 'Video not found.' });
          return;
        }

        if (deleted.fileName) {
          const filePath = path.join(UPLOAD_DIR, path.basename(deleted.fileName));
          if (filePath.startsWith(UPLOAD_DIR) && fs.existsSync(filePath)) {
            fs.unlink(filePath, () => {});
          }
        }

        res.json({ deletedId: deleted.id });
      } catch (error) {
        console.error('DELETE /api/videos/:id failed:', error);
        res.status(500).json({ error: 'Unable to delete video.' });
      }
    },
  );

  /* ─────────────────────── WORKOUT PLANS ─────────────────────── */

  app.get('/api/plans/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const gymId = ensureGymId(req);
      const planId = safeParseInt(req.params['id']);
      if (!planId) {
        res.status(400).json({ error: 'Invalid plan ID.' });
        return;
      }

      const [row] = await db
        .select({ plan: workoutPlans, coachName: users.fullName })
        .from(workoutPlans)
        .leftJoin(users, eq(workoutPlans.coachId, users.id))
        .where(and(eq(workoutPlans.id, planId), eq(workoutPlans.gymId, gymId)))
        .limit(1);

      if (!row) {
        res.status(404).json({ error: 'Workout plan not found.' });
        return;
      }

      const days = await loadPlanDaysWithExercises(planId);
      const assignCount = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(clientAssignments)
        .where(eq(clientAssignments.planId, planId));

      res.json({
        plan: {
          ...row.plan,
          coachName: row.coachName ?? 'Coach',
          createdAt: row.plan.createdAt.toISOString(),
          updatedAt: row.plan.updatedAt.toISOString(),
          assignmentCount: assignCount[0]?.count ?? 0,
          dayCount: days.length,
          exerciseCount: days.reduce((sum, d) => sum + d.exercises.length, 0),
          days,
        },
      });
    } catch (error) {
      console.error('GET /api/plans/:id failed:', error);
      res.status(500).json({ error: 'Unable to load workout plan.' });
    }
  });

  app.post(
    '/api/plans',
    requireAuth,
    requirePermission('manage_plans'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const parsed = planPayloadSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const data = parsed.data;

        const createdPlanId = await db.transaction(async (tx) => {
          const [plan] = await tx
            .insert(workoutPlans)
            .values({
              gymId,
              coachId: req.appUser!.id,
              title: data.title,
              goal: data.goal,
              difficulty: data.difficulty,
              durationWeeks: data.durationWeeks,
              status: data.status,
              description: data.description,
            })
            .returning();

          for (let dIdx = 0; dIdx < data.days.length; dIdx++) {
            const dInput = data.days[dIdx];
            const [day] = await tx
              .insert(planDays)
              .values({
                planId: plan.id,
                dayOrder: dIdx + 1,
                label: dInput.label,
                focusArea: dInput.focusArea,
              })
              .returning();

            for (let eIdx = 0; eIdx < dInput.exercises.length; eIdx++) {
              const ex = dInput.exercises[eIdx];
              await tx.insert(planExercises).values({
                dayId: day.id,
                videoId: ex.videoId ?? null,
                exerciseName: ex.exerciseName,
                sets: ex.sets,
                reps: ex.reps,
                tempo: ex.tempo,
                restSec: ex.restSec,
                targetLoad: ex.targetLoad,
                coachNotes: ex.coachNotes,
                sortOrder: eIdx + 1,
              });
            }
          }
          return plan.id;
        });

        const days = await loadPlanDaysWithExercises(createdPlanId);
        const [planRow] = await db
          .select()
          .from(workoutPlans)
          .where(eq(workoutPlans.id, createdPlanId))
          .limit(1);

        res.status(201).json({
          plan: {
            ...planRow,
            coachName: req.appUser!.fullName,
            createdAt: planRow.createdAt.toISOString(),
            updatedAt: planRow.updatedAt.toISOString(),
            assignmentCount: 0,
            dayCount: days.length,
            exerciseCount: days.reduce((s, d) => s + d.exercises.length, 0),
            days,
          },
        });
      } catch (error) {
        console.error('POST /api/plans failed:', error);
        res.status(500).json({ error: 'Unable to create workout plan.' });
      }
    },
  );

  app.put(
    '/api/plans/:id',
    requireAuth,
    requirePermission('manage_plans'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const planId = safeParseInt(req.params['id']);
        if (!planId) {
          res.status(400).json({ error: 'Invalid plan ID.' });
          return;
        }
        const parsed = planPayloadSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const data = parsed.data;

        const updated = await db.transaction(async (tx) => {
          const [existing] = await tx
            .update(workoutPlans)
            .set({
              title: data.title,
              goal: data.goal,
              difficulty: data.difficulty,
              durationWeeks: data.durationWeeks,
              status: data.status,
              description: data.description,
              updatedAt: new Date(),
            })
            .where(and(eq(workoutPlans.id, planId), eq(workoutPlans.gymId, gymId)))
            .returning();

          if (!existing) return null;

          await tx.delete(planDays).where(eq(planDays.planId, planId));

          for (let dIdx = 0; dIdx < data.days.length; dIdx++) {
            const dInput = data.days[dIdx];
            const [day] = await tx
              .insert(planDays)
              .values({
                planId,
                dayOrder: dIdx + 1,
                label: dInput.label,
                focusArea: dInput.focusArea,
              })
              .returning();

            for (let eIdx = 0; eIdx < dInput.exercises.length; eIdx++) {
              const ex = dInput.exercises[eIdx];
              await tx.insert(planExercises).values({
                dayId: day.id,
                videoId: ex.videoId ?? null,
                exerciseName: ex.exerciseName,
                sets: ex.sets,
                reps: ex.reps,
                tempo: ex.tempo,
                restSec: ex.restSec,
                targetLoad: ex.targetLoad,
                coachNotes: ex.coachNotes,
                sortOrder: eIdx + 1,
              });
            }
          }
          return existing;
        });

        if (!updated) {
          res.status(404).json({ error: 'Workout plan not found.' });
          return;
        }

        const days = await loadPlanDaysWithExercises(planId);
        res.json({
          plan: {
            ...updated,
            coachName: req.appUser!.fullName,
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
            assignmentCount: 0,
            dayCount: days.length,
            exerciseCount: days.reduce((s, d) => s + d.exercises.length, 0),
            days,
          },
        });
      } catch (error) {
        console.error('PUT /api/plans/:id failed:', error);
        res.status(500).json({ error: 'Unable to update workout plan.' });
      }
    },
  );

  app.delete(
    '/api/plans/:id',
    requireAuth,
    requirePermission('manage_plans'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const planId = safeParseInt(req.params['id']);
        if (!planId) {
          res.status(400).json({ error: 'Invalid plan ID.' });
          return;
        }
        const [deleted] = await db
          .delete(workoutPlans)
          .where(and(eq(workoutPlans.id, planId), eq(workoutPlans.gymId, gymId)))
          .returning();

        if (!deleted) {
          res.status(404).json({ error: 'Workout plan not found.' });
          return;
        }
        res.json({ deletedId: deleted.id });
      } catch (error) {
        console.error('DELETE /api/plans/:id failed:', error);
        res.status(500).json({ error: 'Unable to delete workout plan.' });
      }
    },
  );

  /* ────────────────── ASSIGNMENTS & WORKOUT LOGS ────────────────── */

  app.get('/api/assignments/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const gymId = ensureGymId(req);
      const assignmentId = safeParseInt(req.params['id']);
      if (!assignmentId) {
        res.status(400).json({ error: 'Invalid assignment ID.' });
        return;
      }

      const [row] = await db
        .select({
          assignment: clientAssignments,
          planTitle: workoutPlans.title,
          planGoal: workoutPlans.goal,
          planDifficulty: workoutPlans.difficulty,
          durationWeeks: workoutPlans.durationWeeks,
          clientName: users.fullName,
          clientAvatar: users.avatarUrl,
        })
        .from(clientAssignments)
        .innerJoin(workoutPlans, eq(clientAssignments.planId, workoutPlans.id))
        .innerJoin(users, eq(clientAssignments.clientId, users.id))
        .where(and(eq(clientAssignments.id, assignmentId), eq(clientAssignments.gymId, gymId)))
        .limit(1);

      if (!row) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }

      const [coach] = await db
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, row.assignment.coachId))
        .limit(1);

      const days = await loadPlanDaysWithExercises(row.assignment.planId);
      const logs = await db
        .select()
        .from(workoutLogs)
        .where(eq(workoutLogs.assignmentId, assignmentId))
        .orderBy(desc(workoutLogs.completedAt));

      res.json({
        assignment: {
          id: row.assignment.id,
          planId: row.assignment.planId,
          planTitle: row.planTitle,
          planGoal: row.planGoal,
          planDifficulty: row.planDifficulty,
          durationWeeks: row.durationWeeks,
          clientId: row.assignment.clientId,
          clientName: row.clientName,
          clientAvatar: row.clientAvatar,
          coachId: row.assignment.coachId,
          coachName: coach?.fullName ?? 'Coach',
          startDate: row.assignment.startDate,
          status: row.assignment.status,
          welcomeNote: row.assignment.welcomeNote,
          createdAt: row.assignment.createdAt.toISOString(),
          totalExercises: days.reduce((s, d) => s + d.exercises.length, 0),
          completedSets: logs.length,
          days,
          logs: logs.map((l) => ({
            ...l,
            completedAt: l.completedAt.toISOString(),
          })),
        },
      });
    } catch (error) {
      console.error('GET /api/assignments/:id failed:', error);
      res.status(500).json({ error: 'Unable to load assigned workout.' });
    }
  });

  app.post(
    '/api/assignments',
    requireAuth,
    requirePermission('manage_plans'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const parsed = assignmentCreateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const { planId, clientIds, startDate, welcomeNote } = parsed.data;

        const [plan] = await db
          .select()
          .from(workoutPlans)
          .where(and(eq(workoutPlans.id, planId), eq(workoutPlans.gymId, gymId)))
          .limit(1);

        if (!plan) {
          res.status(404).json({ error: 'Workout plan not found.' });
          return;
        }

        const inserted = await db
          .insert(clientAssignments)
          .values(
            clientIds.map((clientId) => ({
              gymId,
              planId,
              clientId,
              coachId: req.appUser!.id,
              startDate,
              status: 'active',
              welcomeNote,
            })),
          )
          .returning();

        res.status(201).json({ count: inserted.length, assignments: inserted });
      } catch (error) {
        console.error('POST /api/assignments failed:', error);
        res.status(500).json({ error: 'Unable to assign workout plan.' });
      }
    },
  );

  app.post(
    '/api/assignments/:id/logs',
    requireAuth,
    requirePermission('log_workouts'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const assignmentId = safeParseInt(req.params['id']);
        if (!assignmentId) {
          res.status(400).json({ error: 'Invalid assignment ID.' });
          return;
        }
        const parsed = workoutLogSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }

        const [assignment] = await db
          .select()
          .from(clientAssignments)
          .where(and(eq(clientAssignments.id, assignmentId), eq(clientAssignments.gymId, gymId)))
          .limit(1);

        if (!assignment) {
          res.status(404).json({ error: 'Assignment not found.' });
          return;
        }

        const [created] = await db
          .insert(workoutLogs)
          .values({
            assignmentId,
            exerciseId: parsed.data.exerciseId,
            clientId: assignment.clientId,
            setNumber: parsed.data.setNumber,
            completedReps: parsed.data.completedReps,
            weightKg: parsed.data.weightKg,
            clientNote: parsed.data.clientNote,
          })
          .returning();

        res.status(201).json({
          log: { ...created, completedAt: created.completedAt.toISOString() },
        });
      } catch (error) {
        console.error('POST /api/assignments/:id/logs failed:', error);
        res.status(500).json({ error: 'Unable to log completed set.' });
      }
    },
  );

  app.delete(
    '/api/logs/:id',
    requireAuth,
    requirePermission('log_workouts'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const logId = safeParseInt(req.params['id']);
        if (!logId) {
          res.status(400).json({ error: 'Invalid log ID.' });
          return;
        }

        const [logRow] = await db
          .select({ id: workoutLogs.id, gymId: clientAssignments.gymId })
          .from(workoutLogs)
          .innerJoin(clientAssignments, eq(workoutLogs.assignmentId, clientAssignments.id))
          .where(eq(workoutLogs.id, logId))
          .limit(1);

        if (!logRow || logRow.gymId !== gymId) {
          res.status(404).json({ error: 'Log entry not found.' });
          return;
        }

        await db.delete(workoutLogs).where(eq(workoutLogs.id, logId));
        res.json({ deletedId: logId });
      } catch (error) {
        console.error('DELETE /api/logs/:id failed:', error);
        res.status(500).json({ error: 'Unable to remove log entry.' });
      }
    },
  );

  /* ─────────────────────────── CLIENTS ─────────────────────────── */

  app.post(
    '/api/clients',
    requireAuth,
    requirePermission('manage_clients'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const parsed = createClientSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const { fullName, email, phone, trainingGoal, planId } = parsed.data;
        const uid = `client-${gymId}-${crypto.randomUUID()}`;

        const [created] = await db
          .insert(users)
          .values({
            uid,
            email,
            fullName,
            role: 'client',
            isOwner: false,
            gymId,
            phone,
            trainingGoal,
          })
          .returning();

        if (planId) {
          const [tier] = await db
            .select()
            .from(membershipPlans)
            .where(and(eq(membershipPlans.id, planId), eq(membershipPlans.gymId, gymId)))
            .limit(1);
          if (tier) {
            const start = new Date();
            const end = new Date();
            end.setDate(end.getDate() + tier.durationDays);
            await db.insert(subscriptions).values({
              gymId,
              memberId: created.id,
              planId: tier.id,
              startDate: start.toISOString().slice(0, 10),
              endDate: end.toISOString().slice(0, 10),
              status: 'active',
              autoRenew: true,
            });
          }
        }

        res.status(201).json({ client: created });
      } catch (error) {
        console.error('POST /api/clients failed:', error);
        res.status(500).json({ error: 'Unable to add client.' });
      }
    },
  );

  /* ──────────────────────── SUBSCRIPTIONS ──────────────────────── */

  app.patch(
    '/api/subscriptions/:id',
    requireAuth,
    requirePermission('manage_memberships'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const subId = safeParseInt(req.params['id']);
        if (!subId) {
          res.status(400).json({ error: 'Invalid subscription ID.' });
          return;
        }
        const parsed = z
          .object({ action: z.enum(['renew', 'pause', 'activate']) })
          .safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }

        const [existing] = await db
          .select()
          .from(subscriptions)
          .where(and(eq(subscriptions.id, subId), eq(subscriptions.gymId, gymId)))
          .limit(1);

        if (!existing) {
          res.status(404).json({ error: 'Subscription not found.' });
          return;
        }

        if (parsed.data.action === 'renew') {
          const base = new Date(existing.endDate);
          if (base < new Date()) base.setTime(Date.now());
          base.setDate(base.getDate() + 30);
          const [updated] = await db
            .update(subscriptions)
            .set({ status: 'active', endDate: base.toISOString().slice(0, 10) })
            .where(eq(subscriptions.id, subId))
            .returning();
          res.json({ subscription: updated });
          return;
        }

        const nextStatus = parsed.data.action === 'pause' ? 'paused' : 'active';
        const [updated] = await db
          .update(subscriptions)
          .set({ status: nextStatus })
          .where(eq(subscriptions.id, subId))
          .returning();
        res.json({ subscription: updated });
      } catch (error) {
        console.error('PATCH /api/subscriptions/:id failed:', error);
        res.status(500).json({ error: 'Unable to update subscription.' });
      }
    },
  );

  /* ─────────────────────────── CLASSES ─────────────────────────── */

  app.post(
    '/api/classes',
    requireAuth,
    requirePermission('manage_classes'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const parsed = createClassSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const [created] = await db
          .insert(gymClasses)
          .values({
            gymId,
            coachId: req.appUser!.id,
            ...parsed.data,
          })
          .returning();
        res.status(201).json({ gymClass: created });
      } catch (error) {
        console.error('POST /api/classes failed:', error);
        res.status(500).json({ error: 'Unable to create class.' });
      }
    },
  );

  app.post(
    '/api/classes/:id/toggle-booking',
    requireAuth,
    requirePermission('book_classes'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const classId = safeParseInt(req.params['id']);
        if (!classId) {
          res.status(400).json({ error: 'Invalid class ID.' });
          return;
        }

        const [cls] = await db
          .select()
          .from(gymClasses)
          .where(and(eq(gymClasses.id, classId), eq(gymClasses.gymId, gymId)))
          .limit(1);
        if (!cls) {
          res.status(404).json({ error: 'Class not found.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(classBookings)
          .where(and(eq(classBookings.classId, classId), eq(classBookings.memberId, req.appUser!.id)))
          .limit(1);

        if (existing) {
          await db.delete(classBookings).where(eq(classBookings.id, existing.id));
          res.json({ booked: false });
          return;
        }

        const [{ count }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(classBookings)
          .where(eq(classBookings.classId, classId));
        if (count >= cls.capacity) {
          res.status(409).json({ error: 'This class is currently at full capacity.' });
          return;
        }

        await db.insert(classBookings).values({
          classId,
          memberId: req.appUser!.id,
        });
        res.json({ booked: true });
      } catch (error) {
        console.error('POST /api/classes/:id/toggle-booking failed:', error);
        res.status(500).json({ error: 'Unable to update class booking.' });
      }
    },
  );

  /* ───────────────────────── ATTENDANCE ───────────────────────── */

  app.post(
    '/api/attendance/check-in',
    requireAuth,
    requirePermission('book_classes'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const token = String(req.body?.token ?? `APEX-${req.appUser!.id}-${Date.now().toString().slice(-4)}`)
          .trim()
          .slice(0, 64);
        const [created] = await db
          .insert(attendanceLogs)
          .values({
            gymId,
            memberId: req.appUser!.id,
            checkInToken: token,
          })
          .returning();
        res.status(201).json({
          log: {
            ...created,
            memberName: req.appUser!.fullName,
            checkedInAt: created.checkedInAt.toISOString(),
          },
        });
      } catch (error) {
        console.error('POST /api/attendance/check-in failed:', error);
        res.status(500).json({ error: 'Unable to record check-in.' });
      }
    },
  );

  /* ───────────── PUBLIC ADS WEBSITE & PROMOTIONS ───────────── */

  app.get('/api/public/website', async (_req: Request, res: Response) => {
    try {
      const [gym] = await db.select().from(gyms).orderBy(asc(gyms.id)).limit(1);
      if (!gym) {
        res.json({ gym: null, ads: [], membershipPlans: [], classes: [] });
        return;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const [adRows, tierRows, classRows] = await Promise.all([
        db
          .select()
          .from(gymAds)
          .where(and(eq(gymAds.gymId, gym.id), eq(gymAds.status, 'active')))
          .orderBy(desc(gymAds.createdAt)),
        db
          .select()
          .from(membershipPlans)
          .where(and(eq(membershipPlans.gymId, gym.id), eq(membershipPlans.isActive, true)))
          .orderBy(asc(membershipPlans.priceCents)),
        db
          .select({
            id: gymClasses.id,
            title: gymClasses.title,
            category: gymClasses.category,
            room: gymClasses.room,
            dayLabel: gymClasses.dayLabel,
            timeLabel: gymClasses.timeLabel,
            durationMin: gymClasses.durationMin,
            capacity: gymClasses.capacity,
          })
          .from(gymClasses)
          .where(eq(gymClasses.gymId, gym.id))
          .orderBy(asc(gymClasses.id)),
      ]);

      const activeUnexpiredAds = adRows
        .filter((a) => !a.validUntil || a.validUntil >= todayIso)
        .map(serializeAd);

      res.json({
        gym: serializeGym(gym),
        ads: activeUnexpiredAds,
        membershipPlans: tierRows.map((t) => ({
          id: t.id,
          name: t.name,
          targetAudience: t.targetAudience,
          priceCents: t.priceCents,
          durationDays: t.durationDays,
          classesPerMonth: t.classesPerMonth,
          ptSessionsPerMonth: t.ptSessionsPerMonth,
          videoLibraryAccess: t.videoLibraryAccess,
          isActive: t.isActive,
        })),
        classes: classRows,
      });
    } catch (error) {
      console.error('GET /api/public/website failed:', error);
      res.status(500).json({ error: 'Unable to load public offers right now.' });
    }
  });

  app.get('/api/public/ads/media/:filename', (req: Request, res: Response) => {
    const safeName = path.basename(String(req.params['filename'] ?? ''));
    if (!safeName || safeName.startsWith('.')) {
      res.status(400).json({ error: 'Invalid banner filename.' });
      return;
    }
    const filePath = path.join(AD_UPLOAD_DIR, safeName);
    if (!filePath.startsWith(AD_UPLOAD_DIR) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Banner image not found.' });
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const contentType = ALLOWED_IMAGE_EXTS.get(ext) ?? 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(filePath).pipe(res);
  });

  app.post('/api/public/ads/:id/click', async (req: Request, res: Response) => {
    try {
      const adId = safeParseInt(req.params['id']);
      if (!adId) {
        res.status(400).json({ error: 'Invalid ad ID.' });
        return;
      }
      const [updated] = await db
        .update(gymAds)
        .set({ clicksCount: sql`${gymAds.clicksCount} + 1` })
        .where(and(eq(gymAds.id, adId), eq(gymAds.status, 'active')))
        .returning({ clicksCount: gymAds.clicksCount });

      if (!updated) {
        res.status(404).json({ error: 'Promotion not found.' });
        return;
      }
      res.json({ clicksCount: updated.clicksCount });
    } catch (error) {
      console.error('POST /api/public/ads/:id/click failed:', error);
      res.status(500).json({ error: 'Unable to record click.' });
    }
  });

  app.get(
    '/api/ads',
    requireAuth,
    requirePermission('manage_ads'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const rows = await db
          .select()
          .from(gymAds)
          .where(eq(gymAds.gymId, gymId))
          .orderBy(desc(gymAds.createdAt));
        res.json({ ads: rows.map(serializeAd) });
      } catch (error) {
        console.error('GET /api/ads failed:', error);
        res.status(500).json({ error: 'Unable to load ads.' });
      }
    },
  );

  app.post(
    '/api/ads',
    requireAuth,
    requirePermission('manage_ads'),
    (req: Request, res: Response, next: NextFunction) => {
      adImageUpload.single('banner')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          res
            .status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
            .json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Banner image exceeds the 5 MB limit.' : err.message });
          return;
        }
        if (err instanceof Error) {
          res.status(400).json({ error: err.message });
          return;
        }
        next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      const file = req.file;
      try {
        const gymId = ensureGymId(req);
        const fields = parseAdFields((req.body ?? {}) as Record<string, unknown>);
        if (fields.title.length < 2) {
          if (file) fs.unlink(file.path, () => {});
          res.status(400).json({ error: 'Enter a headline of at least 2 characters.' });
          return;
        }
        if (fields.ctaUrlInvalid) {
          if (file) fs.unlink(file.path, () => {});
          res.status(400).json({ error: 'Destination link must start with https:// or http://.' });
          return;
        }

        const [created] = await db
          .insert(gymAds)
          .values({
            gymId,
            createdById: req.appUser!.id,
            title: fields.title,
            advertiser: fields.advertiser,
            category: fields.category,
            placement: fields.placement,
            summary: fields.summary,
            imageUrl: file ? '' : fields.imageUrl,
            imageFileName: file ? file.filename : null,
            promoCode: fields.promoCode,
            ctaLabel: fields.ctaLabel,
            ctaUrl: fields.ctaUrl,
            validUntil: fields.validUntil,
            status: fields.status,
          })
          .returning();

        res.status(201).json({ ad: serializeAd(created) });
      } catch (error) {
        if (file) fs.unlink(file.path, () => {});
        console.error('POST /api/ads failed:', error);
        res.status(500).json({ error: 'Unable to publish ad.' });
      }
    },
  );

  app.patch(
    '/api/ads/:id',
    requireAuth,
    requirePermission('manage_ads'),
    (req: Request, res: Response, next: NextFunction) => {
      const contentType = req.headers['content-type'] ?? '';
      if (contentType.includes('multipart/form-data')) {
        adImageUpload.single('banner')(req, res, (err: unknown) => {
          if (err instanceof multer.MulterError) {
            res
              .status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
              .json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Banner image exceeds the 5 MB limit.' : err.message });
            return;
          }
          if (err instanceof Error) {
            res.status(400).json({ error: err.message });
            return;
          }
          next();
        });
        return;
      }
      next();
    },
    async (req: AuthRequest, res: Response) => {
      const file = req.file;
      try {
        const gymId = ensureGymId(req);
        const adId = safeParseInt(req.params['id']);
        if (!adId) {
          if (file) fs.unlink(file.path, () => {});
          res.status(400).json({ error: 'Invalid ad ID.' });
          return;
        }

        const [existing] = await db
          .select()
          .from(gymAds)
          .where(and(eq(gymAds.id, adId), eq(gymAds.gymId, gymId)))
          .limit(1);
        if (!existing) {
          if (file) fs.unlink(file.path, () => {});
          res.status(404).json({ error: 'Ad not found.' });
          return;
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        // Fast path for status toggle only
        const isStatusOnly =
          !file &&
          Object.keys(body).length === 1 &&
          (body['status'] === 'active' || body['status'] === 'paused');

        if (isStatusOnly) {
          const [updated] = await db
            .update(gymAds)
            .set({ status: String(body['status']) })
            .where(and(eq(gymAds.id, adId), eq(gymAds.gymId, gymId)))
            .returning();
          res.json({ ad: serializeAd(updated) });
          return;
        }

        const fields = parseAdFields(body);
        if (fields.title.length < 2) {
          if (file) fs.unlink(file.path, () => {});
          res.status(400).json({ error: 'Enter a headline of at least 2 characters.' });
          return;
        }
        if (fields.ctaUrlInvalid) {
          if (file) fs.unlink(file.path, () => {});
          res.status(400).json({ error: 'Destination link must start with https:// or http://.' });
          return;
        }

        const hasPresetOverride = typeof body['imageUrl'] === 'string' && body['imageUrl'].trim().length > 0;
        const [updated] = await db
          .update(gymAds)
          .set({
            title: fields.title,
            advertiser: fields.advertiser,
            category: fields.category,
            placement: fields.placement,
            summary: fields.summary,
            imageUrl: file ? '' : hasPresetOverride ? fields.imageUrl : existing.imageUrl,
            imageFileName: file ? file.filename : hasPresetOverride ? null : existing.imageFileName,
            promoCode: fields.promoCode,
            ctaLabel: fields.ctaLabel,
            ctaUrl: fields.ctaUrl,
            validUntil: fields.validUntil,
            status: fields.status,
          })
          .where(and(eq(gymAds.id, adId), eq(gymAds.gymId, gymId)))
          .returning();

        if ((file || hasPresetOverride) && existing.imageFileName) {
          const oldPath = path.join(AD_UPLOAD_DIR, path.basename(existing.imageFileName));
          if (oldPath.startsWith(AD_UPLOAD_DIR) && fs.existsSync(oldPath)) {
            fs.unlink(oldPath, () => {});
          }
        }

        res.json({ ad: serializeAd(updated) });
      } catch (error) {
        if (file) fs.unlink(file.path, () => {});
        console.error('PATCH /api/ads/:id failed:', error);
        res.status(500).json({ error: 'Unable to update ad.' });
      }
    },
  );

  app.delete(
    '/api/ads/:id',
    requireAuth,
    requirePermission('manage_ads'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const adId = safeParseInt(req.params['id']);
        if (!adId) {
          res.status(400).json({ error: 'Invalid ad ID.' });
          return;
        }
        const [deleted] = await db
          .delete(gymAds)
          .where(and(eq(gymAds.id, adId), eq(gymAds.gymId, gymId)))
          .returning();
        if (!deleted) {
          res.status(404).json({ error: 'Ad not found.' });
          return;
        }
        if (deleted.imageFileName) {
          const filePath = path.join(AD_UPLOAD_DIR, path.basename(deleted.imageFileName));
          if (filePath.startsWith(AD_UPLOAD_DIR) && fs.existsSync(filePath)) {
            fs.unlink(filePath, () => {});
          }
        }
        res.json({ deletedId: deleted.id });
      } catch (error) {
        console.error('DELETE /api/ads/:id failed:', error);
        res.status(500).json({ error: 'Unable to delete ad.' });
      }
    },
  );

  /* ───────────── PUBLIC CONFIG, BRANDING LOGO, SETTINGS & LEADS ───────────── */

  app.get('/api/public/config', async (_req: Request, res: Response) => {
    try {
      const [gym] = await db.select().from(gyms).orderBy(asc(gyms.id)).limit(1);
      res.json({ gym: gym ? serializeGym(gym) : null });
    } catch (error) {
      console.error('GET /api/public/config failed:', error);
      res.status(500).json({ error: 'Unable to load club configuration.' });
    }
  });

  app.get('/api/public/branding/:filename', (req: Request, res: Response) => {
    const safeName = path.basename(String(req.params['filename'] ?? ''));
    if (!safeName || safeName.startsWith('.')) {
      res.status(400).json({ error: 'Invalid logo filename.' });
      return;
    }
    const filePath = path.join(LOGO_UPLOAD_DIR, safeName);
    if (!filePath.startsWith(LOGO_UPLOAD_DIR) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Logo file not found.' });
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const contentType = ALLOWED_LOGO_EXTS.get(ext) ?? 'image/png';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(filePath).pipe(res);
  });

  app.post('/api/public/leads', async (req: Request, res: Response) => {
    try {
      const parsed = createLeadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const [gym] = await db.select().from(gyms).orderBy(asc(gyms.id)).limit(1);
      if (!gym) {
        res.status(404).json({ error: 'Gym profile not found.' });
        return;
      }
      const [created] = await db
        .insert(clubLeads)
        .values({
          gymId: gym.id,
          fullName: parsed.data.fullName,
          email: parsed.data.email,
          phone: parsed.data.phone,
          interest: parsed.data.interest,
          message: parsed.data.message,
          status: 'new',
        })
        .returning();
      res.status(201).json({ lead: serializeLead(created) });
    } catch (error) {
      console.error('POST /api/public/leads failed:', error);
      res.status(500).json({ error: 'Unable to submit inquiry right now.' });
    }
  });

  app.patch(
    '/api/gym/settings',
    requireAuth,
    requirePermission('manage_roles'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const parsed = updateGymSettingsSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const [updated] = await db
          .update(gyms)
          .set({
            name: parsed.data.name,
            city: parsed.data.city,
            defaultLanding: parsed.data.defaultLanding,
            currency: parsed.data.currency,
          })
          .where(eq(gyms.id, gymId))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Club not found.' });
          return;
        }
        res.json({ gym: serializeGym(updated) });
      } catch (error) {
        console.error('PATCH /api/gym/settings failed:', error);
        res.status(500).json({ error: 'Unable to save club settings.' });
      }
    },
  );

  app.post(
    '/api/gym/logo',
    requireAuth,
    requirePermission('manage_roles'),
    (req: Request, res: Response, next: NextFunction) => {
      logoUpload.single('logo')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          res
            .status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
            .json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Logo exceeds the 2 MB limit.' : err.message });
          return;
        }
        if (err instanceof Error) {
          res.status(400).json({ error: err.message });
          return;
        }
        next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Select a PNG, JPG, WebP, or SVG logo file.' });
        return;
      }
      try {
        const gymId = ensureGymId(req);
        const [existing] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
        if (!existing) {
          fs.unlink(file.path, () => {});
          res.status(404).json({ error: 'Club not found.' });
          return;
        }
        const [updated] = await db
          .update(gyms)
          .set({ logoFileName: file.filename, logoUrl: '' })
          .where(eq(gyms.id, gymId))
          .returning();
        if (existing.logoFileName) {
          const oldPath = path.join(LOGO_UPLOAD_DIR, path.basename(existing.logoFileName));
          if (oldPath.startsWith(LOGO_UPLOAD_DIR) && fs.existsSync(oldPath)) {
            fs.unlink(oldPath, () => {});
          }
        }
        res.json({ gym: serializeGym(updated) });
      } catch (error) {
        fs.unlink(file.path, () => {});
        console.error('POST /api/gym/logo failed:', error);
        res.status(500).json({ error: 'Unable to save logo.' });
      }
    },
  );

  app.delete(
    '/api/gym/logo',
    requireAuth,
    requirePermission('manage_roles'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const [existing] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
        if (!existing) {
          res.status(404).json({ error: 'Club not found.' });
          return;
        }
        const [updated] = await db
          .update(gyms)
          .set({ logoFileName: null, logoUrl: '' })
          .where(eq(gyms.id, gymId))
          .returning();
        if (existing.logoFileName) {
          const oldPath = path.join(LOGO_UPLOAD_DIR, path.basename(existing.logoFileName));
          if (oldPath.startsWith(LOGO_UPLOAD_DIR) && fs.existsSync(oldPath)) {
            fs.unlink(oldPath, () => {});
          }
        }
        res.json({ gym: serializeGym(updated) });
      } catch (error) {
        console.error('DELETE /api/gym/logo failed:', error);
        res.status(500).json({ error: 'Unable to remove logo.' });
      }
    },
  );

  app.get(
    '/api/leads',
    requireAuth,
    requirePermission('manage_clients'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const rows = await db
          .select()
          .from(clubLeads)
          .where(eq(clubLeads.gymId, gymId))
          .orderBy(desc(clubLeads.createdAt));
        res.json({ leads: rows.map(serializeLead) });
      } catch (error) {
        console.error('GET /api/leads failed:', error);
        res.status(500).json({ error: 'Unable to load leads.' });
      }
    },
  );

  app.patch(
    '/api/leads/:id',
    requireAuth,
    requirePermission('manage_clients'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const leadId = safeParseInt(req.params['id']);
        if (!leadId) {
          res.status(400).json({ error: 'Invalid lead ID.' });
          return;
        }
        const parsed = z
          .object({ status: z.enum(['new', 'contacted', 'converted', 'archived']) })
          .safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: formatZodError(parsed.error) });
          return;
        }
        const [updated] = await db
          .update(clubLeads)
          .set({ status: parsed.data.status })
          .where(and(eq(clubLeads.id, leadId), eq(clubLeads.gymId, gymId)))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Lead not found.' });
          return;
        }
        res.json({ lead: serializeLead(updated) });
      } catch (error) {
        console.error('PATCH /api/leads/:id failed:', error);
        res.status(500).json({ error: 'Unable to update lead.' });
      }
    },
  );

  app.delete(
    '/api/leads/:id',
    requireAuth,
    requirePermission('manage_clients'),
    async (req: AuthRequest, res: Response) => {
      try {
        const gymId = ensureGymId(req);
        const leadId = safeParseInt(req.params['id']);
        if (!leadId) {
          res.status(400).json({ error: 'Invalid lead ID.' });
          return;
        }
        const [deleted] = await db
          .delete(clubLeads)
          .where(and(eq(clubLeads.id, leadId), eq(clubLeads.gymId, gymId)))
          .returning();
        if (!deleted) {
          res.status(404).json({ error: 'Lead not found.' });
          return;
        }
        res.json({ deletedId: deleted.id });
      } catch (error) {
        console.error('DELETE /api/leads/:id failed:', error);
        res.status(500).json({ error: 'Unable to delete lead.' });
      }
    },
  );

  const aiPlanRequestSchema = z.object({
    clientName: z.string().trim().max(100).optional().default(''),
    sex: z.enum(['male', 'female']),
    ageYears: z.coerce.number().finite().min(14).max(100),
    heightCm: z.coerce.number().finite().min(100).max(250),
    weightKg: z.coerce.number().finite().min(25).max(350),
    neckCm: z.coerce.number().finite().min(0).max(90).optional().default(0),
    waistCm: z.coerce.number().finite().min(0).max(250).optional().default(0),
    hipCm: z.coerce.number().finite().min(0).max(250).optional().default(0),
    manualBodyFatPct: z.union([z.coerce.number().finite().min(3).max(60), z.null()]).optional(),
    activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'athlete']),
    goal: z.enum(['Fat Loss', 'Hypertrophy', 'Strength', 'Mobility', 'Conditioning']),
    difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
    daysPerWeek: z.coerce.number().int().min(2).max(6),
    durationWeeks: z.coerce.number().int().min(2).max(16),
    sessionMinutes: z.coerce.number().int().min(25).max(120),
    equipment: z.enum(['Full Gym', 'Dumbbells & Bench', 'Home Garage Rack', 'Bodyweight Only']),
    notes: z.string().trim().max(600).optional().default(''),
  });

  app.post('/api/ai/generate-plan', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = aiPlanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue ? `${firstIssue.path.join('.')}: ${firstIssue.message}` : 'Invalid profile details.',
      });
      return;
    }

    const input = parsed.data;
    const metrics = calculateBodyMetrics({
      sex: input.sex,
      ageYears: input.ageYears,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      neckCm: input.neckCm,
      waistCm: input.waistCm,
      hipCm: input.hipCm,
      manualBodyFatPct: input.manualBodyFatPct ?? null,
      activityLevel: input.activityLevel as ActivityLevel,
      goal: input.goal,
    });

    try {
      const gymId = ensureGymId(req);
      const gymVideos = await db
        .select({
          id: videoAssets.id,
          title: videoAssets.title,
          muscleGroup: videoAssets.muscleGroup,
          equipment: videoAssets.equipment,
        })
        .from(videoAssets)
        .where(eq(videoAssets.gymId, gymId))
        .orderBy(desc(videoAssets.createdAt))
        .limit(30);

      const validVideoIds = new Set(gymVideos.map((v) => v.id));
      const videoCatalogText =
        gymVideos.length > 0
          ? gymVideos
              .map(
                (v) =>
                  `- videoId=${v.id} | "${v.title}" (${v.muscleGroup}, ${v.equipment})`,
              )
              .join('\n')
          : 'None currently uploaded.';

      const ai = getGeminiClient();
      const model = 'gemini-helium';

      const prompt = [
        `Prepare a practical, coach-ready ${input.daysPerWeek}-day-per-week, ${input.durationWeeks}-week workout plan for ${input.clientName ? `client "${input.clientName}"` : 'a JET FITNESS client'}.`,
        '',
        'Client Body Composition (already calculated — use these exact numbers):',
        `- Biological sex: ${input.sex}, Age: ${input.ageYears}`,
        `- Height: ${input.heightCm.toFixed(1)} cm, Weight: ${input.weightKg.toFixed(1)} kg`,
        `- BMI: ${metrics.bmi} (${metrics.bmiCategory}, healthy range ${metrics.healthyWeightMinKg}–${metrics.healthyWeightMaxKg} kg)`,
        metrics.bodyFatPct !== null
          ? `- Body fat: ${metrics.bodyFatPct}% (${metrics.bodyFatCategory}, method: ${metrics.bodyFatMethod}); Lean mass: ${metrics.leanMassKg} kg, Fat mass: ${metrics.fatMassKg} kg`
          : '- Body fat: Not provided (waist/neck circumferences omitted)',
        `- BMR: ${metrics.bmrKcal} kcal/day, Estimated TDEE: ${metrics.tdeeKcal} kcal/day`,
        `- Suggested daily energy target: ${metrics.targetCaloriesKcal} kcal/day, Protein target: ${metrics.proteinGrams} g/day`,
        '',
        'Training Brief:',
        `- Primary goal: ${input.goal}`,
        `- Experience level: ${input.difficulty}`,
        `- Training split frequency: ${input.daysPerWeek} days per week`,
        `- Program length: ${input.durationWeeks} weeks`,
        `- Target session duration: ~${input.sessionMinutes} minutes`,
        `- Equipment access: ${input.equipment}`,
        input.notes ? `- Injuries / preferences / coach notes: ${input.notes}` : '- Injuries / preferences: None stated',
        '',
        'Available JET FITNESS Form Video Library (link videoId ONLY when the exercise clearly matches one of these videos; otherwise set videoId to null):',
        videoCatalogText,
        '',
        'Rules:',
        '- Create EXACTLY ' + input.daysPerWeek + ' training days.',
        '- Include 4 to 6 well-sequenced exercises per day that fit ~' + input.sessionMinutes + ' minutes and match the available equipment.',
        '- Respect the stated injuries/notes and adjust exercise selection if BMI or body fat suggests joint-friendly progressions.',
        '- Write clear, concise tempo codes (e.g. "3-1-1-0"), rep ranges (e.g. "8-10"), restSec integers, targetLoad cues (e.g. "RPE 7.5" or "Bodyweight"), and practical 1-sentence coachNotes.',
        '- Never give extreme crash-diet advice; keep calorie, protein, and cardio guidance sustainable and evidence-based.',
      ].join('\n');

      const responseSchema = {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Crisp workout plan title (max 70 chars).' },
          goal: {
            type: 'string',
            enum: ['Fat Loss', 'Hypertrophy', 'Strength', 'Mobility', 'Conditioning'],
          },
          difficulty: {
            type: 'string',
            enum: ['Beginner', 'Intermediate', 'Advanced'],
          },
          durationWeeks: { type: 'integer' },
          description: {
            type: 'string',
            description: '2-sentence program overview including progression guidance.',
          },
          bodyAnalysis: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: 'Concise 2-sentence interpretation of BMI, body fat, and training priority.',
              },
              calorieGuideline: { type: 'string' },
              proteinGuideline: { type: 'string' },
              cardioGuideline: { type: 'string' },
            },
            required: ['summary', 'calorieGuideline', 'proteinGuideline', 'cardioGuideline'],
          },
          days: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string', description: 'e.g. Day 1 — Lower Body Strength' },
                focusArea: { type: 'string', description: 'e.g. Quads & Posterior Chain' },
                exercises: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      videoId: { type: ['integer', 'null'] },
                      exerciseName: { type: 'string' },
                      sets: { type: 'integer' },
                      reps: { type: 'string' },
                      tempo: { type: 'string' },
                      restSec: { type: 'integer' },
                      targetLoad: { type: 'string' },
                      coachNotes: { type: 'string' },
                    },
                    required: [
                      'videoId',
                      'exerciseName',
                      'sets',
                      'reps',
                      'tempo',
                      'restSec',
                      'targetLoad',
                      'coachNotes',
                    ],
                  },
                },
              },
              required: ['label', 'focusArea', 'exercises'],
            },
          },
        },
        required: ['title', 'goal', 'difficulty', 'durationWeeks', 'description', 'bodyAnalysis', 'days'],
      };

      const callGemini = () =>
        ai.interactions.create({
          model,
          system_instruction:
            'You are the senior strength and conditioning coach for JET FITNESS. Build safe, structured, progressive multi-day training plans tailored to each client body composition (BMI, body fat %, lean mass, TDEE) and available equipment. Output valid JSON strictly following the requested schema.',
          input: prompt,
          store: false,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: responseSchema,
          },
        });

      let interaction;
      try {
        interaction = await callGemini();
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        const code = (firstErr as { status?: number })?.status;
        if (code && code >= 500 || msg.toLowerCase().includes('fetch failed')) {
          await new Promise((r) => setTimeout(r, 700));
          interaction = await callGemini();
        } else {
          throw firstErr;
        }
      }

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      const generated = JSON.parse(rawText) as Omit<AiGeneratedPlanDTO, 'modelUsed'>;
      const sanitizedDays = Array.isArray(generated.days)
        ? generated.days.slice(0, 6).map((day, idx) => ({
            label: String(day.label || `Day ${idx + 1} — Session`).slice(0, 120),
            focusArea: String(day.focusArea || '').slice(0, 120),
            exercises: Array.isArray(day.exercises)
              ? day.exercises
                  .filter((ex) => typeof ex.exerciseName === 'string' && ex.exerciseName.trim().length > 0)
                  .slice(0, 10)
                  .map((ex) => ({
                    videoId:
                      typeof ex.videoId === 'number' && validVideoIds.has(ex.videoId)
                        ? ex.videoId
                        : null,
                    exerciseName: ex.exerciseName.trim().slice(0, 120),
                    sets: Math.max(1, Math.min(20, Math.round(Number(ex.sets) || 3))),
                    reps: String(ex.reps || '8-12').slice(0, 40),
                    tempo: String(ex.tempo || '3-1-1-0').slice(0, 30),
                    restSec: Math.max(0, Math.min(600, Math.round(Number(ex.restSec) || 90))),
                    targetLoad: String(ex.targetLoad || 'RPE 7.5').slice(0, 60),
                    coachNotes: String(ex.coachNotes || '').slice(0, 280),
                  }))
              : [],
          }))
        : [];

      if (sanitizedDays.length === 0 || sanitizedDays.every((d) => d.exercises.length === 0)) {
        res.status(502).json({ error: 'AI response did not include usable exercises. Please regenerate.' });
        return;
      }

      const plan: AiGeneratedPlanDTO = {
        title: String(generated.title || `${input.durationWeeks}-Week ${input.goal} Plan`).slice(0, 120),
        goal: input.goal,
        difficulty: input.difficulty,
        durationWeeks: Math.max(1, Math.min(52, Number(generated.durationWeeks) || input.durationWeeks)),
        description: String(generated.description || '').slice(0, 800),
        bodyAnalysis: {
          summary: String(generated.bodyAnalysis?.summary || '').slice(0, 600),
          calorieGuideline: String(generated.bodyAnalysis?.calorieGuideline || '').slice(0, 240),
          proteinGuideline: String(generated.bodyAnalysis?.proteinGuideline || '').slice(0, 240),
          cardioGuideline: String(generated.bodyAnalysis?.cardioGuideline || '').slice(0, 240),
        },
        days: sanitizedDays,
        modelUsed: model,
      };

      res.json({ metrics, plan });
    } catch (error) {
      console.error('POST /api/ai/generate-plan failed:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Return clean JSON 404 for unknown /api/* routes instead of SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env['NODE_ENV'] === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JET FITNESS listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
