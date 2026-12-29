import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { gyms, rolePermissions, users } from '../db/schema.ts';
import type { PermissionKey, RolePermissionMatrix, UserRole } from '../shared/types.ts';

export type AppUserRecord = typeof users.$inferSelect;

export const ALL_PERMISSIONS: Array<{
  key: PermissionKey;
  label: string;
  description: string;
}> = [
  {
    key: 'manage_roles',
    label: 'Roles & privileges',
    description: 'Assign staff/member roles and edit permission policies',
  },
  {
    key: 'view_analytics',
    label: 'Dashboard analytics',
    description: 'View gym KPIs, active assignments, and attendance logs',
  },
  {
    key: 'upload_videos',
    label: 'Upload & delete videos',
    description: 'Add, replace, or delete workout demonstration clips',
  },
  {
    key: 'manage_plans',
    label: 'Build & assign plans',
    description: 'Create, edit, publish, and assign workout plans to clients',
  },
  {
    key: 'manage_clients',
    label: 'Manage clients',
    description: 'Add client profiles, edit goals, and manage roster access',
  },
  {
    key: 'manage_memberships',
    label: 'Memberships & billing',
    description: 'Renew, pause, or reactivate member subscriptions',
  },
  {
    key: 'manage_classes',
    label: 'Schedule classes',
    description: 'Create and manage group class sessions and capacity',
  },
  {
    key: 'manage_ads',
    label: 'Ads & promotions',
    description: 'Create, edit, pause, or delete ads shown on the client website',
  },
  {
    key: 'book_classes',
    label: 'Book classes & check in',
    description: 'Reserve class spots and record QR gym check-ins',
  },
  {
    key: 'log_workouts',
    label: 'Follow workouts & log sets',
    description: 'Watch assigned form clips and record completed sets',
  },
];

export const DEFAULT_ROLE_MATRIX: RolePermissionMatrix = {
  admin: [
    'manage_roles',
    'view_analytics',
    'upload_videos',
    'manage_plans',
    'manage_clients',
    'manage_memberships',
    'manage_classes',
    'manage_ads',
    'book_classes',
    'log_workouts',
  ],
  coach: [
    'view_analytics',
    'upload_videos',
    'manage_plans',
    'manage_clients',
    'manage_classes',
    'manage_ads',
    'book_classes',
    'log_workouts',
  ],
  client: ['book_classes', 'log_workouts'],
};

const VALID_PERMISSION_KEYS = new Set<PermissionKey>(ALL_PERMISSIONS.map((p) => p.key));

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AppUserRecord;
  permissions?: PermissionKey[];
}

// Short-lived cache prevents 10-way concurrent DB upserts during parallel fetches
const userSyncCache = new Map<string, { user: AppUserRecord; expiresAt: number }>();
const roleMatrixCache = new Map<number, { matrix: RolePermissionMatrix; expiresAt: number }>();

export function invalidateUserCache(uid?: string): void {
  if (uid) userSyncCache.delete(uid);
  else userSyncCache.clear();
}

export function invalidateRoleMatrixCache(gymId?: number): void {
  if (gymId) roleMatrixCache.delete(gymId);
  else roleMatrixCache.clear();
}

let cachedDefaultGymId: number | null = null;

async function getOrCreateDefaultGym(): Promise<number> {
  if (cachedDefaultGymId) return cachedDefaultGymId;
  const existing = await db.select().from(gyms).limit(1);
  if (existing.length > 0) {
    cachedDefaultGymId = existing[0].id;
    return cachedDefaultGymId;
  }
  const inserted = await db
    .insert(gyms)
    .values({
      name: 'JET FITNESS',
      city: 'London',
      slug: 'jet-fitness',
    })
    .onConflictDoNothing()
    .returning();
  if (inserted.length > 0) {
    cachedDefaultGymId = inserted[0].id;
    return cachedDefaultGymId;
  }
  const retry = await db.select().from(gyms).where(eq(gyms.slug, 'jet-fitness')).limit(1);
  cachedDefaultGymId = retry[0].id;
  return cachedDefaultGymId;
}

