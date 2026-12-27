/**
 * npm run smoke:test -- https://api.example.com: is this release fit to be used? Run it right after a
 * release, on staging first. Only reads, as a visitor who isn't signed in: it makes no enquiry and
 * needs no account. Ends with 1 if anything is wrong, so a release script can stop.
 */
const [address = ""] = process.argv.slice(2);
if (!URL.canParse(address)) {
  console.error("Usage: smoke.ts <the API's address>");
  process.exit(1);
}

type Reply = { status: number; body: unknown; headers: Headers };
async function get(path: string): Promise<Reply> {
  const response = await fetch(new URL(path, address), { signal: AbortSignal.timeout(10_000) });
  const text = await response.text();
  const isJson = response.headers.get("content-type")?.includes("json") ?? false;
  return {
    status: response.status,
    body: isJson ? JSON.parse(text) : text,
    headers: response.headers,
  };
}
const expectStatus = (reply: Reply, ...right: number[]) => {
  if (!right.includes(reply.status)) {
    throw new Error(
      `${String(reply.status)} instead of ${right.join(" or ")}: ${JSON.stringify(reply.body)}`,
    );
  }
};

const NEEDS_SIGN_IN = [
  ...["/v1/me", "/v1/enquiries", "/v1/saved-quotes", "/v1/purchase-reports", "/v1/dealer"],
];
/** 403 is right too: with ADMIN_ALLOWED_CIDRS, whoever is outside isn't even asked to sign in. */
const FOR_STAFF = [
  ...["/v1/admin/enquiries", "/v1/admin/dealer-applications", "/v1/admin/purchase-reports"],
  ...["/v1/admin/market/reviews", "/v1/admin/activity"],
];
const checks: Readonly<Record<string, () => Promise<void>>> = {
  "it runs, and its database answers": async () => {
    expectStatus(await get("/healthz"), 200);
    expectStatus(await get("/readyz"), 200);
  },
  "its numbers need the token": async () => {
    expectStatus(await get("/metrics"), 401);
  },
  "a car has a price that adds up": async () => {
    const coverage = await get("/v1/coverage");
    expectStatus(coverage, 200);
    const { places, cars } = coverage.body as {
      places: { examples: { pincode: string }[] };
      cars: unknown[];
    };
    const variants = (await get("/v1/variants")).body as { data: { id: string }[] };
    const [place, car] = [places.examples[0], variants.data[0]];
    if (!place || !car || cars.length === 0) throw new Error("no car or no pincode is covered");
    const query = new URLSearchParams({
      ...{
        variantId: car.id,
        pincode: place.pincode,
        ownerType: "individual",
        paymentMode: "cash",
      },
    });
    const price = await get(`/v1/fair-price?${query.toString()}`);
    expectStatus(price, 200);
    const { fixed } = price.body as {
      fixed: { lines: { amountPaise: number }[]; totalPaise: number };
    };
    const sum = fixed.lines.reduce((total, line) => total + line.amountPaise, 0);
    if (sum !== fixed.totalPaise || sum <= 0) throw new Error("the lines don't make the total");
  },
  "a market figure never comes from fewer than five dealers": async () => {
    const cities = (await get("/v1/market/cities")).body as { data: { id: string }[] };
    const variants = (await get("/v1/variants")).body as { data: { id: string }[] };
    for (const { id: city } of cities.data.slice(0, 3)) {
      for (const { id: variantId } of variants.data.slice(0, 5)) {
        const query = new URLSearchParams({ city, variantId, metric: "payable" });
        const trend = await get(`/v1/market/trends?${query.toString()}`);
        expectStatus(trend, 200);
        const { periods } = trend.body as {
          periods: { valuePaise: number | null; dealers: number | null }[];
        };
        const wrong = periods.some(({ valuePaise, dealers }) =>
          valuePaise === null ? dealers !== null : (dealers ?? 0) < 5,
        );
        if (wrong) throw new Error(`${city}, ${variantId}`);
      }
    }
  },
  "what is private asks for a sign-in": async () => {
    for (const path of NEEDS_SIGN_IN) expectStatus(await get(path), 401);
    for (const path of FOR_STAFF) expectStatus(await get(path), 401, 403);
  },
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  try {
    await check();
    console.log(`ok      ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAILED  ${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (failed > 0) process.exitCode = 1;
