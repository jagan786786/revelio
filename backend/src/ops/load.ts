/**
 * npm run load:test -- http://localhost:8080 [clients] [seconds]
 *
 * Buyers doing what buyers do, as fast as the API answers: compare showrooms (5 in 10), price a
 * car (3 in 10), check a quote (2 in 10), each for a random car, buyer and payment. Prints how
 * many requests a second it took and how long the slowest 5% waited. Only against a copy: never
 * the live API. Start that copy with TRUSTED_PROXY_HOPS=1: every request then counts as another
 * visitor's, or this would measure the rate limiter.
 */
import { OWNER_TYPES, PAYMENT_MODES } from "../shared/domain/purchase.js";

const [url = "", clients = "20", seconds = "30"] = process.argv.slice(2);
if (!URL.canParse(url)) {
  console.error("Usage: load.ts <the API's address> [clients] [seconds]");
  process.exit(1);
}
const get = async <T>(path: string) => (await (await fetch(`${url}${path}`)).json()) as T;
const pick = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)] as T;

const cars = (await get<{ data: { id: string }[] }>("/v1/variants")).data.map((car) => car.id);
const { places } = await get<{ places: { examples: { pincode: string }[] } }>("/v1/coverage");

const buyer = () => ({
  variantId: pick(cars),
  pincode: pick(places.examples).pincode,
  ownerType: pick(OWNER_TYPES),
  paymentMode: pick(PAYMENT_MODES),
});
const byte = () => String(1 + Math.floor(Math.random() * 254));
const visitor = () => ({ "x-forwarded-for": `10.${byte()}.${byte()}.${byte()}` });
const read = (path: string) =>
  fetch(`${url}${path}?${new URLSearchParams(buyer()).toString()}`, { headers: visitor() });
const actions = {
  compare: () => read("/v1/showrooms"),
  price: () => read("/v1/fair-price"),
  audit: () =>
    fetch(`${url}/v1/quote-audits`, {
      method: "POST",
      headers: { ...visitor(), "content-type": "application/json" },
      body: JSON.stringify({
        ...buyer(),
        lines: [
          { code: "ex_showroom", amountPaise: 15_25_000_00 },
          { code: "road_tax", amountPaise: 2_74_500_00 },
          { code: "insurance", amountPaise: 60_000_00 },
        ],
      }),
    }),
};
type Action = keyof typeof actions;
const MIX: Action[] = [
  ...Array<Action>(5).fill("compare"),
  ...Array<Action>(3).fill("price"),
  ...Array<Action>(2).fill("audit"),
];

const times: Record<Action, number[]> = { compare: [], price: [], audit: [] };
const failures: Record<string, number> = {};
const until = Date.now() + Number(seconds) * 1_000;
await Promise.all(
  Array.from({ length: Number(clients) }, async () => {
    while (Date.now() < until) {
      const action = pick(MIX);
      const start = performance.now();
      const outcome = await actions[action]().then(
        async (response) => {
          await response.arrayBuffer();
          return response.ok ? null : String(response.status);
        },
        () => "no answer",
      );
      times[action].push(performance.now() - start);
      if (outcome) failures[outcome] = (failures[outcome] ?? 0) + 1;
    }
  }),
);

const at = (sorted: number[], share: number) =>
  Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0);
const row = (all: number[]) => {
  const sorted = [...all].sort((a, b) => a - b);
  return {
    requests: sorted.length,
    "p50 ms": at(sorted, 0.5),
    "p95 ms": at(sorted, 0.95),
    "p99 ms": at(sorted, 0.99),
  };
};
const all = Object.values(times).flat();
console.table({
  ...Object.fromEntries(Object.entries(times).map(([k, t]) => [k, row(t)])),
  all: row(all),
});
console.log(
  `${clients} clients, ${seconds} s, ${String(Math.round(all.length / Number(seconds)))} requests a second. Failed: ${JSON.stringify(failures)}`,
);
