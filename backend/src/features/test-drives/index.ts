/** FEATURE: test-drives. Fixed times for a branch's demo cars; a buyer takes one, moves it, or not. */
import { defineFeature } from "../../shared/http/feature.js";
import { TestDriveController } from "./controllers/test-drive.controller.js";
import { testDriveRoutes } from "./routes/test-drive.routes.js";
import type { TestDriveService } from "./services/test-drive.service.js";

export { changedEvent } from "./dto/test-drive.dto.js";
export { TEST_DRIVE_CHANGED } from "./models/test-drive.model.js";
export type { TestDriveChange, TestDriveNews } from "./models/test-drive.model.js";
export { PostgresTestDriveRepository } from "./repositories/test-drive.pg-repository.js";
export { cancelTestDrivesOfClosedAccount } from "./repositories/test-drive-closing.js";
export { blankOldTestDrives } from "./repositories/test-drive-retention.js";
export { TestDriveService } from "./services/test-drive.service.js";

export type TestDriveDependencies = { testDriveService: TestDriveService };

export const testDriveFeature = defineFeature<TestDriveDependencies>({
  name: "test-drives",
  register: (app, { testDriveService }) => {
    testDriveRoutes(app, { controller: new TestDriveController(testDriveService) });
  },
});
