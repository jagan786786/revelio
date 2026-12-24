import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { NotificationsPanel } from "@/features/settings/components/notifications-panel";

const all = { priceDrops: true, enquiryUpdates: true, weeklyDigest: true, whatsappTips: true };

it("offers only the notifications that are really sent", () => {
  render(<NotificationsPanel notifications={all} onSave={() => Promise.resolve()} live />);
  const names = screen.getAllByRole("switch").map((item) => item.getAttribute("aria-labelledby"));
  expect(names).toEqual(["notify-priceDrops", "notify-enquiryUpdates"]);
});
