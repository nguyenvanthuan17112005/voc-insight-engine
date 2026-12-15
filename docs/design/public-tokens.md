# Public Site Design Tokens (`--pub-*`)

Public pages (`LandingPage`, `PlatformPage`, `FeaturesPage`, `TechnologyPage`, `AboutPage`, `LoginPage`) share the exact dashboard light & dark palette and typography, using `localStorage.getItem("voc-theme")` and `.dark` on `<html>`.

## 1. Color Palette (Light `:root` | Dark `.dark`)

| Token | Light (`:root`) | Dark (`.dark`) | Usage |
| --- | --- | --- | --- |
| `--pub-bg` | `#FAF9F6` | `#111318` | Page canvas |
| `--pub-surface` | `#FFFFFF` | `#1B1F27` | Cards, forms, white panels |
| `--pub-surface-2` | `#F1F5F9` | `#161A21` | Secondary panels, announcement bar, standards band |
| `--pub-border` | `#E2E8F0` | `#27272A` | 1px vertical rails, dividers, card borders |
| `--pub-text` | `#0F172A` | `#F4F4F5` | Headings, primary copy |
| `--pub-text-secondary` | `#475569` | `#A1A1AA` | Body descriptions, metadata |
| `--pub-text-muted` | `#64748B` | `#71717A` | Large two-tone display second half |
| `--pub-accent` | `#047857` | `#10B981` | Primary CTA fill, active links & tab bar |
| `--pub-accent-hover` | `#059669` | `#34D399` | Primary CTA hover |
| `--pub-accent-ink` | `#FFFFFF` | `#09090B` | Text on `--pub-accent` buttons |
| `--pub-accent-soft` | `#ECFDF5` | `rgba(16,185,129,0.12)` | Pill badge background |
| `--pub-positive` | `#059669` | `#34D399` | Positive sentiment indicator |
| `--pub-negative` | `#E11D48` | `#FB7185` | Negative sentiment indicator |
| `--pub-neutral` | `#64748B` | `#A1A1AA` | Neutral indicator |
| `--pub-priority` | `#D97706` | `#FBBF24` | Priority indicator |

## 2. Typography & Theme Sync

- **Display (`--font-display`, `font-display`)**: `Space Grotesk` (`@fontsource/space-grotesk`).
- **Body (`--font-sans`)**: `Inter` (`@fontsource/inter`).
- **Shared Theme**: `voc-theme` in `localStorage` (`"light"` | `"dark"`), defaulting to `prefers-color-scheme` when unset, applied inline in `index.html` before React renders, and toggled via `App.tsx`'s `toggleDarkTheme` with a 200ms transition (disabled under `prefers-reduced-motion`).
