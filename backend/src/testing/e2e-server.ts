/**
 * npm run e2e:api: the real API on a throwaway Postgres with the test cars and showrooms, for the app's
 * browser tests (client/e2e). Only the sign-in is faked: "admin-token", "user-token"… (test-app.ts).
 * Needs TEST_DATABASE_URL. The database is dropped when it stops.
 */
import { loadPlaces } from "../ops/places.js";
import { createIntegrationApp } from "./integration-app.js";

const PORT = Number(process.env.E2E_API_PORT ?? 8099);
const api = await createIntegrationApp({
  CORS_ALLOWED_ORIGINS: process.env.E2E_APP_ORIGIN ?? "http://localhost:3199",
});
// Every pincode buyers can choose, as `npm run db:migrate` loads them.
await loadPlaces(api.pool);
await api.app.listen({ port: PORT, host: "127.0.0.1" });
console.log(`API for browser tests on http://localhost:${String(PORT)}`);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void api.close().then(() => process.exit(0)));
}
