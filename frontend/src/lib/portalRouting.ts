import type { RoleType, ViewType } from "@/types/voc";

export type GuideRoleId = "admin" | "review" | "analysis";
export type GuideSectionId = "top" | "roles" | "questions" | "help";

export type ParsedPortalLocation =
  | { kind: "root" }
  | { kind: "login" }
  | { kind: "workspace"; view: ViewType | null }
  | { kind: "guide"; section: GuideSectionId; guideRole: GuideRoleId | null };

const ALL_VIEWS: readonly ViewType[] = [
  "overview",
  "explorer",
  "themes",
  "review",
  "priority",
  "intake",
  "reports",
  "governance",
  "copilot",
  "live",
];

const ROLE_ALLOWED_VIEWS: Record<RoleType, readonly ViewType[]> = {
  administrator: ALL_VIEWS,
  reviewer: ALL_VIEWS,
  analyst: ["overview", "explorer", "themes", "priority", "reports", "copilot", "live"],
};

export function normalizeFrontendRole(raw?: string | null): RoleType | null {
  const r = String(raw || "").trim().toLowerCase();
  if (r === "admin" || r === "administrator") return "administrator";
  if (r === "reviewer") return "reviewer";
  if (r === "analyst") return "analyst";
  return null;
}

export function isValidView(v: string): v is ViewType {
  return (ALL_VIEWS as readonly string[]).includes(v);
}

export function getDefaultViewForRole(role: RoleType): ViewType {
  if (role === "reviewer") return "review";
  return "overview";
}

export function isViewAllowedForRole(role: RoleType, view: ViewType): boolean {
  return ROLE_ALLOWED_VIEWS[role].includes(view);
}

export function resolvePostAuthDestination(
  role: RoleType,
  requestedView?: ViewType | null,
): { view: ViewType; deniedRequested: boolean } {
  if (requestedView && isValidView(requestedView)) {
    if (isViewAllowedForRole(role, requestedView)) {
      return { view: requestedView, deniedRequested: false };
    }
    return { view: getDefaultViewForRole(role), deniedRequested: true };
  }
  return { view: getDefaultViewForRole(role), deniedRequested: false };
}

export function parsePortalLocation(rawHash: string): ParsedPortalLocation {
  const clean = String(rawHash || "").replace(/^#/, "").trim();
  if (!clean) return { kind: "root" };

  // Reject external URLs, protocol-relative paths, or javascript: payloads
  const lower = clean.toLowerCase();
  if (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("//") ||
    lower.startsWith("javascript:") ||
    lower.includes("://")
  ) {
    return { kind: "root" };
  }

  const normalized = clean.replace(/^\/+/, "");
  if (!normalized) return { kind: "root" };

  if (normalized === "login") return { kind: "login" };

  if (normalized === "workspace" || normalized.startsWith("workspace/")) {
    const sub = normalized.slice("workspace".length).replace(/^\/+/, "");
    return { kind: "workspace", view: isValidView(sub) ? sub : null };
  }

  if (normalized === "about" || normalized === "landing") {
    return { kind: "guide", section: "top", guideRole: null };
  }
  if (normalized === "guide" || normalized === "roles") {
    return { kind: "guide", section: "roles", guideRole: null };
  }
  if (normalized === "guide/admin" || normalized === "admin") {
    return { kind: "guide", section: "roles", guideRole: "admin" };
  }
  if (normalized === "guide/review" || normalized === "review") {
    return { kind: "guide", section: "roles", guideRole: "review" };
  }
  if (normalized === "guide/analysis" || normalized === "analysis") {
    return { kind: "guide", section: "roles", guideRole: "analysis" };
  }
  if (normalized === "guide/faq" || normalized === "help") {
    return { kind: "guide", section: "help", guideRole: null };
  }
  if (normalized === "questions") {
    return { kind: "guide", section: "questions", guideRole: null };
  }

  // Old public pages were removed; keep their links landing on the guide.
  if (normalized === "platform" || normalized === "features" || normalized === "technology") {
    return { kind: "guide", section: "top", guideRole: null };
  }

  return { kind: "root" };
}
