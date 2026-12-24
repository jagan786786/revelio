import { describe, expect, it } from "vitest";
import {
  closeReasonLabel,
  eventText,
  filterLabel,
  INBOX_FILTERS,
  statusLabel,
} from "@/features/admin-enquiries/lib/labels";

describe("inbox filters", () => {
  it("offers the three stages plus everything", () => {
    expect(INBOX_FILTERS).toEqual(["new", "sent", "closed", "all"]);
  });

  it("names each filter for a tab", () => {
    expect(INBOX_FILTERS.map((filter) => filterLabel[filter])).toEqual([
      "New",
      "Passed on",
      "Closed",
      "All",
    ]);
  });

  it("calls a status the same thing as the filter that finds it", () => {
    expect(statusLabel.new).toBe(filterLabel.new);
    expect(statusLabel.sent).toBe(filterLabel.sent);
    expect(statusLabel.closed).toBe(filterLabel.closed);
  });
});

describe("closeReasonLabel", () => {
  it("says in plain words why an enquiry was closed", () => {
    expect(closeReasonLabel).toEqual({
      bought: "Bought the car",
      not_interested: "Not interested any more",
      no_answer: "No answer",
      duplicate: "Sent twice",
      other: "Something else",
    });
  });
});

describe("eventText", () => {
  it.each([
    ["enquiry.sent", "Passed to the showroom"],
    ["enquiry.closed", "Closed"],
    ["enquiry.reopened", "Reopened"],
    ["enquiry.contact_viewed", "Buyer’s number viewed"],
  ])("reads %s as %s", (action, expected) => {
    expect(eventText(action)).toBe(expected);
  });

  it("shows an action it has no words for rather than nothing", () => {
    expect(eventText("enquiry.something_new")).toBe("enquiry.something_new");
  });
});
