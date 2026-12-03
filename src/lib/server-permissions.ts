import type { NextRequest } from "next/server";

import {
  isRolePermissionsSchemaMissingError,
  normalizeRolePermissionRows,
  resolvePermissionsForRoles,
  type RolePermissionRow,
} from "@/lib/permissions";
import { getMcpActorContext } from "@/lib/mcp/actor-context";
import { isMissingUserRolesColumnError } from "@/lib/profile-schema";
import { getUserRoles, isViewOnly } from "@/lib/roles";
import { createAdminClient, createAnonServerClient } from "@/lib/supabase/server";
import type { AppPermissionKey, ProfileRecord } from "@/lib/types";

type ActiveProfile = Pick<ProfileRecord, "id" | "role" | "user_roles" | "is_active">;

export type AuthenticatedRequestContext = {
  userId: string;
  profile: ActiveProfile;
  permissions: Set<AppPermissionKey>;
  rolePermissionRows: RolePermissionRow[];
  adminClient: ReturnType<typeof createAdminClient>;
};

type AuthFailure = {
  error: string;
  status: number;
};

function getBearerToken(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? "";
  return authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;
}

async function getRolePermissionRows(adminClient: ReturnType<typeof createAdminClient>) {
  const { data, error } = await adminClient
    .from("role_permissions")
    .select("role,permission_key,enabled");

  if (error) {
    if (isRolePermissionsSchemaMissingError(error)) {
      return [] as RolePermissionRow[];
    }
    throw new Error(error.message);
  }
  return normalizeRolePermissionRows(data ?? []);
}

async function loadActiveProfile(
  adminClient: ReturnType<typeof createAdminClient>,
  userId: string
) {
  let { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id,role,user_roles,is_active")
    .eq("id", userId)
    .eq("is_active", true)
    .maybeSingle();

  if (isMissingUserRolesColumnError(profileError)) {
    const fallback = await adminClient
      .from("profiles")
      .select("id,role,is_active")
      .eq("id", userId)
      .eq("is_active", true)
      .maybeSingle();
    profile = fallback.data as typeof profile;
    profileError = fallback.error;
  }

  if (profileError || !profile) {
    return null;
  }
  return profile as ActiveProfile;
}

export async function resolveActiveProfileContext(
  userId: string,
  adminClient: ReturnType<typeof createAdminClient> = createAdminClient()
): Promise<AuthenticatedRequestContext | null> {
  const profile = await loadActiveProfile(adminClient, userId);
  if (!profile) {
    return null;
  }

  const roles = getUserRoles(profile);
  const rolePermissionRows = await getRolePermissionRows(adminClient);
  const permissions = new Set(resolvePermissionsForRoles(roles, rolePermissionRows));

  return {
    userId,
    profile,
    permissions,
    rolePermissionRows,
    adminClient,
  };
}
// Routes where a view-only account edits nothing but its own settings; each
// one scopes the write to the caller and gates everything else by permission.
const VIEW_ONLY_SELF_SERVICE_PATHS = [
  "/api/users/profile",
  "/api/users/notification-preferences",
  "/api/users/integrations",
];

export function isViewOnlyRequestAllowed(method: string, pathname: string) {
  return (
    ["GET", "HEAD"].includes(method) || VIEW_ONLY_SELF_SERVICE_PATHS.includes(pathname)
  );
}

export async function authenticateRequest(
  request: NextRequest
): Promise<{ context: AuthenticatedRequestContext } | AuthFailure> {
  const mcpActorContext = getMcpActorContext();
  if (mcpActorContext) {
    return { context: mcpActorContext };
  }

  const token = getBearerToken(request);
  if (!token) {
    return { error: "Missing access token", status: 401 };
  }

  const anonClient = createAnonServerClient();
  const { data: userData, error: userError } = await anonClient.auth.getUser(token);
  if (userError || !userData.user) {
    return { error: "Invalid session", status: 401 };
  }

  // Tag this request's service-role writes with the signed-in user so
  // database history triggers can attribute them (see ACTOR_REQUEST_HEADER).
  const adminClient = createAdminClient({ actorUserId: userData.user.id });
  const context = await resolveActiveProfileContext(userData.user.id, adminClient);
  if (!context) {
    return { error: "Active profile not found", status: 403 };
  }
  // API routes write with the service role, which bypasses RLS, so read-only
  // accounts are stopped here for every route at once.
  if (
    isViewOnly(context.profile) &&
    !isViewOnlyRequestAllowed(request.method, request.nextUrl.pathname)
  ) {
    return { error: "This account is view-only.", status: 403 };
  }
  return { context };
}

export function hasPermission(
  context: AuthenticatedRequestContext,
  permissionKey: AppPermissionKey
) {
  return context.permissions.has(permissionKey);
}

export async function requirePermission(
  request: NextRequest,
  permissionKey: AppPermissionKey
): Promise<{ context: AuthenticatedRequestContext } | AuthFailure> {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return auth;
  }
  if (!hasPermission(auth.context, permissionKey)) {
    return { error: "Permission denied", status: 403 };
  }
  return auth;
}

