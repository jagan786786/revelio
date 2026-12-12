<div align="center">

# FairQuote

**Is your car quote fair? Find out in 30 seconds.**

Check a dealer's on-road quote line by line, see what you must pay by law, what's negotiable,
and what you can refuse, then compare showroom-level prices that aggregators don't show.

[![CI](https://github.com/jagan786786/revelio/actions/workflows/ci.yml/badge.svg)](https://github.com/jagan786786/revelio/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)

![FairQuote home page](docs/screenshots/home.jpg)

</div>

> [!NOTE]
> This is a demo build for **Hyderabad, Telangana**. Every car, price, showroom and quote comes
> from mock data in [`client/src/services/fairquote/mock-data.ts`](client/src/services/fairquote/mock-data.ts).

## Table of contents

- [Why FairQuote](#why-fairquote)
- [Features](#features)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Design](#design)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [How prices are calculated](#how-prices-are-calculated)
- [Testing and CI](#testing-and-ci)
- [Deployment](#deployment)
- [Roadmap](#roadmap)
- [Contributing](#contributing)

## Why FairQuote

New-car buyers, especially first-time buyers, get a single "on-road price" from the showroom
with charges bundled in: inflated insurance, accessory packages they never chose, and "handling"
fees that aren't required by law. Aggregators like CarWale and CarDekho show city-level prices,
not what **each showroom** actually charges.

FairQuote splits every quote into three buckets:

| Bucket         | Examples                                                | What it means                 |
| -------------- | ------------------------------------------------------- | ----------------------------- |
| **Fixed**      | Ex-showroom, road tax, registration, TCS, hypothecation | Same at every showroom        |
| **Fair range** | Insurance                                               | Market price: shop around     |
| **Optional**   | Accessories, handling/logistics, extended warranty      | You can refuse it; fair is ₹0 |

## Features

| Route               | Feature               | What it does                                                                                          |
| ------------------- | --------------------- | ----------------------------------------------------------------------------------------------------- |
| `/`                 | Home                  | Entry points to upload a quote or calculate a fair price                                              |
| `/quote-checker`    | **Quote checker**     | Upload (drag and drop) → review and edit extracted lines → dealer-vs-fair table with total overcharge |
| `/calculator`       | Fair price calculator | Fair on-road range by variant, pincode, owner type and cash/loan, with a validated form               |
| `/compare`          | Showroom comparison   | Nearby showrooms sorted by price, list or map view, verified vs estimated labels, price history       |
| `/negotiation-pack` | Negotiation pack      | Script and summary built from **your** checked quote; print, save as PDF, or share on WhatsApp        |
| `/profile`          | Profile               | Phone and OTP sign-in (demo) and community contributions                                              |
| `/how-we-calculate` | How we calculate      | The three buckets, label meanings and data sources                                                    |

Across the app:

- Mobile-first layout with a bottom tab bar
- Loading skeletons, empty and error states with retry, and toast feedback
- Accessible markup: semantic tables, radio groups, skip link, `aria-*` states, reduced-motion support
- Per-page metadata and a static prerender of every route

## Screenshots

| Quote result                                         | Fair price calculator                                      |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| ![Quote result](docs/screenshots/quote-result.png)   | ![Calculator](docs/screenshots/calculator.png)             |
| **Showroom comparison**                              | **Negotiation pack**                                       |
| ![Showroom comparison](docs/screenshots/compare.png) | ![Negotiation pack](docs/screenshots/negotiation-pack.png) |

<p align="center">
  <img src="docs/screenshots/mobile-quote-result.png" alt="Quote result on mobile" width="260" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-home.png" alt="Marked-up proforma hero on mobile" width="260" />
</p>

## Tech stack

| Area          | Choice                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Framework     | [Next.js 16](https://nextjs.org) (App Router, static prerendering)                                |
| UI            | React 19, [Tailwind CSS v4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com) on Radix |
| Forms         | [react-hook-form](https://react-hook-form.com) + [zod](https://zod.dev)                           |
| Icons & fonts | [lucide-react](https://lucide.dev), Archivo and Kalam (self-hosted via Fontsource)                |
| Feedback      | [Sonner](https://sonner.emilkowal.ski) toasts                                                     |
| Language      | TypeScript (strict)                                                                               |
| Testing       | [Vitest](https://vitest.dev) + [Testing Library](https://testing-library.com)                     |
| Tooling       | ESLint, Prettier, GitHub Actions, npm (Bun also supported)                                        |

## Design

The visual language is **the marked-up proforma**: FairQuote reads a dealer's quote the way a
sharp friend would with a pen.

| Mark                          | Meaning                  | In code                              |
| ----------------------------- | ------------------------ | ------------------------------------ |
| Red-pen strike (`#C42634`)    | Overcharged, question it | `<Struck>` in `components/shared`    |
| Highlighter (`#FFE36E`)       | The fair amount          | `<FairMark>` / `mark-fair` utility   |
| Stamp green (`#13774F`)       | Fixed or verified        | `success` tokens, `BEST PRICE` stamp |
| Number-plate blue (`#1F4FD1`) | Every action             | `primary` token                      |

Type is **Archivo**, whose variable width axis makes headlines wide like road signage
(`font-display`), plus **Kalam**, an Indian handwriting face, for pen notes (`font-hand`).
Tokens live in [`client/src/app/globals.css`](client/src/app/globals.css). The home hero's pen-and-stamp sequence
is the only non-interactive animation, and it is skipped under `prefers-reduced-motion`.

## Getting started

**Prerequisites:** [Node.js](https://nodejs.org) 20.9+ (see [`.nvmrc`](.nvmrc)). npm comes with Node; [Bun](https://bun.sh) also works.

```sh
git clone https://github.com/jagan786786/revelio.git
cd revelio/client
npm install
npm run dev
```

Using Bun instead? `bun install && bun run dev` works too. Bun reads `package-lock.json`, so both
package managers install the same versions.

Open [http://localhost:3000](http://localhost:3000). No environment variables or API keys are needed: the app runs entirely on mock data.

> [!TIP]
> `package-lock.json` is the single lockfile. Use `npm ci` for clean, reproducible installs (this is
> what CI runs).

## Scripts

| Command                | Description                                           |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Start the development server                          |
| `npm run build`        | Production build (every route is prerendered)         |
| `npm run start`        | Serve the production build                            |
| `npm run check`        | **Typecheck + lint + tests**: run before every commit |
| `npm run typecheck`    | Generate Next.js types, then `tsc --noEmit`           |
| `npm run lint`         | ESLint (with Prettier rules)                          |
| `npm run format`       | Format the codebase with Prettier                     |
| `npm run format:check` | Check formatting without writing                      |
| `npm run test`         | Run the test suite once                               |
| `npm run test:watch`   | Run tests in watch mode                               |

## Project structure

The repository is a monorepo. The Next.js frontend lives in `client/`; a backend will get its own
top-level folder next to it.

```
revelio/
├── client/        # Next.js frontend (this app) - all npm commands run here
├── docs/          # Screenshots used by this README
├── .github/       # CI workflow
└── README.md
```

Inside `client/`:

```
src/
├── app/                        # Routing only: layout, pages, metadata, error and 404
│   ├── layout.tsx              # Header, main, footer, mobile nav, providers
│   └── <route>/page.tsx        # Thin wrapper: metadata + renders a feature page
│
├── features/                   # One folder per product area
│   ├── home/
│   ├── quote-checker/
│   │   ├── quote-checker-page.tsx        # State machine: upload → review → result
│   │   └── components/                   # Upload, review, comparison table, summary…
│   ├── calculator/                       # Page, form, zod schema, breakdown
│   ├── compare/                          # Page, filters, ranked showroom rows, map
│   ├── negotiation-pack/                 # Page, pack document, build-pack logic
│   ├── profile/
│   └── how-we-calculate/
│
├── components/
│   ├── ui/                     # shadcn/ui primitives (button, card, select, form, …)
│   ├── shared/                 # Reusable app components (PageHeader, Stat, SourceNote,
│   │                           #   ChargeBucketBadge, SegmentedControl, EmptyState, …)
│   └── layout/                 # SiteHeader, MobileNav, SiteFooter, Logo
│
├── services/fairquote/         # Data layer: the only code that knows where data comes from
│   ├── types.ts                # Domain types (PriceLine, FairPrice, Showroom, …)
│   ├── mock-data.ts            # Demo cars, quote lines, showrooms, bucket copy
│   ├── pricing.ts              # Pure pricing rules (fair price, overcharge, grouping)
│   ├── api.ts                  # Async service functions (swap for real endpoints)
│   └── index.ts                # Public API of the module
│
├── providers/                  # QuoteCheckProvider (shared quote state) + Toaster
├── hooks/                      # useCountUp, useCopyToClipboard
├── config/                     # siteConfig, routes, navigation
└── lib/                        # cn() and currency formatting (formatRupees, formatLakhs)
```

### Conventions

- **Thin routes.** `src/app/**/page.tsx` only sets metadata and renders a page from `src/features`.
- **Server components by default.** `"use client"` is added only where there is state, effects or browser APIs.
- **Where a component lives depends on who uses it:** one feature → `features/<feature>/components`; several features → `components/shared`; generic primitive → `components/ui`.
- **One way in to data.** Import from `@/services/fairquote`, never from its internal files.
- **No magic strings.** Use `formatRupees`/`formatLakhs` from `@/lib/format` for money and `routes` from `@/config/navigation` for links.
- **Tests sit next to the code** they cover (`*.test.ts` / `*.test.tsx`).

## Architecture

```mermaid
flowchart LR
    subgraph UI["features/*"]
        QC[Quote checker]
        CALC[Calculator]
        CMP[Compare]
        PACK[Negotiation pack]
    end

    subgraph Services["services/fairquote"]
        API[api.ts<br/>async functions]
        PRICING[pricing.ts<br/>pure rules]
        DATA[(mock-data.ts)]
    end

    CTX[QuoteCheckProvider<br/>context + sessionStorage]

    QC -- uploadQuote / getSampleQuote --> API
    CALC -- getFairPrice --> API
    CMP -- getShowroomComparison --> API
    API --> PRICING --> DATA
    QC -- saveQuoteCheck --> CTX
    CTX -- quoteCheck --> PACK
    PACK -- summarizeQuote / rankShowrooms --> PRICING
```

- **Service layer.** `api.ts` exposes async functions with the same shape a real API would have. Swapping mock data for live endpoints means changing `api.ts` and `mock-data.ts` only; no UI changes.
- **Pure pricing.** All money logic lives in `pricing.ts` as pure functions, so it's easy to unit-test.
- **Shared quote state.** After you confirm a reviewed quote, it's saved in `QuoteCheckProvider` (in memory plus `sessionStorage`). The negotiation pack builds its script and figures from that quote, and falls back to the sample quote if you haven't checked one.

## How prices are calculated

Rates live in `TELANGANA_RATES` in [`pricing.ts`](client/src/services/fairquote/pricing.ts):

| Charge                | Rule (demo)                               | Bucket     |
| --------------------- | ----------------------------------------- | ---------- |
| Ex-showroom           | Manufacturer price list                   | Fixed      |
| Road tax              | 15% of ex-showroom                        | Fixed      |
| Registration, HSRP    | 0.75% of ex-showroom                      | Fixed      |
| TCS                   | 1% of ex-showroom, only above ₹10 lakh    | Fixed      |
| Hypothecation         | ₹1,500, only when buying on loan          | Fixed      |
| Insurance (zero-dep)  | 2.49%–2.89% of ex-showroom (market range) | Fair range |
| Accessories, handling | Fair amount ₹0                            | Optional   |

**Fair on-road range** = sum of fixed charges + the insurance range.
**Overcharge** = the sum, line by line, of how much the dealer's amount exceeds the fair amount.
Differences under ₹500 are treated as rounding.

> [!IMPORTANT]
> These are simplified demo rates. Actual Telangana road tax depends on vehicle price slabs and
> fuel type. Always confirm the final itemised proforma with the dealer.

## Testing and CI

```sh
npm test            # 17 tests across 5 files
npm run check       # typecheck + lint + tests
```

| Test file                                                     | Covers                                                                                                 |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `services/fairquote/pricing.test.ts`                          | Fixed charges, TCS threshold, cash vs loan, overcharge, grouping, showroom ranking, pincode validation |
| `lib/format.test.ts`                                          | Indian rupee grouping and lakh formatting                                                              |
| `features/negotiation-pack/build-pack.test.ts`                | Script built from flagged lines, best showroom                                                         |
| `features/quote-checker/components/comparison-table.test.tsx` | Overcharge display and expandable explanations                                                         |
| `features/home/components/proforma-sheet.test.tsx`            | Hero stamp, pen notes and screen-reader caption                                                        |

[GitHub Actions](.github/workflows/ci.yml) runs on every push to `main` and on every pull request:

- **check:** `npm ci` → typecheck → lint → test → build
- **bun-install:** `bun install` → test, to make sure Bun users stay supported

## Deployment

The app is fully static, with no server code or environment variables, so it deploys anywhere Next.js runs.

- **Vercel (recommended):** import the repository and set **Root Directory** to `client`; the defaults (`npm install`, `npm run build`) then work as is.
- **Any Node host:** `cd client && npm ci && npm run build && npm start`.

## Roadmap

- [x] Quote checker, calculator, showroom comparison, negotiation pack, profile and explainer
- [x] Migrate from TanStack Start to Next.js App Router
- [x] Feature-based structure, reusable components and a typed service layer
- [x] Unit and component tests with CI
- [ ] Live dealer and showroom price data in place of the mock service
- [ ] Real OCR for uploaded proformas
- [ ] Real phone OTP sign-in and saved quote history
- [ ] Interactive map for showroom comparison
- [ ] More cities and state-specific tax rules

## Contributing

1. Create a branch from `main` (for example `feat/<name>`, `fix/<name>` or `docs/<name>`).
2. Follow the [conventions](#conventions) above. [`AGENTS.md`](AGENTS.md) lists the same rules for AI coding agents.
3. Run `npm run check` and `npm run build` before committing.
4. Open a pull request. CI must pass before it's merged.
