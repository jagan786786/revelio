# Frontend guide: patterns and checklist

How the app (`client/`) is written, and the checklist for new frontend code. The backend's
equivalent is [design-review.md](design-review.md); the folder map is in
[architecture.md](architecture.md#client).

## The combination we use

| Pattern                                            | Where                                                                     | Rule                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Feature folders (FSD-lite / Bulletproof React)** | `features/<f>/{<f>-page, components, hooks, lib, index.ts}`               | A feature is used only through its `index.ts`. Features don't import each other's internals. Enforced by ESLint.     |
| **Layers**                                         | app → features → components / hooks / providers → services / lib / config | Shared layers never import a feature (ESLint). Code used by two features moves down to `components/shared` or `lib`. |
| **Server first**                                   | Pages, layouts, static sections                                           | `"use client"` only where there is interaction, browser storage or the signed-in user. Push it as deep as possible.  |
| **Server state: TanStack Query**                   | `services/fairquote/queries.ts` (keys + `queryOptions`)                   | Never fetch in `useEffect`. Server Components fetch the first data; pass it as `initialData`.                        |
| **URL state: nuqs**                                | e.g. `features/compare/hooks/use-compare-filters.ts`                      | Anything a user would expect to survive refresh or share (filters, tabs, sort).                                      |
| **Local UI state**                                 | `useState` / `useReducer` in the component or its hook                    | Open/closed, hover, form drafts.                                                                                     |
| **Global client state**                            | `providers/` (workspace store, quote check)                               | Only what several screens share. Keep it small.                                                                      |
| **Container / Presentational via hooks**           | `hooks/use-<screen>.ts` + `components/<screen>-view.tsx`                  | The hook fetches, derives and handles events; the view renders props only and is tested with plain props.            |
| **Pure logic in lib/**                             | `features/<f>/lib/*.ts`                                                   | Calculations and Zod schemas, unit-tested, no React.                                                                 |
| **Compound components**                            | `components/ui` (Radix/shadcn), `SectionCard`, `StatGrid` + `StatTile`    | Build repeated UI from parts that compose, not from props with many flags.                                           |
| **Provider**                                       | `providers/index.tsx`                                                     | App-wide only: Clerk, query cache, URL adapter, toasts.                                                              |
| **Error boundaries**                               | `app/error.tsx`, `app/(app)/error.tsx`                                    | A page error keeps the shell usable. Add a closer `error.tsx` for a section that can fail on its own.                |
| **Forms**                                          | react-hook-form + Zod (`lib/` schema)                                     | One schema validates the form and types the values.                                                                  |

Reference implementations:

- **Hook + view + URL state:** compare (`use-compare-filters`, `use-compare-page`, `CompareView`,
  `lib/summarize-showrooms.ts`).
- **Server shell + client screen:** calculator and negotiation pack. The page file is a Server
  Component with the static header; the interactive part is `components/<x>-screen.tsx` with its
  hook. Only the print button in the pack's header is client.
- **State machine in lib/:** quote checker (`lib/quote-check-flow.ts` + `useQuoteChecker`).
- **Form hooks:** `use-sign-up-form`, `use-sign-in-form`, `use-reset-password-form`,
  `use-calculator-form`.
- **Compound components / slots:** `SectionCard` (`aside` slot, children), `StatGrid` + `StatTile`,
  `PageHeader` (`actions` slot). Prefer a slot or children over a new boolean prop.

Pages that stay fully client, on purpose: dashboard (its header greets the signed-in user),
quote checker (the header follows the current step) and settings (waits for the account).

## Checklist for new frontend code

**Structure**

- [ ] Is it in the right feature, and is anything another feature needs exported from `index.ts`?
- [ ] Is a component used by two features in `components/shared` (not imported across features)?
- [ ] Is the route file in `app/` thin: metadata plus one feature page?

**Data and state**

- [ ] Is server data read with `useQuery(...Query())`, with no `useEffect` fetch?
- [ ] Does the first paint use server-fetched `initialData` (no loading flash)?
- [ ] Would a user expect this state after refresh or in a shared link? Then put it in the URL.
- [ ] Is global state really needed, or can it stay in the screen's hook?

**Components**

- [ ] Is logic in a hook and rendering in a props-only view, for any screen over ~100 lines?
- [ ] Are calculations in `lib/` with a unit test?
- [ ] Is `"use client"` only on files that need it?

**Behaviour**

- [ ] Does the UI look the same? Compare the visible text and markup of the built pages with
      main (see the PR for the script), and take a screenshot for anything visual.
- [ ] Do `npm run check` and `npm run build` pass, with static routes still static (○)?
