# Public Site Design Tokens (`--pub-*`)

Light editorial grid design tokens for the 6 public pages (`LandingPage`, `PlatformPage`, `FeaturesPage`, `TechnologyPage`, `AboutPage`, `LoginPage`) and `frontend/src/components/landing/*`, preserving the sanitized Vietnamese content from `b327784`.

## 1. Color Palette

| Token | Value | Usage |
| --- | --- | --- |
| `--pub-bg` | `#FFFFFF` | Primary page canvas |
| `--pub-surface` | `#FAFAFA` | Subtle card / container surface |
| `--pub-border` | `#E8E8EA` | 1px vertical rails, horizontal section dividers, card borders |
| `--pub-text` | `#1C1D1F` | Headings, primary copy, primary CTA fill |
| `--pub-text-secondary` | `#5A5D65` | Body descriptions, metadata (>= 4.5:1 AA on `#FFFFFF`/`#FAFAFA`) |
| `--pub-text-muted` | `#6E717A` / `#8A8D94` | Two-tone large display second half (`>= 3:1` for large text) |
| `--pub-accent` | `#3B5BDB` | Active links, sticky tab indicator, pill text |
| `--pub-accent-soft` | `#EEF2FF` | Pill badge fill |
| `--pub-dark-band` | `#0F0F10` | Top announcement bar and 5-column standards band |

## 2. Typography & Grid

- **Font**: `Inter` (`@fontsource/inter`, SIL OFL-1.1, `vietnamese` + `latin`), `tracking-[-0.02em]` on large headings (`56–64px` hero, `36–44px` sections).
- **Rails**: Continuous 1px vertical borders (`max-w-[1200px] border-x border-[#E8E8EA]`) + 1px horizontal section rules (`border-t border-[#E8E8EA]`).
- **Motion (`emil-design-eng`)**: `cubic-bezier(0.23, 1, 0.32, 1)`, 150–300ms transitions, 600ms safety fallback on scroll reveals, full disable under `prefers-reduced-motion`.
