import { redirect } from "next/navigation";

import { routes } from "@/config/navigation";

/** The old account page: profile and sign-out now live in Settings. */
export default function Page() {
  redirect(routes.settings);
}
