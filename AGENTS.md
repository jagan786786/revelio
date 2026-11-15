## FairQuote

- Monorepo layout: the Next.js frontend lives in `client/`; a future backend gets its own
  top-level folder (`server/`). Shared repo-wide files stay at the root (`README.md`,
  `AGENTS.md`, `docs/`, `.nvmrc`, `.github/`). Paths below are relative to `client/`, and all
  npm commands run from inside `client/`.
- Next.js App Router. `src/app/<route>/page.tsx` stays thin and renders a page from `src/features/<feature>/`.
- Keep all mock price, charge, vehicle, showroom and source data in `src/services/fairquote/mock-data.ts`; pricing rules in `pricing.ts`; async access in `api.ts`. Import through `@/services/fairquote` so replacing the demo with live data stays localized.
- Reusable UI goes in `src/components/shared`; shadcn primitives in `src/components/ui`; feature-only components in `src/features/<feature>/components`.
- Format money with `@/lib/format`; link with `routes` from `@/config/navigation`.
- Run `npm run check` (typecheck, lint, tests) and `npm run build` before committing.
- npm is the primary package manager: `client/package-lock.json` is the only committed lockfile. Bun also works (`bun install` reads the npm lockfile); do not commit `bun.lock`.
- Commit as `Jagannath Patro <jagannathpatro234@gmail.com>`.
