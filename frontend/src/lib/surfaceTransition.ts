import { flushSync } from "react-dom";

export type SurfaceTransitionKind = "to-login" | "to-home";

interface ViewTransitionHandle {
  ready?: Promise<void>;
  updateCallbackDone?: Promise<void>;
  finished?: Promise<void>;
  skipTransition?: () => void;
}

let activeTransition: ViewTransitionHandle | null = null;
let transitionSeq = 0;

/**
 * Safely cancels any in-flight View Transition and clears the root marker
 * so rapid clicks, Back/Forward, or direct hash jumps never get stuck.
 */
export function cancelActiveSurfaceTransition(): void {
  transitionSeq += 1;
  try {
    activeTransition?.skipTransition?.();
  } catch {
    // ignore if browser already finalized the transition
  }
  activeTransition = null;
  if (typeof document !== "undefined") {
    delete document.documentElement.dataset.vocTransition;
  }
}

/**
 * Coordinates Homepage <-> Login transitions using the View Transitions API
 * when available and reduced-motion is off, falling back to immediate swap.
 */
export function runSurfaceTransition(
  kind: SurfaceTransitionKind,
  applyState: () => void,
): { usedViewTransition: boolean } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    applyState();
    return { usedViewTransition: false };
  }

  const prefersReduced =
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const startVT = (
    document as Document & {
      startViewTransition?: (cb: () => void) => ViewTransitionHandle;
    }
  ).startViewTransition;

  if (prefersReduced || typeof startVT !== "function") {
    cancelActiveSurfaceTransition();
    applyState();
    return { usedViewTransition: false };
  }

  cancelActiveSurfaceTransition();
  const seq = ++transitionSeq;
  document.documentElement.dataset.vocTransition = kind;

  try {
    const vt = startVT.call(document, () => {
      flushSync(applyState);
    });
    activeTransition = vt;
    vt.ready?.catch(() => {});
    vt.updateCallbackDone?.catch(() => {});
    vt.finished
      ?.catch(() => {
        // skipTransition() or superseded navigation rejects finished; safe to ignore
      })
      .finally(() => {
        if (transitionSeq === seq) {
          activeTransition = null;
          delete document.documentElement.dataset.vocTransition;
        }
      });
    return { usedViewTransition: true };
  } catch {
    cancelActiveSurfaceTransition();
    applyState();
    return { usedViewTransition: false };
  }
}
