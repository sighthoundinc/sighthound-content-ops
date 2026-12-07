import { ALL_PERMISSION_KEYS, resolvePermissionsForRoles } from "@/lib/permissions";
import { isViewOnly } from "@/lib/roles";
import { isViewOnlyRequestAllowed } from "@/lib/server-permissions";

jest.mock("@/lib/supabase/server", () => ({}));

describe("viewer role", () => {
  it("resolves to view_* permissions only, even with stray role_permissions rows", () => {
    const resolved = resolvePermissionsForRoles(["viewer"], [
      // A row like this must be ignored: viewer is not a managed role.
      { role: "viewer", permission_key: "create_blog", enabled: true },
    ]);
    expect(resolved.length).toBeGreaterThan(0);
    expect(resolved.every((key) => key.startsWith("view_"))).toBe(true);
    expect(resolved.length).toBeLessThan(ALL_PERMISSION_KEYS.length);
  });

  it("is view-only only when viewer is the sole role", () => {
    expect(isViewOnly({ role: "viewer", user_roles: ["viewer"] })).toBe(true);
    expect(isViewOnly({ role: "viewer", user_roles: null })).toBe(true);
    expect(isViewOnly({ role: "writer", user_roles: ["writer", "viewer"] })).toBe(false);
    expect(isViewOnly({ role: "admin", user_roles: ["admin"] })).toBe(false);
    expect(isViewOnly(null)).toBe(false);
  });
});

describe("viewer exclusivity", () => {
  it("rejects viewer combined with any other role", () => {
    const { isValidRoleSet } = jest.requireActual("@/lib/roles");
    expect(isValidRoleSet(["viewer"])).toBe(true);
    expect(isValidRoleSet(["writer", "publisher"])).toBe(true);
    expect(isValidRoleSet(["viewer", "writer"])).toBe(false);
    expect(isValidRoleSet(["admin", "viewer"])).toBe(false);
  });
});

describe("view-only requests", () => {
  it("allows reads and own-settings saves, nothing else", () => {
    expect(isViewOnlyRequestAllowed("GET", "/api/blogs")).toBe(true);
    expect(isViewOnlyRequestAllowed("PATCH", "/api/users/profile")).toBe(true);
    expect(isViewOnlyRequestAllowed("PATCH", "/api/users/notification-preferences")).toBe(true);
    expect(isViewOnlyRequestAllowed("POST", "/api/blogs")).toBe(false);
    expect(isViewOnlyRequestAllowed("POST", "/api/blogs/abc/transition")).toBe(false);
    expect(isViewOnlyRequestAllowed("DELETE", "/api/users/profile/x")).toBe(false);
  });
});

describe("reviewer picker eligibility", () => {
  it("offers editors and admins, never writers or inactive accounts", () => {
    const { canReviewSocialPosts } = jest.requireActual("@/lib/permissions");
    const user = (role: string, is_active = true) => ({ role, user_roles: [role], is_active });
    expect(canReviewSocialPosts(user("editor"), [])).toBe(true);
    expect(canReviewSocialPosts(user("admin"), [])).toBe(true);
    expect(canReviewSocialPosts(user("writer"), [])).toBe(false);
    expect(canReviewSocialPosts(user("editor", false), [])).toBe(false);
  });
});
