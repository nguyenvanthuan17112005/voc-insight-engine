# AGENTS.md — SongNhat VoC Insight Engine (AI-12)

## Architecture Boundaries
- **Backend (`rust_dashboard/`), PostgreSQL (`db/migrations/`), and Python AI Core (`src/voc/`, `5_layer_core/`, `src/voc_app/`, `src/voc_ai_bridge/`)**: Locked architecture. Do not alter API contracts, DB schema, or AI Core logic during frontend remaster tasks.
- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Apache ECharts. Communicates exclusively via `/api/*` (`src/lib/api.ts`).

## Two Distinct Frontend Areas
1. **Public Website (`LandingPage.tsx`, `LoginPage.tsx`)**:
   - Aesthetic: Dark Editorial + Digital Brutalism + Industrial Intelligence (inspired by `ascii-magic.com`).
   - **`ascii-magic-art` (MIT)**: Use ONLY in Hero Section (`AsciiHeroCanvas`), `/TECHNOLOGY` diagram, and `LoginPage`. NEVER use in data tables, Staff Review, or Reports.
   - **`lenis` (MIT)**: Use ONLY on `LandingPage` for smooth scrolling; always destroy on unmount and disable when `prefers-reduced-motion: reduce`.
   - **`motion` (MIT)**: Wrap root with `<MotionConfig reducedMotion="user">` in `App.tsx` for transitions and subtle section reveals.
2. **Intelligence Workspace (`views/OverviewView.tsx`, `ExplorerView.tsx`, `ReviewView.tsx`, `ReportsView.tsx`, `CopilotView.tsx`, etc.)**:
   - Aesthetic: Industrial Editorial Analytics Workspace (Light & Dark Mode), prioritizing staff speed, legibility, tabular numerals, and evidence grounding (`INS-02`, `INS-08`).
   - Do NOT enable Lenis smooth scroll or decorative ASCII art inside tables/reports.

## Tooling & Skills Selection
- **Code navigation & refactoring**: Use `serena` for symbol-level exploration; `context7` for up-to-date React/Motion/Lenis/ECharts docs; `graphify` for dependency mapping.
- **UI/UX craft & modern web standards**: Follow `ui-ux-pro-max` skill and `GoogleChrome/modern-web-guidance` Baseline practices (semantic HTML, `prefers-reduced-motion`, zero layout shift).
- **Verification**: Use `playwright` and `chrome-devtools` for E2E flows, Light/Dark mode, responsive checks, and console/network error verification.
