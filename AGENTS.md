## FairQuote

- Next.js App Router app. Each screen has a route in `src/app/<route>/page.tsx` that renders a screen from `src/components/fairquote-app.tsx`.
- Keep mock price, charge, vehicle, showroom, and source data centralized in `src/services/fairquote-data.ts`, with typed async mock access in `src/services/fairquote.ts`, so replacing the demo with live data stays localized.
- Use `bun install` (npm's resolver currently fails on the jsdom/canvas peer tree).
- Avoid rewriting published history (no force-push to `main`).
