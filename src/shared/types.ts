export type UserRole = 'admin' | 'coach' | 'client';

export type PermissionKey =
  | 'manage_roles'
  | 'manage_clients'
  | 'upload_videos'
  | 'manage_plans'
  | 'manage_memberships'
  | 'manage_classes'
  | 'manage_ads'
  | 'view_analytics'
  | 'book_classes'
  | 'log_workouts';

export interface RolePermissionMatrix {
  admin: PermissionKey[];
  coach: PermissionKey[];
  client: PermissionKey[];
}

export interface VideoCueMarker {
  timeSec: number;
  label: string;
  note: string;
}

export type CurrencyCode = 'GBP' | 'USD' | 'EUR';
export type DefaultLanding = 'website' | 'login';

export interface GymDTO {
  id: number;
  name: string;
  city: string;
  slug: string;
  logoUrl?: string;
  defaultLanding?: DefaultLanding;
  currency?: CurrencyCode;
}

export interface UserDTO {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  isOwner?: boolean;
  gymId: number | null;
  phone: string;
  avatarUrl: string;
  trainingGoal: string;
  subscriptionStatus?: string;
  subscriptionPlan?: string;
  subscriptionEndDate?: string;
  activePlanTitle?: string | null;
  createdAt?: string;
}

export interface VideoAssetDTO {
  id: number;
  gymId: number;
  coachId: number;
  coachName: string;
  title: string;
  description: string;
  muscleGroup: string;
  equipment: string;
  difficulty: string;
  fileName: string | null;
  originalName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  durationSec: number;
  posterUrl: string;
  streamUrl: string | null;
  cues: string[];
  markers: VideoCueMarker[];
  createdAt: string;
}

export interface PlanExerciseDTO {
  id: number;
  dayId: number;
  videoId: number | null;
  exerciseName: string;
  sets: number;
  reps: string;
  tempo: string;
  restSec: number;
  targetLoad: string;
  coachNotes: string;
  sortOrder: number;
  video: VideoAssetDTO | null;
}

export interface PlanDayDTO {
  id: number;
  planId: number;
  dayOrder: number;
  label: string;
  focusArea: string;
  exercises: PlanExerciseDTO[];
}

export interface WorkoutPlanDTO {
  id: number;
  gymId: number;
  coachId: number;
  coachName: string;
  title: string;
  goal: string;
  difficulty: string;
  durationWeeks: number;
  status: 'draft' | 'published';
  description: string;
  createdAt: string;
  updatedAt: string;
  assignmentCount: number;
  dayCount: number;
  exerciseCount: number;
  days?: PlanDayDTO[];
}

export interface WorkoutLogDTO {
  id: number;
  assignmentId: number;
  exerciseId: number;
  clientId: number;
  setNumber: number;
  completedReps: string;
  weightKg: string;
  clientNote: string;
  completedAt: string;
}

export interface AssignmentDTO {
  id: number;
  planId: number;
  planTitle: string;
  planGoal: string;
  planDifficulty: string;
  durationWeeks: number;
  clientId: number;
  clientName: string;
  clientAvatar: string;
  coachId: number;
  coachName: string;
  startDate: string;
  status: 'active' | 'paused' | 'completed';
  welcomeNote: string;
  createdAt: string;
  totalExercises: number;
  completedSets: number;
  days?: PlanDayDTO[];
  logs?: WorkoutLogDTO[];
}

export interface MembershipPlanDTO {
  id: number;
  name: string;
  targetAudience: string;
  priceCents: number;
  durationDays: number;
  classesPerMonth: number;
  ptSessionsPerMonth: number;
  videoLibraryAccess: boolean;
  isActive: boolean;
  subscriberCount?: number;
}

export interface SubscriptionDTO {
  id: number;
  memberId: number;
  memberName: string;
  memberEmail: string;
  planId: number;
  planName: string;
  priceCents: number;
  startDate: string;
  endDate: string;
  status: 'active' | 'expiring' | 'expired' | 'paused';
  autoRenew: boolean;
}

export interface GymClassDTO {
  id: number;
  title: string;
  category: string;
  room: string;
  dayLabel: string;
  timeLabel: string;
  durationMin: number;
  capacity: number;
  coachName: string;
  bookedCount: number;
  isBookedByMe: boolean;
}

export interface AttendanceLogDTO {
  id: number;
  memberId: number;
  memberName: string;
  checkInToken: string;
  checkedInAt: string;
}

export interface DashboardMetricsDTO {
  activeClients: number;
  totalVideos: number;
  publishedPlans: number;
  activeAssignments: number;
  completedSetsThisWeek: number;
  expiringSubscriptions: number;
  recentCheckIns: number;
  upcomingClasses: number;
}

export type AdPlacement = 'hero' | 'website_grid' | 'client_player';

export interface GymAdDTO {
  id: number;
  title: string;
  advertiser: string;
  category: string;
  placement: AdPlacement;
  summary: string;
  imageUrl: string;
  promoCode: string;
  ctaLabel: string;
  ctaUrl: string;
  validUntil: string;
  status: 'active' | 'paused';
  clicksCount: number;
  createdAt: string;
}

export interface PublicWebsiteDTO {
  gym: GymDTO | null;
  ads: GymAdDTO[];
  membershipPlans: MembershipPlanDTO[];
  classes: Array<{
    id: number;
    title: string;
    category: string;
    room: string;
    dayLabel: string;
    timeLabel: string;
    durationMin: number;
    capacity: number;
  }>;
}

export type LeadStatus = 'new' | 'contacted' | 'converted' | 'archived';

export interface ClubLeadDTO {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  interest: string;
  message: string;
  status: LeadStatus;
  createdAt: string;
}

export type BiologicalSex = 'male' | 'female';
export type MeasurementUnit = 'metric' | 'imperial';
export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'athlete';

export interface BodyMetricsResult {
  bmi: number;
  bmiCategory: 'Underweight' | 'Healthy' | 'Overweight' | 'Obese';
  healthyWeightMinKg: number;
  healthyWeightMaxKg: number;
  bodyFatPct: number | null;
  bodyFatMethod: 'navy' | 'manual' | 'incomplete';
  bodyFatCategory: string;
  leanMassKg: number | null;
  fatMassKg: number | null;
  bmrKcal: number;
  tdeeKcal: number;
  targetCaloriesKcal: number;
  proteinGrams: number;
}

export interface AiGeneratedExercise {
  videoId: number | null;
  exerciseName: string;
  sets: number;
  reps: string;
  tempo: string;
  restSec: number;
  targetLoad: string;
  coachNotes: string;
}

export interface AiGeneratedDay {
  label: string;
  focusArea: string;
  exercises: AiGeneratedExercise[];
}

export interface AiGeneratedPlanDTO {
  title: string;
  goal: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  durationWeeks: number;
  description: string;
  bodyAnalysis: {
    summary: string;
    calorieGuideline: string;
    proteinGuideline: string;
    cardioGuideline: string;
  };
  days: AiGeneratedDay[];
  modelUsed: string;
}

export interface PortalMismatchError {
  code: 'REGISTERED_PORTAL_MISMATCH';
  message: string;
  attemptedPortal: UserRole;
  registeredPortal: UserRole;
  email: string;
}

export interface PortalAuditLogDTO {
  id: number;
  email: string;
  attemptedPortal: UserRole;
  registeredPortal: UserRole;
  eventType: 'PORTAL_ACCESS_GRANTED' | 'PORTAL_ACCESS_DENIED';
  createdAt: string;
}
