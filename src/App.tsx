/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { SpeedInsights } from '@vercel/speed-insights/react';
import {
  AlertCircle,
  Calendar,
  ClipboardList,
  CreditCard,
  Globe,
  Inbox,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  PlaySquare,
  Plus,
  QrCode,
  Settings,
  Shield,
  Sparkles,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { auth, authFetch, getAuthToken, logOut } from './lib/firebase.ts';
import type {
  AssignmentDTO,
  AttendanceLogDTO,
  ClubLeadDTO,
  DashboardMetricsDTO,
  GymAdDTO,
  GymClassDTO,
  GymDTO,
  MembershipPlanDTO,
  PermissionKey,
  PortalMismatchError,
  RolePermissionMatrix,
  SubscriptionDTO,
  UserDTO,
  UserRole,
  VideoAssetDTO,
  WorkoutPlanDTO,
} from './shared/types.ts';
import { AccessRestrictedView } from './components/AccessRestrictedView.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { BrandMark } from './components/BrandMark.tsx';
import { PortalSelectorModal } from './components/PortalSelectorModal.tsx';
import { ToastBanner, type ToastItem } from './components/ToastBanner.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { VideoLibraryView } from './components/VideoLibraryView.tsx';
import { VideoPlayerModal } from './components/VideoPlayerModal.tsx';
import { VideoUploadModal } from './components/VideoUploadModal.tsx';
import { PlanBuilderModal, type PlanBuilderPayload } from './components/PlanBuilderModal.tsx';
import { PlansAndAssignView } from './components/PlansAndAssignView.tsx';
import { ClientPlayerView } from './components/ClientPlayerView.tsx';
import {
  CheckInView,
  ClassesView,
  ClientsView,
  MembershipsView,
} from './components/ClientsAndGymViews.tsx';
import { RolesView, type PermissionCatalogItem } from './components/RolesView.tsx';
import { PublicWebsiteView } from './components/PublicWebsiteView.tsx';
import { AdsManagerView } from './components/AdsManagerView.tsx';
import { LeadsView } from './components/LeadsView.tsx';
import { ClubSettingsView } from './components/ClubSettingsView.tsx';
import { AiPlanStudioView } from './components/AiPlanStudioView.tsx';

type NavTab =
  | 'dashboard'
  | 'videos'
  | 'plans'
  | 'ai_planner'
  | 'player'
  | 'clients'
  | 'memberships'
  | 'classes'
  | 'checkin'
  | 'ads'
  | 'leads'
  | 'roles'
  | 'settings';

const TAB_LABELS: Record<NavTab, string> = {
  dashboard: 'Overview',
  videos: 'Video Library',
  plans: 'Workout Plans',
  ai_planner: 'AI Plan Studio',
  player: 'Client Player',
  clients: 'Clients',
  memberships: 'Memberships',
  classes: 'Classes',
  checkin: 'QR Check-In',
  ads: 'Ads & Offers',
  leads: 'Trial Leads',
  roles: 'Roles & Access',
  settings: 'Club Settings',
};

const EMPTY_MATRIX: RolePermissionMatrix = {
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

async function readApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Non-JSON response
  }
  return `${fallback} (HTTP ${res.status})`;
}

function parsePortalRoute(
  pathname: string,
): { view: 'root' | 'login' | 'workspace'; portal: UserRole | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/client/login') return { view: 'login', portal: 'client' };
  if (clean === '/coach/login') return { view: 'login', portal: 'coach' };
  if (clean === '/admin/login') return { view: 'login', portal: 'admin' };
  if (clean === '/client') return { view: 'workspace', portal: 'client' };
  if (clean === '/coach') return { view: 'workspace', portal: 'coach' };
  if (clean === '/admin') return { view: 'workspace', portal: 'admin' };
  return { view: 'root', portal: null };
}

const ROLE_LABELS: Record<UserRole, string> = {
  client: 'Client',
  coach: 'Coach',
  admin: 'Admin',
};

