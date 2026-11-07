# FairQuote implementation plan

## Product experience
- Replace the home placeholder with a polished, mobile-first FairQuote buyer workspace and bottom navigation; make all core actions usable.
- Build quote upload/review/results with demo processing, privacy messaging, item explanations, expandable negotiation guidance, and a sticky pack action.
- Add fair-price calculation, Hyderabad showroom comparison, shareable negotiation pack, contribution/profile mock sign-in, and a "How we calculate" explainer.

## Data and structure
- Keep all realistic Hyderabad mock cars, prices, rules, showrooms, and quote examples in one data module.
- Add typed, delayed mock services under `src/services` for fair pricing, quote upload, and showroom comparison.
- Use reusable price-line, price-section, showroom, confidence, and verdict UI patterns; preserve the requested visual direction and responsive two-column quote result on wide screens.

## Verification
- Add focused tests for mock price/rule calculations and route matching.
- Run relevant tests and inspect the current preview/build diagnostics; verify the main quote-review flow and desktop/mobile layouts.
