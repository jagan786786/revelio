import { z } from "zod";
import { STAFF_ROLES } from "../../../shared/auth/token-verifier.js";

export const newMemberBody = z.strictObject({ email: z.email(), role: z.enum(STAFF_ROLES) });
export const memberParams = z.object({ userId: z.string().regex(/^user_[A-Za-z0-9]+$/) });
/** "user" takes staff access away; they keep their buyer account. */
export const roleBody = z.strictObject({ role: z.enum([...STAFF_ROLES, "user"]) });
