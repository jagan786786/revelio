import Link from "next/link";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteTabs } from "@/components/layout/site-tabs";
import { SIGN_BUTTON, SignPage } from "@/components/shared/sign-page";
import { routes } from "@/config/navigation";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
      <SiteHeader />
      <main id="main" className="flex flex-1 flex-col">
        <SignPage
          title="This road ends here"
          text="We found no page at this address. It may have moved, or there is a typing mistake in it."
        >
          <Link href={routes.home} className={SIGN_BUTTON.main}>
            Go home
          </Link>
          <Link href={routes.cars} className={SIGN_BUTTON.other}>
            See all cars
          </Link>
        </SignPage>
      </main>
      <SiteFooter />
      <SiteTabs />
    </div>
  );
}
