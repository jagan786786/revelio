# FairQuote

Is your car quote fair? FairQuote helps first-time buyers in Hyderabad check a dealer's on-road
quote line by line — what you must pay by law, what's negotiable, and what you can refuse — and
compare showroom-level prices that aggregators don't show.

> Demo build: all prices, showrooms and quotes are mock data.

## Features

| Route               | What it does                                                                |
| ------------------- | --------------------------------------------------------------------------- |
| `/`                 | Landing — upload a quote or calculate a fair price                          |
| `/quote-checker`    | Upload → review extracted lines → dealer-vs-fair comparison with overcharge |
| `/calculator`       | Fair on-road price by variant, pincode, owner type and cash/loan            |
| `/compare`          | Showroom-wise prices near you (list / map), verified vs estimated           |
| `/negotiation-pack` | Script and summary built from _your_ checked quote; print or WhatsApp       |
| `/profile`          | Phone + OTP sign-in (demo) and contributions                                |
| `/how-we-calculate` | Fixed / market rate / optional buckets and sources                          |

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui (Radix) ·
react-hook-form + zod · Sonner · Vitest + Testing Library

## Project structure

```
src/
├── app/                      # Routing only: layouts, pages, metadata, error/404
│   └── <route>/page.tsx      # Thin wrapper that renders a feature page
├── features/                 # One folder per product area
│   └── <feature>/
│       ├── <feature>-page.tsx    # Feature entry (state + composition)
│       ├── components/           # Components used only by this feature
│       └── *.ts                  # Feature logic (schemas, builders) + tests
├── components/
│   ├── ui/                   # shadcn/ui primitives (button, card, select, …)
│   ├── shared/               # Reusable app components (PageHeader, Stat, badges, …)
│   └── layout/               # Header, mobile nav, footer, logo
├── services/fairquote/       # Data layer — the only place that knows about data
│   ├── types.ts              # Domain types
│   ├── mock-data.ts          # Demo cars, charges, showrooms
│   ├── pricing.ts            # Pure pricing rules (fair price, overcharge, grouping)
│   ├── api.ts                # Async service functions (swap for real endpoints)
│   └── index.ts              # Public API of the module
├── providers/                # React context (shared quote check, toasts)
├── hooks/                    # Reusable hooks (count-up, copy-to-clipboard)
├── config/                   # Site metadata, routes, navigation
└── lib/                      # Framework-agnostic helpers (cn, currency formatting)
```

**Conventions**

- Pages in `src/app` stay thin; screens live in `src/features`.
- Server components by default; `"use client"` only where there is state or browser APIs.
- Features import from `@/services/fairquote` (the barrel), never from its internal files.
- Formatting goes through `@/lib/format`; routes through `routes` in `@/config/navigation`.
- Tests sit next to the code they cover (`*.test.ts[x]`).

## Development

```sh
bun install          # npm's resolver currently fails on the jsdom/canvas peer tree
bun run dev          # http://localhost:3000
bun run check        # typecheck + lint + tests
bun run build
```
