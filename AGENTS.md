## FairQuote

- Next.js App Router. `src/app/<route>/page.tsx` stays thin and renders a page from `src/features/<feature>/`.
- Keep all mock price, charge, vehicle, showroom and source data in `src/services/fairquote/mock-data.ts`; pricing rules in `pricing.ts`; async access in `api.ts`. Import through `@/services/fairquote` so replacing the demo with live data stays localized.
- Reusable UI goes in `src/components/shared`; shadcn primitives in `src/components/ui`; feature-only components in `src/features/<feature>/components`.
- Format money with `@/lib/format`; link with `routes` from `@/config/navigation`.
- Run `npm run check` (typecheck, lint, tests) and `npm run build` before committing.
- npm is the primary package manager: `package-lock.json` is the only committed lockfile. Bun also works (`bun install` reads the npm lockfile); do not commit `bun.lock`.
- Commit as `Jagannath Patro <jagannathpatro234@gmail.com>`.
