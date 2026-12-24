import type { Permission } from "@/lib/permissions";
import type { Role } from "@/lib/roles";

/** Everything the API holds about the buyer (GET /v1/me/data). */
export type PersonalDataExport = {
  userId: string;
  exportedAt: string;
  records: Record<string, unknown[]>;
};

/** GET /v1/me: who the API says we are, and what this session may do. */
export type ApiMe = {
  userId: string;
  role: Role;
  sessionId: string | null;
  permissions: Permission[];
};