export async function getRoleMatrixForGym(gymId: number): Promise<RolePermissionMatrix> {
  const cached = roleMatrixCache.get(gymId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.matrix;
  }

  const rows = await db
    .select()
    .from(rolePermissions)
    .where(eq(rolePermissions.gymId, gymId));

  const matrix: RolePermissionMatrix = {
    admin: [...DEFAULT_ROLE_MATRIX.admin],
    coach: [...DEFAULT_ROLE_MATRIX.coach],
    client: [...DEFAULT_ROLE_MATRIX.client],
  };

  for (const row of rows) {
    const role = row.role as UserRole;
    if (role !== 'admin' && role !== 'coach' && role !== 'client') continue;
    const filtered = (Array.isArray(row.permissions) ? row.permissions : []).filter(
      (p): p is PermissionKey => VALID_PERMISSION_KEYS.has(p as PermissionKey),
    );
    // Admin always keeps manage_roles to prevent permanent lockout
    if (role === 'admin' && !filtered.includes('manage_roles')) {
      filtered.unshift('manage_roles');
    }
    matrix[role] = Array.from(new Set(filtered));
  }

  roleMatrixCache.set(gymId, { matrix, expiresAt: Date.now() + 20_000 });
  return matrix;
}

export async function ensureRolePermissionsSeeded(gymId: number): Promise<void> {
  for (const role of ['admin', 'coach', 'client'] as UserRole[]) {
    await db
      .insert(rolePermissions)
      .values({
        gymId,
        role,
        permissions: DEFAULT_ROLE_MATRIX[role],
      })
      .onConflictDoNothing();
  }
  invalidateRoleMatrixCache(gymId);
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<AppUserRecord> {
  const cached = userSyncCache.get(decoded.uid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  try {
    const gymId = await getOrCreateDefaultGym();
    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    let record: AppUserRecord;
    if (existingRows.length > 0) {
      record = existingRows[0];
    } else {
      // First real signed-in user in this gym becomes Owner Admin with full privileges
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(and(eq(users.gymId, gymId), sql`${users.uid} NOT LIKE 'demo-%' AND ${users.uid} NOT LIKE 'client-%'`));

      const isFirstOwner = count === 0;
      const email = decoded.email ?? `${decoded.uid}@member.local`;
      const fallbackName = email.split('@')[0].replace(/[._-]+/g, ' ');
      const fullName =
        decoded.name && decoded.name.trim().length > 0 ? decoded.name.trim() : fallbackName;
      const avatarUrl =
        decoded.picture ?? '/src/assets/images/coach_avatar_portrait_1798273400583.jpg';

      const [inserted] = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          fullName,
          role: isFirstOwner ? 'admin' : 'client',
          isOwner: isFirstOwner,
          gymId,
          avatarUrl,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email },
        })
        .returning();

      record = inserted;
    }

    userSyncCache.set(decoded.uid, { user: record, expiresAt: Date.now() + 15_000 });
    return record;
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Unable to load user profile right now.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  let token = '';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  }

  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const appUser = await syncFirebaseUser(decoded);
    req.appUser = appUser;
    if (appUser.gymId) {
      const matrix = await getRoleMatrixForGym(appUser.gymId);
      const roleKey = (appUser.role as UserRole) || 'client';
      req.permissions = appUser.isOwner
        ? [...DEFAULT_ROLE_MATRIX.admin]
        : matrix[roleKey] ?? DEFAULT_ROLE_MATRIX.client;
    } else {
      req.permissions = [];
    }
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
  }
};

export function requirePermission(permission: PermissionKey) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.appUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const perms = req.permissions ?? [];
    if (req.appUser.isOwner || perms.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({
      error: `Your role (${req.appUser.role}) does not have permission for this action (${permission}).`,
    });
  };
}
