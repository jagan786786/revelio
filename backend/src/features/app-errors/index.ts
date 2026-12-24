/**
 * FEATURE: app-errors. The app tells us when a page broke in someone's browser, so it reaches the
 * log, the metrics and the on-call owner like an error of our own. Nothing is stored.
 *
 *   routes/ → controllers/ · dto/ (the report, with personal data taken out)
 */
import { defineFeature } from "../../shared/http/feature.js";
import { AppErrorController, type CountAppError } from "./controllers/app-error.controller.js";
import { appErrorRoutes } from "./routes/app-error.routes.js";

export type AppErrorDependencies = { countAppError: CountAppError };

export const appErrorFeature = defineFeature<AppErrorDependencies>({
  name: "app-errors",
  register: (app, deps) => {
    appErrorRoutes(app, { controller: new AppErrorController(deps.countAppError) });
  },
});
