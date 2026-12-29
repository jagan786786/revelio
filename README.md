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

![FairQuote home page](docs/screenshots/home.png)

</div>

> [!NOTE]
> This repo is the **FairQuote app**: the tools a buyer uses (cars with their on-road
> prices, comparing them, showrooms, quote audit, negotiation pack), and where dealers and staff work. The public product website (what FairQuote is, how it
> works, FAQ) lives in its own repo, **fairquote-app**. The API is in [`backend/`](backend/README.md).
> Every price comes from the API (`NEXT_PUBLIC_FAIRQUOTE_API_URL`); there is no sample data in the app.

## Table of contents

- [Why FairQuote](#why-fairquote)
- [Features](#features)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Design](#design)
- [Performance and responsiveness](#performance-and-responsiveness)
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

| Route                          | Feature               | What it does                                                                                                                                               |
| ------------------------------ | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                            | **Home**              | Search by brand and budget, cars and showrooms near you, what an advert leaves out, our promise; no account needed                                         |
| `/cars`, `/cars/:id`           | **Cars**              | Every car, by brand, fuel and price; one car with its fair price, the showrooms that sell it, and what the price is made of                                |
| `/compare-cars`                | **Compare cars**      | Up to three cars of any brand side by side, the better figure marked; a link to share                                                                      |
| `/showrooms`, `/showrooms/:id` | **Showrooms**         | Every brand near you, as a list or a map, with distance, opening hours, call and directions; one showroom with its price for each car next to the fair one |
| `/my-purchase`                 | My purchase           | How far you are (price, showroom, test drive, bought), your showroom, the figures, recent checks, nearby showrooms                                         |
| `/quote-checker`               | **Check a quote**     | Enter the dealer’s amounts grouped by charge type with a live check → tiles, price split and line-by-line table                                            |
| `/calculator`                  | Fair price            | Tiles, a "where your money goes" bar and one card per charge type, from your saved preferences                                                             |
| `/compare`                     | Showroom comparison   | Nearby showrooms sorted by price, as a list or on a map, verified vs estimated labels, price history                                                       |
| `/negotiation-pack`            | Negotiation pack      | Script and summary built from **your** checked quote; print, save as PDF, or share on WhatsApp                                                             |
| `/quote-requests`              | Private offers        | Ask up to five showrooms for a price without saying who you are; choose one, and only that one gets your number                                            |
| `/test-drives`                 | Test drives           | Book a free time at a showroom near you, move it or cancel it                                                                                              |
| `/dealer`                      | For dealers           | Apply, link showrooms, invite people; answer requests, follow up enquiries, keep stock and test drives                                                     |
| `/saved-quotes`                | Saved quotes          | Keep dealers' quotes under a name, with every version; reopen, change, download or take one to the negotiation pack                                        |
| `/quote-comparison`            | Compare quotes        | Two to four saved versions side by side: every charge, discounts, what each leaves out, and which is lowest                                                |
| `/wishlist`                    | Shortlist             | Cars you're thinking about, each for a pincode, with alerts for a lower price if you want them                                                             |
| `/budget`                      | Cars in my budget     | Cars whose on-road price fits, all of the range or only its low end                                                                                        |
| `/costs`                       | Loan and running cost | Monthly instalment, and what the car costs over five years, with your own figures                                                                          |
| `/price-reports`               | Reported prices       | Amounts you told us are wrong, and what we found                                                                                                           |
| `/market`                      | Price trends          | What showrooms quoted and buyers paid, month by month, only with enough dealers behind it; insurance ranges; how close invoices were to quotes             |
| `/purchases`                   | What I paid           | Share the final price of your car after buying, follow the check, or take it back                                                                          |
| `/sign-up`, `/sign-in`         | **Sign up / sign in** | Name, email, password and confirm password with an email code, or Continue with Google; forgot password; two-step codes (Clerk)                            |
| `/settings`                    | Settings              | Account card with Sign out; Profile, Sign-in and security (Clerk), Buying preferences, Notifications, Privacy and data (`/profile` redirects here)         |
| `/privacy`, `/terms`           | Legal                 | Privacy policy and terms, open to everyone. They exist once the business details are set (`client/.env.example`)                                           |
| `/about`                       | **About us**          | Why we made this, what buyers can count on, what we do and don't do                                                                                        |
| `/how-we-calculate`            | How we calculate      | The three buckets, label meanings and data sources                                                                                                         |

Across the app:

- Buyers get a website with a header, a footer and a bottom bar on phones; staff and dealers the same header with a list of their pages
- "My purchase" has a road with four stops and a swipeable "Before you sign" checklist
- Every page opens with summary tiles and groups its content into titled section cards
- Sign-in with [Clerk](https://clerk.com): looking at cars, prices and showrooms needs no account, keeping something does; preferences are saved to it and follow you across devices. See [`docs/auth.md`](docs/auth.md) for the design, security controls and setup
- Account menu on the avatar (Profile and settings, Sign out)
- Your car, recent price checks and progress are kept in this browser (localStorage) until saved history moves to the server
- A buyer first chooses where they are: by town, area or pincode in ten states, or with "Use my current location"
- No made-up prices anywhere: a state without checked prices says so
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
  <img src="docs/screenshots/mobile-home.png" alt="Home page on mobile" width="260" />
</p>

## Tech stack

| Area          | Choice                                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Framework     | [Next.js 16](https://nextjs.org) (App Router, static prerendering)                                                                      |
| UI            | React 19, [Tailwind CSS v4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com) on Radix                                       |
| Forms         | [react-hook-form](https://react-hook-form.com) + [zod](https://zod.dev)                                                                 |
| Icons & fonts | [lucide-react](https://lucide.dev), Archivo and Kalam (self-hosted subsets, see [`client/public/fonts`](client/public/fonts/README.md)) |
| Feedback      | [Sonner](https://sonner.emilkowal.ski) toasts                                                                                           |
| Language      | TypeScript (strict)                                                                                                                     |
| Testing       | [Vitest](https://vitest.dev) + [Testing Library](https://testing-library.com)                                                           |
| Tooling       | ESLint, Prettier, GitHub Actions, npm (Bun also supported)                                                                              |

## Design

The visual language is **the marked-up proforma**: FairQuote reads a dealer's quote the way a
sharp friend would with a pen.

| Mark                          | Meaning                  | In code                                |
| ----------------------------- | ------------------------ | -------------------------------------- |
| Red-pen strike (`#C42634`)    | Overcharged, question it | `<Struck>` in `components/shared`      |
| Highlighter (`#FFE36E`)       | The fair amount          | `<FairMark>` / `mark-fair` utility     |
| Stamp green (`#13774F`)       | Fixed or verified        | `success` tokens, `LOWEST PRICE` stamp |
| Number-plate blue (`#1F4FD1`) | Every action             | `primary` token                        |

Type is **Archivo**, whose variable width axis makes headlines wide like road signage
(`font-display`), plus **Kalam**, an Indian handwriting face, for pen notes (`font-hand`).
Tokens live in [`client/src/app/globals.css`](client/src/app/globals.css). Signs, number plates and
kilometre stones carry the rest of the look (`docs/frontend-guide.md`).

## Performance and responsiveness

Measured on a production build. Lighthouse mobile uses its default throttling (slow 4G, 4× CPU);
interaction timings are medians of 5 runs at 390 px with a 4× CPU throttle.

| Lighthouse (mobile) | Home | Check quote | Calculator | Compare | Pack | Profile | How we calculate |
| ------------------- | ---- | ----------- | ---------- | ------- | ---- | ------- | ---------------- |
| Before              | 73   | 95          | 86         | 94      | 89   | 96      | 95               |
| After               | 97   | 98          | 95         | 95      | 95   | 98      | 98               |

Desktop scores 100 on every page; accessibility and best practices score 100 everywhere.

| Home page, mobile       | Before | After  |
| ----------------------- | ------ | ------ |
| Page weight             | 554 KB | 390 KB |
| Fonts                   | 241 KB | 68 KB  |
| First contentful paint  | 2.4 s  | 1.2 s  |
| Total blocking time     | 476 ms | 60 ms  |
| Cumulative layout shift | 0.045  | 0      |

| Interaction (ms)                | Before | After |
| ------------------------------- | ------ | ----- |
| Compare list visible after load | 1,519  | 686   |
| Change compare distance         | 831    | 752   |
| Calculator result for a new car | 1,137  | 824   |
| Review → result                 | 381    | 308   |

What made the difference:

- **Fonts:** subset Archivo and Kalam to the characters used, trimmed Archivo's variable axes, and
  split the ₹ glyph into a 1.3 KB file loaded via `unicode-range` (Fontsource's split pulled in an
  85 KB Latin Extended file for that one character). The text font is preloaded and cached as
  immutable.
- **JavaScript:** `zod/mini` instead of full zod for the calculator, and the toast UI loads after
  hydration instead of on every page.
- **Response time:** no artificial delay on price lookups; the default showroom comparison is
  rendered on the server, and filter changes keep the current list on screen (in a React
  transition) instead of flashing a skeleton.
- **Responsive:** checked at 320, 360, 390, 414, 600, 768, 820, 1024, 1280, 1440 and 1920 px with
  no horizontal overflow. The header fits tablets, the calculator goes two-column from 768 px, and
  type that must stay on one line scales with its container.
- **Smooth scrolling:** no `backdrop-filter` on the sticky header or tab bar, `overflow-x: clip`
  so nothing can drag the page sideways, `content-visibility: auto` for below-the-fold home
  sections, and instant taps (`touch-action: manipulation`, no tap flash). Scrolling holds 60 fps
  (p95 frame 17 ms) on every page under a 4× CPU throttle.

## Getting started

**Prerequisites:** [Node.js](https://nodejs.org) 22 (see [`.nvmrc`](.nvmrc)); the web app alone
runs on 20.9+, the API needs 22+. npm comes with Node; [Bun](https://bun.sh) also works.

```sh
git clone https://github.com/jagan786786/revelio.git
cd revelio/client
npm install
npm run dev
```

Using Bun instead? `bun install && bun run dev` works too. Bun reads `package-lock.json`, so both
package managers install the same versions.

Copy [`client/.env.example`](client/.env.example) to `client/.env.local` and add your Clerk keys
(free development keys from [dashboard.clerk.com](https://dashboard.clerk.com); setup steps in
[`docs/auth.md`](docs/auth.md#set-up-clerk)). Open [http://localhost:3000](http://localhost:3000)
and sign up. The app needs the API: without `NEXT_PUBLIC_FAIRQUOTE_API_URL`, `npm run dev` looks for it on
`http://localhost:8080`.

### Running the web app and the API together

The API is a separate package, so the two run side by side, one terminal each. The API needs
Postgres; [`backend/README.md`](backend/README.md) covers it in full, including a
`docker compose up` that brings up Postgres, migrations, places and the API in one go.

```sh
# terminal 1 - the API on http://localhost:8080
cd backend
npm ci
cp .env.example .env     # set DATABASE_URL
npm run db:migrate       # migrations, and the pincodes of ten states
npm run dev

# terminal 2 - the web app on http://localhost:3000
cd client
cp .env.example .env.local
npm run dev
```

With `NEXT_PUBLIC_FAIRQUOTE_API_URL` set, the fair price and the car list come from the API and the
badge reads **Live prices**.

> [!IMPORTANT]
> The ports are a pair. The API answers a browser only if its origin is listed in
> `CORS_ALLOWED_ORIGINS`, so if you move either side off its default port — say
> `npm run dev -- -p 3002` because something else already owns 3000, or `PORT=8081` in
> `backend/.env` because 8080 is taken — then point `NEXT_PUBLIC_FAIRQUOTE_API_URL` at the API's
> new port _and_ add the web app's new origin to `CORS_ALLOWED_ORIGINS`. Miss the second step and
> every price reads “We couldn’t reach FairQuote” while the API itself is healthy.

> [!TIP]
> Each package has its own lockfile: `client/package-lock.json` and `backend/package-lock.json`.
> Use `npm ci` for clean, reproducible installs (this is what CI runs).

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

Run these inside `client/`. The API has its own set (`db:migrate`,
`test:integration`, …), listed in [`backend/README.md`](backend/README.md).

## Project structure

The repository is a monorepo of two independent npm packages, each with its own `package.json`,
lockfile, ESLint config and tests.

```
revelio/
├── client/        # Next.js frontend - run its npm commands here
├── backend/       # Fastify + Postgres API (see backend/README.md)
├── scripts/       # Repo tooling (build-fonts.py rebuilds client/public/fonts)
├── docs/          # architecture.md, auth.md, screenshots
├── .github/       # CI: a job per package
└── README.md
```

Inside `client/` (full map with request walkthroughs for both packages:
[`docs/architecture.md`](docs/architecture.md)):

```
src/
├── proxy.ts                    # Which pages are open; from the others, visitors go to /sign-in
├── app/                        # Routing only: layouts, pages, metadata, error and 404
│   ├── (app)/                  # The website for buyers: header, footer, bottom bar on phones
│   ├── (work)/                 # Staff and dealers: the same header, a list of pages
│   └── (auth)/                 # Sign-in, sign-up, reset password, Google callback
│
├── features/                   # One folder per product area, each laid out the same way:
│   ├── <feature>/
│   │   ├── <feature>-page.tsx  #   the screen
│   │   ├── components/         #   its UI pieces
│   │   ├── hooks/              #   its React hooks
│   │   └── lib/                #   pure logic and Zod schemas (unit-tested)
│   ├── home/  cars/  showrooms/  place/
│   ├── dashboard/  quote-checker/  calculator/  compare/  negotiation-pack/
│   ├── settings/  how-we-calculate/
│   └── auth/  account/         # Sign-in forms; useAccount() and saved preferences
│
├── services/fairquote/         # Data layer: the only code that knows where data comes from
│   ├── pricing/                # Pricing API, mapper, service, queries and types
│   ├── quote-audit/  showrooms/  enquiries/  catalogue/  account/  notifications/  price-checks/  admin/
│   ├── http/                   # HTTP, session token, money conversion and errors
│   ├── live-api.ts             # Bind domain APIs to a shared request function
│   ├── query-keys.ts           # Shared query keys
│   ├── config.ts               # NEXT_PUBLIC_FAIRQUOTE_API_URL
│   ├── testing/                # Made-up data, for tests only
│   └── index.ts                # Public API of the module
│
├── components/                 # ui/ (shadcn primitives), shared/ (app parts), layout/ (shell)
├── providers/                  # Workspace store (localStorage), quote check, UI store
├── hooks/                      # Generic hooks: useCountUp, useCopyToClipboard
├── config/                     # siteConfig, routes, navigation, Clerk routes and theme
└── lib/                        # cn(), money formatting, price split, motion
```

### Conventions

- **Thin routes.** `src/app/**/page.tsx` only sets metadata and renders a page from `src/features`.
- **Server components by default.** `"use client"` is added only where there is state, effects or browser APIs.
- **Where a component lives depends on who uses it:** one feature → `features/<feature>/components`; several features → `components/shared`; generic primitive → `components/ui`.
- **One way in to data.** Import from `@/services/fairquote`, never from its internal files.
- **No magic strings.** Use `formatRupees`/`formatLakhs` from `@/lib/format` for money and `routes` from `@/config/navigation` for links.
- **Tests live in `test/`**, which mirrors `src/`: the test for `src/lib/format.ts` is `test/lib/format.test.ts`. Both packages are laid out this way.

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
        API[domain services<br/>async functions]
        LIVE[live-api.ts]
    end

    BACKEND[(FairQuote API<br/>backend/)]

    CTX[QuoteCheckProvider<br/>context + sessionStorage]

    QC -- getQuoteForVariant --> API
    CALC -- getFairPrice --> API
    CMP -- getShowroomComparison --> API
    API --> LIVE --> BACKEND
    QC -- saveQuoteCheck --> CTX
    CTX -- quoteCheck --> PACK
    PACK -- getShowroomComparison --> API
```

- **Service layer.** Everything the pages ask for goes through `@/services/fairquote`. Its mappers turn the API's paise into rupees, and nothing else in the app knows what the API's answers look like.
- **Prices are worked out by the API only.** The app shows them and never calculates one itself.
- **Shared quote state.** After you confirm a reviewed quote, it's saved in `QuoteCheckProvider` (in memory plus `sessionStorage`). The negotiation pack builds its script and figures from that quote; without one there is no pack.

## How prices are calculated

The API keeps the rules of each state in its database (`backend/migrations`), and staff can change them on the Tax and insurance page. For Telangana:

| Charge                                        | Rule                                                                                                                                                                                | Bucket     |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Ex-showroom                                   | Manufacturer price list                                                                                                                                                             | Fixed      |
| Road tax                                      | First car: 13% / 14% / 18% / 20% / 21% of ex-showroom, for prices below ₹5 L / ₹10 L / ₹20 L / ₹50 L and above. A second car: 2 points more. A company: 15% / 16% / 20% / 22% / 25% | Fixed      |
| Road safety cess, registration, HSRP, RC card | ₹5,000 + ₹600 + ₹1,100 + ₹200                                                                                                                                                       | Fixed      |
| TCS                                           | 1% of ex-showroom, only above ₹10 lakh                                                                                                                                              | Fixed      |
| Hypothecation                                 | ₹1,500, only when buying on loan                                                                                                                                                    | Fixed      |
| Insurance                                     | 3.5%–5.5% of ex-showroom (published estimates, December 2026)                                                                                                                       | Fair range |
| Accessories, handling                         | Fair amount ₹0                                                                                                                                                                      | Optional   |

**Fair on-road range** = sum of fixed charges + the insurance range.
**Overcharge** = the sum, line by line, of how much the dealer's amount exceeds the fair amount.
Differences under ₹500 are treated as rounding.

> [!IMPORTANT]
> Road tax and fees cite the order or rule they come from. The number plate's price and the insurance
> range are estimates. Always confirm the final itemised proforma with the dealer.

## Testing and CI

```sh
npm test            # unit and component tests
npm run check       # typecheck + lint + tests
```

Paths below are relative to `client/test/`, which mirrors `client/src/`.

| Test file                                                     | Covers                                                                                                     |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `lib/format.test.ts`                                          | Indian rupee grouping and lakh formatting                                                                  |
| `features/negotiation-pack/lib/build-pack.test.ts`            | Script built from flagged lines, best showroom                                                             |
| `features/quote-checker/components/comparison-table.test.tsx` | Overcharge display and expandable explanations                                                             |
| `services/fairquote/pricing/` and `services/fairquote/http/`  | Request parameters, currency conversion, add-ons, tokens and error messages                                |
| `providers/workspace-store.test.ts`                           | Saved selection, de-duplicated and capped check history, persistence across reloads                        |
| `lib/price-split.test.ts`                                     | Every rupee of a fair price or dealer quote lands in exactly one part of the split bar                     |
| `features/account/lib/preferences.test.ts`                    | Saved preferences fall back to safe defaults, initials                                                     |
| `features/auth/components/auth-forms.test.tsx`                | Sign-up and sign-in flows, Google, two-step, error messages                                                |
| `features/auth/lib/auth-lib.test.ts`                          | Password rules, name split, safe redirects, Clerk errors                                                   |
| `components/shared/carousel.test.tsx`                         | Carousel labels, start state, dot navigation, autoplay pausing, reduced motion                             |
| `features/dashboard/lib/road.test.ts`                         | How far a buyer is: from what they did, about one car, with the showroom they chose                        |
| `features/calculator/lib/schema.test.ts`                      | Calculator validation (zod/mini)                                                                           |
| `features/compare/compare-page.test.tsx`                      | Server-rendered list on first render, singular count                                                       |
| `features/quote-checker/quote-checker-page.test.tsx`          | Amount entry (no upload), typed amounts reach the result, edit keeps them                                  |
| `lib/permissions.test.ts`                                     | Demo role table: buyers, editors, support and admins see exactly their own screens                         |
| `lib/purchase-link.test.ts`                                   | A link carries the car, place, buyer and payment to the next page, escaped and back again                  |
| `lib/owner-type.test.ts`                                      | A label and a sentence for every buyer the API accepts                                                     |
| `config/navigation.test.ts`                                   | Every page is known to the sign-in guard; only plainly wrong addresses are "not found"                     |
| `lib/opening-hours.test.ts`                                   | Open or closed now, and nothing where the hours leave a doubt                                              |
| `services/fairquote/http/money.test.ts`                       | Rupees and paise round-trip, with no fraction of a paisa                                                   |
| `services/fairquote/quote-audit/quote-audit.mapper.test.ts`   | The audit's own fair price wins, typed amounts stay, charges that appeared or lapsed since the page loaded |
| `services/fairquote/catalogue/catalogue.mapper.test.ts`       | The API's variant as the app's car, with no price until one is known                                       |
| `features/admin-enquiries/lib/labels.test.ts`                 | Inbox filters, statuses, close reasons, and an unknown event shown rather than hidden                      |
| `features/admin-catalogue/lib/options.test.ts`                | Fuel and gearbox options, CNG in capitals, unknown values shown as typed                                   |

[GitHub Actions](.github/workflows/ci.yml) runs on every push to `main` and on every pull request:

- **check** (`client/`): `npm ci` → typecheck → lint → test → build
- **API** (`backend/`): the same gate plus `format:check`, integration tests against a real
  Postgres service container, and a Docker image build
- **Browser tests** (`client/e2e/`): the built app in Chrome against the real API and a throwaway
  Postgres
- **bun-install:** `bun install` → test, to make sure Bun users stay supported

## Deployment

The frontend is fully static, with no server code, so it deploys anywhere Next.js runs. Two
variables are read at build time: `NEXT_PUBLIC_FAIRQUOTE_API_URL` (**required**: a production build
without it stops) and `NEXT_PUBLIC_SITE_URL` (optional). The API deploys as a container; [`backend/README.md`](backend/README.md) covers its
image, environment and migrations. Backups and what to watch are in
[`docs/operations.md`](docs/operations.md), and what to do before a release in
[`docs/release-checklist.md`](docs/release-checklist.md).

- **Vercel (recommended):** import the repository and set **Root Directory** to `client`; the defaults (`npm install`, `npm run build`) then work as is.
- **Any Node host:** `cd client && npm ci && npm run build && npm start`.

## Roadmap

- [x] Quote checker, calculator, showroom comparison, negotiation pack, profile and explainer
- [x] Migrate from TanStack Start to Next.js App Router
- [x] Feature-based structure, reusable components and a typed service layer
- [x] Unit and component tests with CI
- [x] Backend: fair on-road price engine with versioned Telangana rules ([`backend/`](backend/README.md))
- [x] App shell and dashboard; marketing pages moved to the product website (fairquote-app)
- [x] Connect the fair-price calculator to the backend
- [x] Connect the quote checker and showroom comparison to the backend
- [ ] Real cars, prices and approved showroom quotes for the pilot ([starting files](backend/data/pilot-hyderabad/README.md))
- [x] Settings: profile, buying preferences, notifications, data export and sign-out
- [x] Sign-up and sign-in with Clerk (email + password with email code, Google), protected pages, API session checks
- [x] Saved history, enquiries and notifications on the server (accounts stay in Clerk)
- [x] Admin: prices, quotes with review, catalogue, areas, rules, team, enquiries, activity
- [x] Monitoring, alerts, backups and browser tests
- [x] Per-user API rate limits
- [x] Content-Security-Policy
- [ ] A real map for the showroom comparison (the drawn one was taken out)
- [ ] Weekly summary by email and tips on WhatsApp
- [ ] More cities and state-specific tax rules

## Contributing

1. Create a branch from `main` (for example `feat/<name>`, `fix/<name>` or `docs/<name>`).
2. Follow the [conventions](#conventions) above. [`AGENTS.md`](AGENTS.md) lists the same rules for AI coding agents.
3. Run `npm run check` and `npm run build` before committing.
4. Open a pull request. CI must pass before it's merged.