export default function App() {
  const initialRoute =
    typeof window !== 'undefined'
      ? parsePortalRoute(window.location.pathname)
      : { view: 'root' as const, portal: null };

  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [selectedPortal, setSelectedPortal] = useState<UserRole>(initialRoute.portal ?? 'client');
  const [portalModalOpen, setPortalModalOpen] = useState(false);
  const [portalMismatchError, setPortalMismatchError] = useState<PortalMismatchError | null>(null);
  const [loginEmailHint, setLoginEmailHint] = useState('');
  const [verifyingPortal, setVerifyingPortal] = useState(false);
  const [portalVerified, setPortalVerified] = useState(false);
  const [restrictedPortal, setRestrictedPortal] = useState<UserRole | null>(null);
  const pendingTargetPortalRef = useRef<UserRole | null>(null);

  const [currentUser, setCurrentUser] = useState<UserDTO | null>(null);
  const [gym, setGym] = useState<GymDTO | null>(null);
  const [realPermissions, setRealPermissions] = useState<PermissionKey[]>([]);
  const [roleMatrix, setRoleMatrix] = useState<RolePermissionMatrix>(EMPTY_MATRIX);
  const [permissionCatalog, setPermissionCatalog] = useState<PermissionCatalogItem[]>([]);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);

  const [needsSeed, setNeedsSeed] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  const [metrics, setMetrics] = useState<DashboardMetricsDTO | null>(null);
  const [videos, setVideos] = useState<VideoAssetDTO[]>([]);
  const [plans, setPlans] = useState<WorkoutPlanDTO[]>([]);
  const [assignments, setAssignments] = useState<AssignmentDTO[]>([]);
  const [activeAssignment, setActiveAssignment] = useState<AssignmentDTO | null>(null);
  const [clients, setClients] = useState<UserDTO[]>([]);
  const [teamMembers, setTeamMembers] = useState<UserDTO[]>([]);
  const [membershipPlans, setMembershipPlans] = useState<MembershipPlanDTO[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionDTO[]>([]);
  const [classes, setClasses] = useState<GymClassDTO[]>([]);
  const [attendance, setAttendance] = useState<AttendanceLogDTO[]>([]);
  const [ads, setAds] = useState<GymAdDTO[]>([]);
  const [leads, setLeads] = useState<ClubLeadDTO[]>([]);
  const [publicGym, setPublicGym] = useState<GymDTO | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [publicWebsiteOpen, setPublicWebsiteOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const route = parsePortalRoute(window.location.pathname);
    if (route.view === 'login' || route.view === 'workspace') return false;
    const viewParam = new URLSearchParams(window.location.search).get('view');
    if (viewParam === 'website') return true;
    if (viewParam === 'login') return false;
    return true;
  });

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [reviewVideo, setReviewVideo] = useState<VideoAssetDTO | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<WorkoutPlanDTO | null>(null);
  const [aiDraftPlan, setAiDraftPlan] = useState<PlanBuilderPayload | null>(null);

  const [toast, setToast] = useState<ToastItem | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, tone, message });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 4200);
  }, []);

  // Single fast atomic workspace load (prevents connection pool storms)
  const loadWorkspaceData = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await authFetch('/api/bootstrap');
      if (!res.ok) {
        throw new Error(await readApiError(res, 'Unable to load workspace data'));
      }
      const data = await res.json();
      setCurrentUser(data.user);
      setGym(data.gym ?? null);
      if (data.gym) setPublicGym(data.gym);
      setRealPermissions(Array.isArray(data.permissions) ? data.permissions : []);
      if (data.roleMatrix) setRoleMatrix(data.roleMatrix);
      if (Array.isArray(data.permissionCatalog)) setPermissionCatalog(data.permissionCatalog);
      setNeedsSeed(Boolean(data.needsSeed));
      setMetrics(data.metrics ?? null);
      setVideos(data.videos ?? []);
      setPlans(data.plans ?? []);
      const nextAssignments: AssignmentDTO[] = data.assignments ?? [];
      setAssignments(nextAssignments);
      if (nextAssignments.length === 0) {
        setActiveAssignment(null);
      }
      setClients(data.clients ?? []);
      setTeamMembers(data.teamMembers ?? []);
      setMembershipPlans(data.membershipPlans ?? []);
      setSubscriptions(data.subscriptions ?? []);
      setClasses(data.classes ?? []);
      setAttendance(data.attendance ?? []);
      setAds(data.ads ?? []);
      setLeads(data.leads ?? []);
      setFetchError(null);
      setAuthError(null);

      // Apply default landing tab matching the verified registered account role
      const registeredRole: UserRole = data.user?.isOwner
        ? 'admin'
        : data.user?.role === 'admin' || data.user?.role === 'coach'
          ? data.user.role
          : 'client';
      const currentRoute =
        typeof window !== 'undefined'
          ? parsePortalRoute(window.location.pathname)
          : { view: 'root' as const, portal: null };

      if (currentRoute.view === 'workspace' && currentRoute.portal && currentRoute.portal !== registeredRole) {
        setRestrictedPortal(currentRoute.portal);
      } else {
        setRestrictedPortal(null);
        if (currentRoute.view !== 'workspace' && typeof window !== 'undefined') {
          window.history.replaceState({}, '', `/${registeredRole}`);
        }
      }

      if (registeredRole === 'client') {
        setPreviewRole(null);
        setActiveTab((prev) => (prev === 'classes' || prev === 'checkin' ? prev : 'player'));
      } else if (registeredRole === 'coach') {
        setPreviewRole((prev) => (prev === 'client' ? prev : null));
        setActiveTab((prev) => (prev === 'dashboard' ? 'plans' : prev));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch gym data.';
      setFetchError(msg);
      notify(msg, 'error');
    } finally {
      setLoadingData(false);
    }
  }, [notify]);

  const loadAssignmentDetail = useCallback(
    async (assignmentId: number) => {
      try {
        const res = await authFetch(`/api/assignments/${assignmentId}`);
        if (!res.ok) {
          throw new Error(await readApiError(res, 'Unable to load assigned workout'));
        }
        const data = await res.json();
        setActiveAssignment(data.assignment);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load workout.', 'error');
      }
    },
    [notify],
  );

  useEffect(() => {
    let active = true;
    const route =
      typeof window !== 'undefined'
        ? parsePortalRoute(window.location.pathname)
        : { view: 'root' as const, portal: null };
    const viewParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('view')
        : null;

    fetch('/api/public/config')
      .then(async (res) => (res.ok ? ((await res.json()) as { gym?: GymDTO }) : null))
      .then((payload) => {
        if (!active || !payload?.gym) return;
        setPublicGym(payload.gym);
        if (route.view === 'login' || route.view === 'workspace') {
          setPublicWebsiteOpen(false);
        } else if (viewParam === 'website') {
          setPublicWebsiteOpen(true);
        } else if (viewParam === 'login') {
          setPublicWebsiteOpen(false);
        } else {
          setPublicWebsiteOpen((payload.gym.defaultLanding ?? 'website') === 'website');
        }
      })
      .catch(() => {
        // Fallback keeps default state
      })
      .finally(() => {
        if (active) setConfigLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const route = parsePortalRoute(window.location.pathname);
      if (route.view === 'login' && route.portal) {
        setSelectedPortal(route.portal);
        setPublicWebsiteOpen(false);
      } else if (route.view === 'workspace' && route.portal) {
        setSelectedPortal(route.portal);
        setPublicWebsiteOpen(false);
        if (currentUser) {
          const registeredRole: UserRole = currentUser.isOwner
            ? 'admin'
            : currentUser.role === 'admin' || currentUser.role === 'coach'
              ? currentUser.role
              : 'client';
          setRestrictedPortal(route.portal !== registeredRole ? route.portal : null);
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentUser]);

  const navigateToPortalLogin = useCallback((role: UserRole, preserveEmail = '') => {
    setSelectedPortal(role);
    setPublicWebsiteOpen(false);
    setPortalModalOpen(false);
    if (preserveEmail) {
      setLoginEmailHint(preserveEmail);
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/${role}/login`);
    }
  }, []);

  const verifySelectedPortal = useCallback(
    async (targetPortal: UserRole, userEmail: string) => {
      setVerifyingPortal(true);
      setAuthError(null);
      try {
        const res = await authFetch('/api/auth/verify-portal', {
          method: 'POST',
          body: JSON.stringify({ targetPortal }),
        });

        if (res.status === 403) {
          const payload = (await res.json().catch(() => ({}))) as {
            code?: string;
            error?: string;
            registeredPortal?: UserRole;
            attemptedPortal?: UserRole;
            email?: string;
          };
          const registeredPortal: UserRole =
            payload.registeredPortal === 'admin' ||
            payload.registeredPortal === 'coach' ||
            payload.registeredPortal === 'client'
              ? payload.registeredPortal
              : 'client';
          const mismatch: PortalMismatchError = {
            code: 'REGISTERED_PORTAL_MISMATCH',
            message:
              payload.error ||
              `Access restricted: This account is registered as a ${ROLE_LABELS[registeredPortal]} and cannot sign in to the ${ROLE_LABELS[targetPortal]} Portal.`,
            attemptedPortal: targetPortal,
            registeredPortal,
            email: payload.email || userEmail,
          };
          setPortalMismatchError(mismatch);
          setLoginEmailHint(mismatch.email);
          setPortalVerified(false);
          setCurrentUser(null);
          setPreviewRole(null);
          setRestrictedPortal(null);
          setPublicWebsiteOpen(false);
          await logOut();
          return false;
        }

        if (!res.ok) {
          throw new Error(await readApiError(res, 'Unable to verify portal access'));
        }

        const verified = (await res.json()) as { registeredPortal?: UserRole };
        const role: UserRole = verified.registeredPortal ?? targetPortal;
        setPortalMismatchError(null);
        setRestrictedPortal(null);
        setPortalVerified(true);
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', `/${role}`);
        }
        notify(`Verified as ${ROLE_LABELS[role]} — ${ROLE_LABELS[role]} Portal.`);
        return true;
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to verify portal access.');
        setPortalVerified(false);
        await logOut();
        return false;
      } finally {
        setVerifyingPortal(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        const pendingPortal = pendingTargetPortalRef.current;
        if (pendingPortal) {
          pendingTargetPortalRef.current = null;
          setPublicWebsiteOpen(false);
          void verifySelectedPortal(pendingPortal, user.email ?? '').then((ok) => {
            if (ok) {
              void loadWorkspaceData();
            } else {
              setLoadingData(false);
            }
          });
        } else {
          // Existing session reload — authorize workspace against authoritative DB role
          setPortalVerified(true);
          setPublicWebsiteOpen(false);
          void loadWorkspaceData();
        }
      } else {
        setCurrentUser(null);
        setPreviewRole(null);
        setPortalVerified(false);
        setRestrictedPortal(null);
        setLoadingData(false);
      }
    });
    return () => unsub();
  }, [loadWorkspaceData, verifySelectedPortal]);

  useEffect(() => {
    if (activeTab === 'player' && assignments.length > 0 && !activeAssignment) {
      loadAssignmentDetail(assignments[0].id);
    }
  }, [activeTab, assignments, activeAssignment, loadAssignmentDetail]);

  // Effective view role: Admins/Owners can preview Coach/Client WITHOUT overwriting their DB role!
  const actualRole: UserRole = currentUser?.role ?? 'client';
  const effectiveRole: UserRole = previewRole ?? actualRole;
  const isOwnerOrAdmin = Boolean(currentUser?.isOwner) || actualRole === 'admin';

  const hasPerm = (perm: PermissionKey): boolean => {
    if (previewRole) {
      return (roleMatrix[previewRole] ?? []).includes(perm);
    }
    if (currentUser?.isOwner) return true;
    return realPermissions.includes(perm);
  };

  const canUploadVideos = hasPerm('upload_videos');
  const canManagePlans = hasPerm('manage_plans');
  const canManageClients = hasPerm('manage_clients');
  const canManageMemberships = hasPerm('manage_memberships');
  const canManageClasses = hasPerm('manage_classes');
  const canManageAds = hasPerm('manage_ads');
  const canManageRoles = Boolean(currentUser?.isOwner) || realPermissions.includes('manage_roles');

  const handleSeedStarterData = async () => {
    setSeeding(true);
    try {
      const res = await authFetch('/api/seed', { method: 'POST' });
      if (!res.ok) throw new Error(await readApiError(res, 'Unable to load starter data'));
      const data = await res.json();
      notify(data.message || 'Starter gym data loaded.');
      await loadWorkspaceData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to seed workspace.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handlePreviewRole = (role: UserRole) => {
    if (role === actualRole) {
      setPreviewRole(null);
    } else {
      setPreviewRole(role);
    }
    if (role === 'client') setActiveTab('player');
    else if (role === 'admin' && activeTab === 'player') setActiveTab('dashboard');
    notify(
      role === actualRole
        ? `Returned to your ${actualRole} workspace.`
        : `Previewing ${role} view. Your real account remains ${actualRole}.`,
    );
  };

  const handleUpdateRolePermission = async (role: UserRole, permissions: PermissionKey[]) => {
    const res = await authFetch('/api/roles/permissions', {
      method: 'PATCH',
      body: JSON.stringify({ role, permissions }),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Unable to update permissions');
      notify(msg, 'error');
      throw new Error(msg);
    }
    const data = await res.json();
    setRoleMatrix(data.roleMatrix);
    if (currentUser && !currentUser.isOwner && currentUser.role === role) {
      setRealPermissions(data.roleMatrix[role] ?? []);
    }
    notify(`Updated ${role} role privileges.`);
  };

  const handleUpdateMemberRole = async (userId: number, role: UserRole) => {
    const res = await authFetch(`/api/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Unable to update member role');
      notify(msg, 'error');
      throw new Error(msg);
    }
    notify(`Updated member role to ${role}.`);
    await loadWorkspaceData();
  };

  const handleInviteMember = async (payload: {
    fullName: string;
    email: string;
    role: UserRole;
    phone: string;
    trainingGoal: string;
  }) => {
    const res = await authFetch('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Unable to add member');
      notify(msg, 'error');
      throw new Error(msg);
    }
    notify(`Added ${payload.fullName} as ${payload.role}.`);
    await loadWorkspaceData();
  };

  const handleAttachVideoFile = async (videoId: number, file: File, durationSec: number) => {
    const token = await getAuthToken();
    const formData = new FormData();
    formData.append('video', file);
    formData.append('durationSec', String(durationSec));
    const res = await fetch(`/api/videos/${videoId}/attach-file`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!res.ok) {
      throw new Error(await readApiError(res, 'Unable to attach video file'));
    }
    const data = await res.json();
    const updated: VideoAssetDTO = data.video;
    setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    setReviewVideo(updated);
    if (activeAssignment) loadAssignmentDetail(activeAssignment.id);
    notify('Form demonstration video uploaded and linked.');
  };

  const handleDeleteVideo = async (videoId: number) => {
    const res = await authFetch(`/api/videos/${videoId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await readApiError(res, 'Unable to delete video'));
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    notify('Video removed from library.');
    loadWorkspaceData();
  };

  const handleEditPlan = async (planId: number) => {
    try {
      const res = await authFetch(`/api/plans/${planId}`);
      if (!res.ok) throw new Error(await readApiError(res, 'Unable to load plan details'));
      const data = await res.json();
      setEditingPlan(data.plan);
      setBuilderOpen(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to open plan.', 'error');
    }
  };

  const handleSavePlan = async (
    payload: PlanBuilderPayload,
    planId?: number,
  ): Promise<number | undefined> => {
    const res = await authFetch(planId ? `/api/plans/${planId}` : '/api/plans', {
      method: planId ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Unable to save workout plan');
      notify(msg, 'error');
      throw new Error(msg);
    }
    const saved = (await res.json().catch(() => ({}))) as { plan?: { id?: number } };
    notify(planId ? 'Workout plan updated.' : 'Workout plan saved.');
    setEditingPlan(null);
    setAiDraftPlan(null);
    await loadWorkspaceData();
    if (activeAssignment && planId === activeAssignment.planId) {
      loadAssignmentDetail(activeAssignment.id);
    }
    return saved?.plan?.id;
  };

  const handleDeletePlan = async (planId: number) => {
    const res = await authFetch(`/api/plans/${planId}`, { method: 'DELETE' });
    if (!res.ok) {
      notify(await readApiError(res, 'Unable to delete workout plan'), 'error');
      return;
    }
    notify('Workout plan deleted.');
    await loadWorkspaceData();
  };

  const handleAssignPlan = async (payload: {
    planId: number;
    clientIds: number[];
    startDate: string;
    welcomeNote: string;
  }) => {
    const res = await authFetch('/api/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Unable to assign workout plan');
      notify(msg, 'error');
      throw new Error(msg);
    }
    const data = await res.json();
    notify(`Assigned plan to ${data.count} client${data.count === 1 ? '' : 's'}.`);
    await loadWorkspaceData();
  };

  const handleLogSet = async (
    assignmentId: number,
    payload: {
      exerciseId: number;
      setNumber: number;
      completedReps: string;
      weightKg: string;
      clientNote: string;
    },
  ) => {
    const res = await authFetch(`/api/assignments/${assignmentId}/logs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      notify(await readApiError(res, 'Unable to log set'), 'error');
      return;
    }
    notify(`Logged set ${payload.setNumber}.`);
    await loadAssignmentDetail(assignmentId);
    loadWorkspaceData();
  };

  const handleDeleteLog = async (logId: number) => {
    const res = await authFetch(`/api/logs/${logId}`, { method: 'DELETE' });
    if (!res.ok) {
      notify(await readApiError(res, 'Unable to delete set log'), 'error');
      return;
    }
    if (activeAssignment) await loadAssignmentDetail(activeAssignment.id);
    loadWorkspaceData();
  };

  const handleAddClient = async (payload: {
    fullName: string;
    email: string;
    phone: string;
    trainingGoal: string;
    planId?: number;
  }) => {
    const res = await authFetch('/api/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Unable to add client');
      notify(msg, 'error');
      throw new Error(msg);
    }
    notify(`Added client ${payload.fullName}.`);
    await loadWorkspaceData();
  };

  const handleUpdateSubscription = async (
    subId: number,
    action: 'renew' | 'pause' | 'activate',
  ) => {
    const res = await authFetch(`/api/subscriptions/${subId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    if (!res.ok) {
      notify(await readApiError(res, 'Unable to update subscription'), 'error');
      return;
    }
    notify(
      action === 'renew'
        ? 'Membership extended by 30 days.'
        : action === 'pause'
          ? 'Membership paused.'
          : 'Membership resumed.',
    );
    await loadWorkspaceData();
  };

  const handleToggleBooking = async (classId: number) => {
    const res = await authFetch(`/api/classes/${classId}/toggle-booking`, { method: 'POST' });
    if (!res.ok) {
      notify(await readApiError(res, 'Unable to update class booking'), 'error');
      return;
    }
    const data = await res.json();
    notify(data.booked ? 'Spot reserved.' : 'Booking cancelled.');
    await loadWorkspaceData();
  };

  const handleCreateClass = async (payload: {
    title: string;
    category: string;
    room: string;
    dayLabel: string;
    timeLabel: string;
    durationMin: number;
    capacity: number;
  }) => {
    const res = await authFetch('/api/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      notify(await readApiError(res, 'Unable to create class'), 'error');
      return;
    }
    notify('Class added to schedule.');
    await loadWorkspaceData();
  };

  const handleCheckIn = async (token: string) => {
    const res = await authFetch('/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      notify(await readApiError(res, 'Unable to record check-in'), 'error');
      return;
    }
    notify('Check-in recorded.');
    await loadWorkspaceData();
  };

  if (!authReady || (!fbUser && !configLoaded)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm text-[#64748B]">Loading {publicGym?.name ?? 'JET FITNESS'}...</div>
      </div>
    );
  }

  if (publicWebsiteOpen) {
    return (
      <>
        <PublicWebsiteView
          isAuthenticated={Boolean(fbUser && portalVerified)}
          defaultLogoUrl={publicGym?.logoUrl ?? gym?.logoUrl}
          onExit={() => {
            if (fbUser && portalVerified) {
              setPublicWebsiteOpen(false);
            } else {
              setPortalModalOpen(true);
            }
          }}
        />
        <PortalSelectorModal
          open={portalModalOpen}
          gymName={publicGym?.name ?? gym?.name ?? 'JET FITNESS'}
          selectedPortal={selectedPortal}
          onSelect={(role) => {
            setPortalMismatchError(null);
            navigateToPortalLogin(role);
          }}
          onClose={() => setPortalModalOpen(false)}
        />
      </>
    );
  }

  if (!fbUser || !portalVerified) {
    return (
      <>
        <AuthGate
          errorMessage={authError}
          portalMismatchError={portalMismatchError}
          selectedPortal={selectedPortal}
          initialEmail={loginEmailHint}
          verifyingPortal={verifyingPortal}
          gymName={publicGym?.name ?? gym?.name ?? 'JET FITNESS'}
          logoUrl={publicGym?.logoUrl ?? gym?.logoUrl}
          onOpenWebsite={() => {
            setPublicWebsiteOpen(true);
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/');
            }
          }}
          onOpenPortalModal={() => setPortalModalOpen(true)}
          onSelectPortal={(role) => {
            setSelectedPortal(role);
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', `/${role}/login`);
            }
          }}
          onClearMismatch={() => setPortalMismatchError(null)}
          onSwitchToRegisteredPortal={(registeredPortal, email) => {
            setPortalMismatchError(null);
            navigateToPortalLogin(registeredPortal, email);
          }}
          onAuthAttemptStart={(targetPortal) => {
            pendingTargetPortalRef.current = targetPortal;
          }}
          onAuthAttemptCancel={() => {
            pendingTargetPortalRef.current = null;
          }}
        />
        <PortalSelectorModal
          open={portalModalOpen}
          gymName={publicGym?.name ?? gym?.name ?? 'JET FITNESS'}
          selectedPortal={selectedPortal}
          onSelect={(role) => {
            setPortalMismatchError(null);
            navigateToPortalLogin(role);
          }}
          onClose={() => setPortalModalOpen(false)}
        />
      </>
    );
  }

  // Wait for authoritative account role before showing workspace shell (prevents cross-portal flash)
  if (!currentUser && loadingData) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm text-[#64748B]">Verifying portal access...</div>
      </div>
    );
  }

  // Protected workspace route guard (blocks direct URL jumps to another portal)
  if (restrictedPortal && currentUser) {
    const registeredPortal: UserRole = currentUser.isOwner
      ? 'admin'
      : currentUser.role === 'admin' || currentUser.role === 'coach'
        ? currentUser.role
        : 'client';
    return (
      <AccessRestrictedView
        gymName={gym?.name ?? publicGym?.name ?? 'JET FITNESS'}
        logoUrl={gym?.logoUrl ?? publicGym?.logoUrl}
        attemptedPortal={restrictedPortal}
        registeredPortal={registeredPortal}
        userEmail={currentUser.email}
        onGoToRegisteredPortal={() => {
          setRestrictedPortal(null);
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', `/${registeredPortal}`);
          }
        }}
        onSignOut={() => {
          setRestrictedPortal(null);
          setPortalMismatchError(null);
          void logOut();
        }}
      />
    );
  }

  const clientPlayerAds = ads
    .filter((a) => a.status === 'active' && a.placement === 'client_player')
    .concat(ads.filter((a) => a.status === 'active' && a.placement !== 'client_player'))
    .slice(0, 2);

  const navGroups: Array<{
    label: string;
    items: Array<{
      id: NavTab | 'website';
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      visible: boolean;
    }>;
  }> = [
    {
      label: 'Training',
      items: [
        { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, visible: true },
        { id: 'videos', label: 'Video Library', icon: Video, visible: true },
        { id: 'plans', label: 'Workout Plans', icon: ClipboardList, visible: true },
        { id: 'ai_planner', label: 'AI Plan Studio', icon: Sparkles, visible: true },
        { id: 'player', label: 'Client Player', icon: PlaySquare, visible: true },
      ],
    },
    {
      label: 'Members & Ops',
      items: [
        { id: 'clients', label: 'Clients', icon: Users, visible: hasPerm('manage_clients') || hasPerm('view_analytics') },
        { id: 'memberships', label: 'Memberships', icon: CreditCard, visible: hasPerm('manage_memberships') || hasPerm('view_analytics') },
        { id: 'classes', label: 'Classes', icon: Calendar, visible: true },
        { id: 'checkin', label: 'QR Check-In', icon: QrCode, visible: true },
      ],
    },
    {
      label: 'Growth',
      items: [
        { id: 'leads', label: 'Trial Leads', icon: Inbox, visible: canManageClients || hasPerm('view_analytics') },
        { id: 'ads', label: 'Ads & Offers', icon: Megaphone, visible: canManageAds },
        { id: 'website', label: 'Public Website', icon: Globe, visible: true },
        { id: 'roles', label: 'Roles & Access', icon: Shield, visible: canManageRoles },
        { id: 'settings', label: 'Club Settings', icon: Settings, visible: canManageRoles },
      ],
    },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-[#E2E8F0]">
      <div className="overflow-y-auto">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2E8F0]">
          <BrandMark
            name={gym?.name ?? 'JET FITNESS'}
            logoUrl={gym?.logoUrl}
            size="sm"
          />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="p-3 space-y-5">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((i) => i.visible);
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label} className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
                  {group.label}
                </p>
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = item.id !== 'website' && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'website') {
                          setPublicWebsiteOpen(true);
                        } else {
                          setActiveTab(item.id);
                        }
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#F1F5F9] text-[#0F172A] font-medium'
                          : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active || item.id === 'website' ? 'text-[#16A34A]' : 'text-[#64748B]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Visually Separated Preview Switcher + Account Footer */}
      <div className="p-3.5 border-t border-[#E2E8F0] space-y-3 bg-[#FFFFFF]">
        {isOwnerOrAdmin && (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <p className="text-[11px] font-medium text-[#475569]">Preview view as</p>
              <button
                type="button"
                onClick={() => {
                  setPreviewRole(null);
                  setActiveTab('roles');
                  setMobileMenuOpen(false);
                }}
                className="text-[11px] font-medium text-[#16A34A] hover:underline cursor-pointer"
              >
                Manage roles
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#E2E8F0]/60">
              {(['coach', 'client', 'admin'] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => handlePreviewRole(role)}
                  className={`rounded-md py-1 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveRole === role
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
            {previewRole && (
              <p className="mt-1.5 px-0.5 text-[10px] text-[#D97706]">
                Previewing {previewRole} · Account stays {actualRole}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.fullName}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover shrink-0 bg-[#F1F5F9]"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-[#F1F5F9] text-[#475569] flex items-center justify-center text-xs font-semibold shrink-0">
                {(currentUser?.fullName || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0F172A] truncate">
                {currentUser?.fullName ?? fbUser.displayName ?? 'Member'}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">
                {gym?.name ?? 'Gym Workspace'} · <span className="capitalize">{actualRole}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer shrink-0"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex overflow-x-clip">
      <aside className="hidden lg:block lg:w-[248px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {SidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-black/40"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside className="w-[272px] max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 sm:h-16 sticky top-0 z-30 bg-white border-b border-[#E2E8F0] px-3 sm:px-5 md:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-xs sm:text-sm text-[#64748B] truncate whitespace-nowrap">
              <span className="hidden sm:inline text-[#0F172A] font-medium">
                {gym?.name ?? 'JET FITNESS'}
              </span>
              <span className="hidden sm:inline mx-2 text-[#CBD5E1]">/</span>
              <span className="text-[#0F172A] sm:text-[#64748B] font-medium sm:font-normal">
                {TAB_LABELS[activeTab]}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canUploadVideos && (
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                aria-label="Upload Video"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-2.5 sm:px-3.5 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Upload Video</span>
              </button>
            )}
            {canManagePlans && (
              <button
                type="button"
                onClick={() => {
                  setEditingPlan(null);
                  setAiDraftPlan(null);
                  setBuilderOpen(true);
                }}
                aria-label="New Plan"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden min-[390px]:inline">New Plan</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-3 py-4 sm:p-6 md:p-8 max-w-[1400px] w-full mx-auto space-y-5">
          {fetchError && (
            <div className="rounded-lg border border-red-200 bg-white px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#991B1B]">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                <span>{fetchError}</span>
              </div>
              <button
                type="button"
                onClick={loadWorkspaceData}
                className="rounded-md border border-red-200 px-2.5 py-1 font-medium hover:bg-red-50 cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              metrics={metrics}
              videos={videos}
              plans={plans}
              assignments={assignments}
              subscriptions={subscriptions}
              attendance={attendance}
              clientCount={clients.length}
              currency={gym?.currency}
              loading={loadingData}
              needsSeed={needsSeed}
              seeding={seeding}
              canEdit={canManagePlans || canUploadVideos}
              onInitializeStarterData={handleSeedStarterData}
              onOpenUpload={() => setUploadOpen(true)}
              onOpenNewPlan={() => {
                setEditingPlan(null);
                setBuilderOpen(true);
              }}
              onSelectVideo={(video) => setReviewVideo(video)}
              onOpenAssignment={(id) => {
                loadAssignmentDetail(id);
                setActiveTab('player');
              }}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'videos' && (
            <VideoLibraryView
              videos={videos}
              loading={loadingData}
              canEdit={canUploadVideos}
              onOpenUpload={() => setUploadOpen(true)}
              onSelectVideo={(video) => setReviewVideo(video)}
            />
          )}

          {activeTab === 'plans' && (
            <PlansAndAssignView
              plans={plans}
              clients={clients}
              loading={loadingData}
              canEdit={canManagePlans}
              onNewPlan={() => {
                setEditingPlan(null);
                setAiDraftPlan(null);
                setBuilderOpen(true);
              }}
              onOpenAiPlanner={() => setActiveTab('ai_planner')}
              onEditPlan={handleEditPlan}
              onDeletePlan={handleDeletePlan}
              onAssignPlan={handleAssignPlan}
            />
          )}

          {activeTab === 'ai_planner' && (
            <AiPlanStudioView
              clients={clients}
              videos={videos}
              canManagePlans={canManagePlans}
              onOpenInBuilder={(draft) => {
                setEditingPlan(null);
                setAiDraftPlan(draft);
                setBuilderOpen(true);
              }}
              onSavePlan={async (payload) => {
                const newId = await handleSavePlan(payload);
                setActiveTab('plans');
                return newId;
              }}
              onSaveAndAssign={async (payload, clientId) => {
                const newId = await handleSavePlan(payload);
                if (newId) {
                  await handleAssignPlan({
                    planId: newId,
                    clientIds: [clientId],
                    startDate: new Date().toISOString().slice(0, 10),
                    welcomeNote: 'AI-prepared program tailored to your body composition and goals.',
                  });
                }
                setActiveTab('plans');
              }}
              onNotify={(text, tone) => notify(text, tone)}
            />
          )}

          {activeTab === 'player' && (
            <ClientPlayerView
              assignments={assignments}
              activeAssignment={activeAssignment}
              loading={loadingData}
              canAttachVideo={canUploadVideos}
              partnerAds={clientPlayerAds}
              onOpenWebsite={() => setPublicWebsiteOpen(true)}
              onSelectAssignment={(id) => loadAssignmentDetail(id)}
              onLogSet={handleLogSet}
              onDeleteLog={handleDeleteLog}
              onOpenUploadForExercise={() => setUploadOpen(true)}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsView
              clients={clients}
              membershipPlans={membershipPlans}
              currency={gym?.currency}
              canEdit={canManageClients}
              onAddClient={handleAddClient}
              onOpenPlans={() => setActiveTab('plans')}
            />
          )}

          {activeTab === 'memberships' && (
            <MembershipsView
              plans={membershipPlans}
              subscriptions={subscriptions}
              currency={gym?.currency}
              canEdit={canManageMemberships}
              onUpdateSubscription={handleUpdateSubscription}
            />
          )}

          {activeTab === 'classes' && (
            <ClassesView
              classes={classes}
              canEdit={canManageClasses}
              onToggleBooking={handleToggleBooking}
              onCreateClass={handleCreateClass}
            />
          )}

          {activeTab === 'checkin' && currentUser && (
            <CheckInView
              currentUser={currentUser}
              gymName={gym?.name ?? 'JET FITNESS'}
              logs={attendance}
              onCheckIn={handleCheckIn}
            />
          )}

          {activeTab === 'ads' && (
            <AdsManagerView
              ads={ads}
              onRefresh={loadWorkspaceData}
              onOpenWebsite={() => setPublicWebsiteOpen(true)}
              onNotify={(kind, text) => notify(text, kind)}
            />
          )}

          {activeTab === 'leads' && (
            <LeadsView
              leads={leads}
              onRefresh={loadWorkspaceData}
              onNotify={(text, tone) => notify(text, tone)}
            />
          )}

          {activeTab === 'roles' && currentUser && (
            <RolesView
              currentUser={currentUser}
              teamMembers={teamMembers}
              roleMatrix={roleMatrix}
              permissionCatalog={permissionCatalog}
              canManageRoles={canManageRoles}
              onUpdateRolePermission={handleUpdateRolePermission}
              onUpdateMemberRole={handleUpdateMemberRole}
              onInviteMember={handleInviteMember}
            />
          )}

          {activeTab === 'settings' && (
            <ClubSettingsView
              gym={gym}
              onUpdated={(updatedGym) => {
                setGym(updatedGym);
                setPublicGym(updatedGym);
              }}
              onOpenWebsite={() => setPublicWebsiteOpen(true)}
              onNotify={(text, tone) => notify(text, tone)}
            />
          )}
        </main>
      </div>

      <VideoUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={(video) => {
          setVideos((prev) => [video, ...prev]);
          notify(
            video.streamUrl
              ? 'Workout form video uploaded to library.'
              : 'Form guide saved. You can attach a video clip anytime.',
          );
          loadWorkspaceData();
        }}
      />

      <VideoPlayerModal
        video={reviewVideo}
        canEdit={canUploadVideos}
        onClose={() => setReviewVideo(null)}
        onAttachFile={handleAttachVideoFile}
        onDelete={handleDeleteVideo}
      />

      <PlanBuilderModal
        open={builderOpen}
        editingPlan={editingPlan}
        initialDraft={aiDraftPlan}
        videos={videos}
        onClose={() => {
          setBuilderOpen(false);
          setEditingPlan(null);
          setAiDraftPlan(null);
        }}
        onSave={async (payload, planId) => {
          await handleSavePlan(payload, planId);
        }}
        onQuickUploadVideo={() => setUploadOpen(true)}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      <SpeedInsights />
    </div>
  );
}
