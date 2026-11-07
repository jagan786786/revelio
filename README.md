# FairQuote

Is your car quote fair? FairQuote helps first-time buyers in Hyderabad check a dealer's
on-road quote line by line — what you must pay by law, what's negotiable, and what you can refuse —
and compare showroom-level prices that aggregators don't show.

> Demo build: all prices, showrooms and quotes are mock data.

## Screens

| Route | What it does |
| --- | --- |
| `/` | Landing — upload a quote or calculate a fair price |
| `/quote-checker` | Upload → review extracted lines → fair-price comparison with savings |
| `/calculator` | Fair on-road price by variant, pincode, owner type and cash/loan |
| `/compare` | Showroom-wise prices near you (list / map), verified vs estimated |
| `/negotiation-pack` | Printable summary + script, share on WhatsApp |
| `/profile` | Demo phone/OTP sign-in and contributions |
| `/how-we-calculate` | Fixed / fair range / optional buckets and sources |

## Stack

Next.js 16 (App Router) · React 19 · Tailwind CSS v4 · shadcn/ui · Vitest

```
src/app/                    routes (one page.tsx per screen)
src/components/fairquote-app.tsx   screens + app frame (client components)
src/components/ui/          shadcn/ui primitives
src/services/fairquote-data.ts     all mock cars, charges, showrooms
src/services/fairquote.ts          typed async services (swap for live APIs)
```

## Development

```sh
bun install      # or: pnpm install
bun run dev      # http://localhost:3000
bun run build
bun run test
```
