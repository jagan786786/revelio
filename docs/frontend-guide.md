# Frontend guide: patterns and checklist

How the app (`client/`) is written, and the checklist for new frontend code. The backend's
equivalent is [design-review.md](design-review.md); the folder map is in
[architecture.md](architecture.md#client).

## The combination we use

| Pattern                                            | Where                                                                     | Rule                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Feature folders (FSD-lite / Bulletproof React)** | `features/<f>/{<f>-page, components, hooks, lib, index.ts}`               | A feature is used only through its `index.ts`. Features don't import each other's internals. Enforced by ESLint.                   |
| **Layers**                                         | app → features → components / hooks / providers → services / lib / config | Shared layers never import a feature (ESLint). Code used by two features moves down to `components/shared` or `lib`.               |
| **Server first**                                   | Pages, layouts, static sections                                           | `"use client"` only where there is interaction, browser storage or the signed-in user. Push it as deep as possible.                |
| **Server state: TanStack Query**                   | `services/fairquote/<domain>/<domain>.queries.ts` (keys + `queryOptions`) | Never fetch in `useEffect`. Server Components fetch the first data; pass it as `initialData`.                                      |
| **URL state: nuqs**                                | e.g. `features/compare/hooks/use-compare-filters.ts`                      | Anything a user would expect to survive refresh or share (filters, tabs, sort).                                                    |
| **The purchase**                                   | `features/purchase`, `lib/purchase-link.ts`                               | Read the car, pincode, buyer and payment with `usePurchase()`; link to a page with `purchaseHref()`. Never rebuild one from parts. |
| **Local UI state**                                 | `useState` / `useReducer` in the component or its hook                    | Open/closed, hover, form drafts.                                                                                                   |
| **Global client state**                            | `providers/` (workspace store, quote check)                               | Only what several screens share. Keep it small.                                                                                    |
| **Container / Presentational via hooks**           | `hooks/use-<screen>.ts` + `components/<screen>-view.tsx`                  | The hook fetches, derives and handles events; the view renders props only and is tested with plain props.                          |
| **Pure logic in lib/**                             | `features/<f>/lib/*.ts`                                                   | Calculations and Zod schemas, unit-tested, no React.                                                                               |
| **Compound components**                            | `components/ui` (Radix/shadcn), `SectionCard`, `StatGrid` + `StatTile`    | Build repeated UI from parts that compose, not from props with many flags.                                                         |
| **Provider**                                       | `providers/index.tsx`                                                     | App-wide only: Clerk, query cache, URL adapter, toasts.                                                                            |
| **Error boundaries**                               | `app/error.tsx`, `app/(app)/error.tsx`                                    | A page error keeps the shell usable. Add a closer `error.tsx` for a section that can fail on its own.                              |
| **Forms**                                          | react-hook-form + Zod (`lib/` schema)                                     | One schema validates the form and types the values.                                                                                |

Where, and with what data:

- Every price comes from the API. A production build needs `NEXT_PUBLIC_FAIRQUOTE_API_URL` and stops
  without it (`config/api-url.ts`); `npm run dev` uses `http://localhost:8080`.
- **The place comes first.** `<PlaceGate>` (`features/place`, around every page) asks for it before a
  page about buying, and says so where a state has no prices. A new page of that kind goes into its
  `lib/pages.ts`. Read the place with `usePlace()`, and the whole purchase with `usePurchase()`: its car or
  pincode is empty while there is none, so ask for a price only when `canBePriced()`.
- **Never fall back to sample data.** While an answer is on its way show a skeleton
  (`CardSkeleton`); when it fails show `<PriceProblem>` (`features/purchase`), which tells "we don't
  cover this" (with what we do cover) from "it didn't load" (with a retry).
- **Settings load after the page.** Track what the buyer changed field by field, and let saved values
  fill in only the rest (`use-quote-checker`, `use-calculator-form`).
- Totals and ranges over a list come from the API (`total`, `priceRange`): a page of it can't know.

Browser tests (`e2e/`, Playwright):

```sh
cd backend && npm ci && cd ../client
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/postgres npm run e2e   # needs Chrome
```

- They run the built app against the real API on a throwaway database, on every pull request. Only the
  sign-in is replaced (`e2e/stand-in/`), so real Clerk sign-in still has to be tried by hand.
- The stand-in gets into a build only with `FAIRQUOTE_E2E=true`, which stops unless the API is on
  `localhost`; it goes to `.next/e2e`, never where a normal build goes.
- Write one for a path that loses a buyer or shows a wrong price when it breaks. Everything smaller is
  faster and clearer as a component test. `role` says who is signed in, `openAs()` opens another person.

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

Pages that stay fully client, on purpose: my purchase (its header greets the signed-in user),
quote checker (the header follows the current step) and settings (waits for the account).

## Permissions in the UI

The API decides; the UI only shows what the API will accept, so the two can't disagree.

- `usePermissions()` (`features/account`) reads the permissions from `GET /v1/me`, the same
  table the API enforces for this token. While it loads, or if the API can't answer, the list
  is empty (fail closed).
- Hide or show with `<RequirePermission permission="…" fallback={…}>`, and give nav items a
  `permission`. Never check a role in a component, and never read `publicMetadata` for access.
- Pages under `/admin` are also refused on the server (`proxy.ts`) unless the token's role is a
  staff one (admin, editor, support), so their code never reaches a buyer's browser. Which of
  them each may use is by permission, like everything else.
- Admin pages are built from `features/admin-shell`: `AdminPage` (title + permission),
  `useAdminMutation` (save, tell, reload), `useConfirmedSave` ("these amounts look odd") and
  `usePagedList`. Read and write through `adminTools()` and the queries in `admin/admin.queries.ts`.

## Browser storage

Anyone who uses this browser next can read localStorage and sessionStorage, so:

- Store through `userLocalStorage` / `userSessionStorage` (`lib/user-storage.ts`) only. Keys
  are per user (a fingerprint, never the raw id); nothing but the chosen pincode is stored before sign-in; another
  user signing in, or signing out, wipes the previous user's keys and the query cache
  (`StorageOwnerSync`, `useSignOut`).
- Never store tokens (Clerk keeps the session in httpOnly cookies; API tokens stay in memory)
  or contact details (names, phone numbers, emails). Forms keep them in memory and reset
  after sending.
- Private API answers (`/v1/me`, `/v1/enquiries`, `/v1/price-checks`, `/v1/notifications`) are
  keyed by session in the query cache.
- Price history: read and record through `usePriceHistory` / `useRecordPriceCheck`
  (`providers/price-history.ts`): the server when live, this browser in the demo.
- Only put API-provided links in an `href` after an allow-list (see `safeContactLinks`).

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
- [ ] Does anything go to browser storage? Only through `lib/user-storage`, and never a token or
      contact details.
- [ ] Is a permission-dependent control wrapped in `RequirePermission` (not a role check)?

**Components**

- [ ] Is logic in a hook and rendering in a props-only view, for any screen over ~100 lines?
- [ ] Are calculations in `lib/` with a unit test at the mirrored path under `test/`?
- [ ] Is `"use client"` only on files that need it?

**Behaviour**

- [ ] Does the UI look the same? Compare the visible text and markup of the built pages with
      main (see the PR for the script), and take a screenshot for anything visual.
- [ ] Do `npm run check` and `npm run build` pass, with static routes still static (○)?

## The guide on each page

`PageHeader` shows "How this page works" under the title, closed. The texts are in
`src/config/page-guides.ts`: one sentence, two or three steps, and one thing worth knowing, each at most
100 characters. They are fetched when somebody opens the first one. A page without a text, a text that is
too long, or a button in “quotes” that isn't on any screen fails `test/components/shared/page-guide.test.tsx`. So when
you add a page, or rename a button, look there too. The privacy policy and the terms have none.

## The website and the work side

- **Buyers** get a website: `SiteHeader`, `SiteMain`, `SiteFooter` and, on phones, `SiteTabs`. Looking
  around (home, cars, comparing, showrooms, the tools) needs no account. A page of the buyer's own is
  in `myNav` (`config/navigation.ts`), which puts it in the account menu, and needs a sign-in. There is one header and never a
  second row of links under it.
- **Open or not** is decided in `src/proxy.ts`, page by page, and closed is the default. On an open page
  `useAccount().account` is null for a visitor: offer `signInHref(pathname)` where an account is needed,
  and never wait for one.
- **The place** of a visitor is one pincode in this browser (`features/place/lib/guest-place.ts`). It
  moves into the account at sign-in and leaves the browser. This is the one thing kept before sign-in.
- **An unknown address** is answered with "page not found", signed in or not (`mayBeAPage`). A new page must be in
  `routes`, or it would count as unknown; `test/config/navigation.test.ts` compares them with the folders.
- **Staff and dealers** work under the same header, with the list of their pages (`PageMenu`) at the left, or in one
  line that opens below 1024 px (`app/(work)`).
- **The look is the road's.** The top of a page for looking around is a highway sign (`SignHeader`); a price is on a
  number plate (`PricePlate`), green for an electric car as in India; a distance is a kilometre stone
  (`KmStone`); steps are stones along a road (`RoadStone`, `RoadPiece`). Tool pages keep the quiet `PageHeader`.
- **What we say about ourselves** is in `features/about` and must be true today: no ratings, customers or numbers we
  can't count. Its four promises (free for buyers, no paid places, no selling of numbers, no payments) are the
  owner's word. Change them there when they change.
- **A card that opens something** uses `lift` (`globals.css`): one shadow and rise for all, still for reduced motion.
- **Prices of several showrooms** go on one line with the fair stretch (`PriceRoad`), complete quotes only.
- **"Open now"** comes from `openState` at the time of `useNow`, which goes on while the page is open. Hours it can't read are "not sure", never open or closed.
- **Filters are seen where they work**: each one in use is a chip that takes it off (`CarListBar`), whoever set it.
- **A dead end** says what to do instead: an `action` in `EmptyState`, or `NoneHere` inside a form.
- **"Couldn't ask" is not "no".** `usePermissions().failed` tells a lost request from a refusal; admin pages offer
  "Try again" (`RequirePermission failed`).
- **A price for a car** is the middle of its fair range (`priceOf`), the same everywhere; the range is on
  the car's page. A showroom's price is judged with `fairVerdict()`, which never calls an incomplete
  quote fair.
- **Not known** is an answer. A detail we haven't checked says so, and is never guessed or left as 0.
- **Pictures** of cars are real photos or none (`CarPhoto`): the author and the licence stand beside each, and
  a car without one shows its name, large, on a `NamePlate`. Never a
  drawing, and never a photo of another car.
- **All of a car** is in the gallery on its page (`CarGallery`): exterior, interior and 360° views, a tab only for
  what there is. `SpinView` shows one picture of the many in a 360° view and moves behind its window; it turns by
  dragging, and by a slider for keyboards and screen readers. It never turns by itself.
- **Side by side** means level. The head of the comparison uses `subgrid`, so its lines (photo, brand, name, button)
  are as high as the highest one in the row.

## Every window size

- **Room, not window.** Let rows wrap (`PageHeader`) or use container widths (`@container`, `@lg:`) as the carousel
  does, rather than `sm:`/`lg:`, when a block must fit where it is put.
- **Rows to swipe.** A long list of cards on a phone is one row (`rail`), a grid from 640 px.
- **Test:** `e2e/responsive.spec.ts` opens every page at nine sizes from 320 to 2560 px and fails if
  anything sticks out. A new page goes in its list.

## Fast pages

- **Keep the shell light.** Whatever `components/layout`, `providers` or `features/account` imports is
  downloaded before any page can start. No zod or react-hook-form there: `preferences.ts` checks its
  few fields by hand for this reason.
- **A form behind a button** is loaded when the button is pressed (`next/dynamic`), with a
  `CardSkeleton` in its place. Once loaded it stays mounted, also when closed: it holds the key that
  stops a second send. See `report-price.tsx`, `save-quote.tsx`, `contact-showroom.tsx`.
- **A page that reads its URL** needs `<Suspense>`; give it `fallback={<PageSkeleton title="…" />}`.
  Without one, the page is blank until all its JavaScript has arrived.
- **Ask for things at once**, not one after another, unless the second needs the first's answer.
- **Long menus use `IntentLink`**, which fetches a page when someone is about to open it. A plain
  `<Link>` fetches it as soon as it is on screen.
- `next dev` compiles each page on its first visit and is always slow. Judge speed on
  `npm run build && npm start`.
