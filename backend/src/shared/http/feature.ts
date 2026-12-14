/**
 * The contract every feature follows. A feature's `index.ts` exports one of these; routes.ts
 * calls `register` for each. Inside, the feature builds its controller from the services it
 * is given and mounts its routes, so adding a feature never touches another one.
 */
import type { FastifyInstance } from "fastify";

export type Feature<Deps> = {
  /** Short name, used in logs. */
  name: string;
  register: (app: FastifyInstance, deps: Deps) => void;
};

export function defineFeature<Deps>(feature: Feature<Deps>): Feature<Deps> {
  return feature;
}
