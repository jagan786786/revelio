import { describe, expect, it } from "vitest";

import type {
  EnquiryNotifier,
  EnquiryStatusChange,
} from "../../../../src/features/enquiries/models/enquiry.model.js";
import { CompositeEnquiryNotifier } from "../../../../src/features/enquiries/notifiers/composite-notifier.js";

const change: EnquiryStatusChange = {
  enquiryId: "e1",
  userId: "u1",
  status: "sent",
  showroomName: "Metro Motors",
  variantName: "Thar",
};

function recorder(log: string[], name: string, fail = false): EnquiryNotifier {
  return {
    enquiryCreated: () => Promise.resolve(),
    enquiryStatusChanged: () => {
      log.push(name);
      return fail ? Promise.reject(new Error(`${name} down`)) : Promise.resolve();
    },
  };
}

describe("CompositeEnquiryNotifier", () => {
  it("tells every notifier, even after one fails, then reports the failure", async () => {
    const log: string[] = [];
    const composite = new CompositeEnquiryNotifier(
      recorder(log, "email", true),
      recorder(log, "in-app"),
    );
    await expect(composite.enquiryStatusChanged(change)).rejects.toThrow("email down");
    expect(log).toEqual(["email", "in-app"]);
  });
});
