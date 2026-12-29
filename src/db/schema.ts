import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface VideoCueMarker {
  timeSec: number;
  label: string;
  note: string;
}

export const gyms = pgTable('gyms', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  city: text('city').notNull(),
  slug: text('slug').notNull().unique(),
  logoUrl: text('logo_url').notNull().default(''),
  logoFileName: text('logo_file_name'),
  defaultLanding: text('default_landing').notNull().default('website'), // 'website' | 'login'
  currency: text('currency').notNull().default('GBP'), // 'GBP' | 'USD' | 'EUR'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('client'), // 'admin' | 'coach' | 'client'
  isOwner: boolean('is_owner').notNull().default(false),
  gymId: integer('gym_id').references(() => gyms.id, { onDelete: 'set null' }),
  phone: text('phone').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  trainingGoal: text('training_goal').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'admin' | 'coach' | 'client'
    permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('gym_role_unique_idx').on(table.gymId, table.role)],
);

export const membershipPlans = pgTable('membership_plans', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  targetAudience: text('target_audience').notNull().default(''),
  priceCents: integer('price_cents').notNull(),
  durationDays: integer('duration_days').notNull().default(30),
  classesPerMonth: integer('classes_per_month').notNull().default(8),
  ptSessionsPerMonth: integer('pt_sessions_per_month').notNull().default(0),
  videoLibraryAccess: boolean('video_library_access').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  memberId: integer('member_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  planId: integer('plan_id')
    .references(() => membershipPlans.id, { onDelete: 'restrict' })
    .notNull(),
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date').notNull(), // YYYY-MM-DD
  status: text('status').notNull().default('active'), // 'active' | 'expiring' | 'expired' | 'paused'
  autoRenew: boolean('auto_renew').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const videoAssets = pgTable('video_assets', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  coachId: integer('coach_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  muscleGroup: text('muscle_group').notNull().default('Full Body'),
  equipment: text('equipment').notNull().default('Bodyweight'),
  difficulty: text('difficulty').notNull().default('Intermediate'),
  fileName: text('file_name'), // sanitized server filename inside uploads/videos/
  originalName: text('original_name'),
  mimeType: text('mime_type'),
  fileSizeBytes: integer('file_size_bytes').notNull().default(0),
  durationSec: integer('duration_sec').notNull().default(0),
  posterUrl: text('poster_url').notNull().default(''),
  cues: jsonb('cues').$type<string[]>().notNull().default([]),
  markers: jsonb('markers').$type<VideoCueMarker[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workoutPlans = pgTable('workout_plans', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  coachId: integer('coach_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  goal: text('goal').notNull().default('Strength'),
  difficulty: text('difficulty').notNull().default('Intermediate'),
  durationWeeks: integer('duration_weeks').notNull().default(6),
  status: text('status').notNull().default('draft'), // 'draft' | 'published'
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const planDays = pgTable('plan_days', {
  id: serial('id').primaryKey(),
  planId: integer('plan_id')
    .references(() => workoutPlans.id, { onDelete: 'cascade' })
    .notNull(),
  dayOrder: integer('day_order').notNull().default(1),
  label: text('label').notNull(),
  focusArea: text('focus_area').notNull().default(''),
});

export const planExercises = pgTable('plan_exercises', {
  id: serial('id').primaryKey(),
  dayId: integer('day_id')
    .references(() => planDays.id, { onDelete: 'cascade' })
    .notNull(),
  videoId: integer('video_id').references(() => videoAssets.id, {
    onDelete: 'set null',
  }),
  exerciseName: text('exercise_name').notNull(),
  sets: integer('sets').notNull().default(3),
  reps: text('reps').notNull().default('8-10'),
  tempo: text('tempo').notNull().default('3-1-1-0'),
  restSec: integer('rest_sec').notNull().default(90),
  targetLoad: text('target_load').notNull().default(''),
  coachNotes: text('coach_notes').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(1),
});

export const clientAssignments = pgTable('client_assignments', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  planId: integer('plan_id')
    .references(() => workoutPlans.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  coachId: integer('coach_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  status: text('status').notNull().default('active'), // 'active' | 'paused' | 'completed'
  welcomeNote: text('welcome_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workoutLogs = pgTable('workout_logs', {
  id: serial('id').primaryKey(),
  assignmentId: integer('assignment_id')
    .references(() => clientAssignments.id, { onDelete: 'cascade' })
    .notNull(),
  exerciseId: integer('exercise_id')
    .references(() => planExercises.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  setNumber: integer('set_number').notNull().default(1),
  completedReps: text('completed_reps').notNull().default(''),
  weightKg: text('weight_kg').notNull().default(''),
  clientNote: text('client_note').notNull().default(''),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

export const gymClasses = pgTable('gym_classes', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  coachId: integer('coach_id')
    .references(() => users.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  category: text('category').notNull().default('Strength'),
  room: text('room').notNull().default('Studio A'),
  dayLabel: text('day_label').notNull().default('Monday'),
  timeLabel: text('time_label').notNull().default('07:30'),
  durationMin: integer('duration_min').notNull().default(60),
  capacity: integer('capacity').notNull().default(16),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classBookings = pgTable(
  'class_bookings',
  {
    id: serial('id').primaryKey(),
    classId: integer('class_id')
      .references(() => gymClasses.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('class_member_unique_idx').on(table.classId, table.memberId)],
);

export const attendanceLogs = pgTable('attendance_logs', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  memberId: integer('member_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  checkInToken: text('check_in_token').notNull(),
  checkedInAt: timestamp('checked_at').defaultNow().notNull(),
});

export const gymAds = pgTable('gym_ads', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  createdById: integer('created_by_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  advertiser: text('advertiser').notNull().default('Gym Partner'),
  category: text('category').notNull().default('Promotion'),
  placement: text('placement').notNull().default('website_grid'), // 'hero' | 'website_grid' | 'client_player'
  summary: text('summary').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  imageFileName: text('image_file_name'),
  promoCode: text('promo_code').notNull().default(''),
  ctaLabel: text('cta_label').notNull().default('Claim Offer'),
  ctaUrl: text('cta_url').notNull().default(''),
  validUntil: text('valid_until').notNull().default(''), // YYYY-MM-DD or ''
  status: text('status').notNull().default('active'), // 'active' | 'paused'
  clicksCount: integer('clicks_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const clubLeads = pgTable('club_leads', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull().default(''),
  interest: text('interest').notNull().default('Free Trial'),
  message: text('message').notNull().default(''),
  status: text('status').notNull().default('new'), // 'new' | 'contacted' | 'converted' | 'archived'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const portalAuditLogs = pgTable('portal_audit_logs', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  email: text('email').notNull(),
  attemptedPortal: text('attempted_portal').notNull(), // 'client' | 'coach' | 'admin'
  registeredPortal: text('registered_portal').notNull(), // 'client' | 'coach' | 'admin'
  eventType: text('event_type').notNull(), // 'PORTAL_ACCESS_GRANTED' | 'PORTAL_ACCESS_DENIED'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
