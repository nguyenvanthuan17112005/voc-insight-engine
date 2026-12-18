import { useEffect } from "react";
import { useReducedMotion } from "motion/react";
import {
  PublicFooter,
  PublicHeader,
  type GuideNavTarget,
  type PublicRoute,
} from "@/components/landing/PublicNav";
import { GuideSections, type GuideRole } from "@/components/songnhat/GuideSections";
import type { GuideRoleId, GuideSectionId } from "@/lib/portalRouting";

const GUIDE_ROLE_MAP: Record<GuideRoleId, GuideRole> = {
  admin: "administrator",
  review: "reviewer",
  analysis: "analyst",
};

export function LandingPage({
  dark,
  isAuthenticated = false,
  activeGuideRole = "admin",
  onSelectGuideRole: _onSelectGuideRole,
  scrollTarget = null,
  onClearScrollTarget,
  onToggleDark,
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: {
  dark?: boolean;
  isAuthenticated?: boolean;
  activeGuideRole?: GuideRoleId;
  onSelectGuideRole?: (role: GuideRoleId) => void;
  scrollTarget?: GuideSectionId | null;
  onClearScrollTarget?: () => void;
  onToggleDark?: () => void;
  onNavigate: (r: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}) {
  const reduced = Boolean(useReducedMotion());
  const mappedRole = GUIDE_ROLE_MAP[activeGuideRole] ?? "administrator";
  const hasExplicitRoleHash =
    typeof window !== "undefined" &&
    /^#?guide\/(admin|review|analysis)\b/i.test(window.location.hash);
  const highlightedRole = isAuthenticated || hasExplicitRoleHash ? mappedRole : null;

  const scrollToSection = (section: GuideNavTarget) => {
    if (section === "top") {
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      return;
    }
    const el = document.getElementById(section);
    if (el) {
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
  };

  useEffect(() => {
    if (!scrollTarget) return;
    if (scrollTarget === "top") {
      window.scrollTo({ top: 0, behavior: "auto" });
      onClearScrollTarget?.();
      return;
    }
    const isNarrow = typeof window !== "undefined" && window.innerWidth <= 900;
    const targetId =
      scrollTarget === "roles" && isNarrow ? `snv-${mappedRole}` : scrollTarget;
    let cancelled = false;
    let attempts = 0;

    const tryJump = () => {
      if (cancelled) return;
      const el = document.getElementById(targetId) || document.getElementById(scrollTarget);
      if (el) {
        el.scrollIntoView({ behavior: "auto", block: "start" });
        onClearScrollTarget?.();
        return;
      }
      if (attempts < 10) {
        attempts += 1;
        window.setTimeout(tryJump, 40);
      } else {
        onClearScrollTarget?.();
      }
    };

    const rafId = window.requestAnimationFrame(tryJump);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [scrollTarget, mappedRole, onClearScrollTarget]);

  return (
    <div className="pub-theme-root min-h-screen overflow-x-clip bg-[var(--pub-bg)] text-[var(--pub-text)] selection:bg-[var(--pub-accent-soft)] selection:text-[var(--pub-accent)]">
      <PublicHeader
        active="landing"
        dark={dark}
        isAuthenticated={isAuthenticated}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onScrollSection={scrollToSection}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        <GuideSections
          theme={dark ? "dark" : "light"}
          signedIn={isAuthenticated}
          activeRole={highlightedRole}
          onEnter={isAuthenticated ? onEnterWorkspace : onOpenLogin}
        />
      </main>

      <PublicFooter
        active="landing"
        dark={dark}
        isAuthenticated={isAuthenticated}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onScrollSection={scrollToSection}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
