import { describe, expect, it } from "vitest";
import { InMemoryShowroomRepository } from "../../showrooms/testing/in-memory-showroom-repository.js";
import {
  EnquiryShowroomNotFoundError,
  IdempotencyKeyReusedError,
  OfferNotForThisEnquiryError,
} from "../errors/enquiry.errors.js";
import type { EnquiryNotifier, NewEnquiry } from "../models/enquiry.model.js";
import { InMemoryEnquiryRepository } from "../testing/in-memory-enquiry-repository.js";
import { EnquiryService } from "./enquiry.service.js";

const input: NewEnquiry = {
  userId: "user_buyer",
  idempotencyKey: "key-12345678",
  showroomId: "near-motors",
  variantId: "thar-lx-4wd-at",
  offerId: 1,
  buyerName: "Sai",
  phone: "+919849000000",
  preferredContact: "whatsapp",
  message: null,
};

function setup(notifier?: EnquiryNotifier) {
  const showrooms = new InMemoryShowroomRepository();
  const notified: string[] = [];
  const errors: unknown[] = [];
  const service = new EnquiryService(
    new InMemoryEnquiryRepository(showrooms.offers),
    showrooms,
    notifier ?? {
      enquiryCreated: (enquiry) => {
        notified.push(enquiry.id);
        return Promise.resolve();
      },
    },
    (error) => errors.push(error),
  );
  return { service, notified, errors };
}

describe("EnquiryService.create", () => {
  it("stores once per Idempotency-Key and notifies once", async () => {
    const { service, notified } = setup();
    const first = await service.create(input);
    const replay = await service.create(input);
    expect(first.created).toBe(true);
    expect(replay.created).toBe(false);
    expect(replay.enquiry.id).toBe(first.enquiry.id);
    expect(notified).toEqual([first.enquiry.id]);
    expect(first.contact.showroomName).toBe("Near Motors");
  });

  it("refuses a reused key for a different enquiry", async () => {
    const { service } = setup();
    await service.create(input);
    await expect(service.create({ ...input, message: "different" })).rejects.toBeInstanceOf(
      IdempotencyKeyReusedError,
    );
  });

  it("keeps each buyer's keys separate", async () => {
    const { service } = setup();
    const mine = await service.create(input);
    const theirs = await service.create({ ...input, userId: "user_other" });
    expect(theirs.created).toBe(true);
    expect(theirs.enquiry.id).not.toBe(mine.enquiry.id);
    expect(await service.listMine("user_buyer")).toHaveLength(1);
  });

  it("checks the showroom and the offer", async () => {
    const { service } = setup();
    await expect(service.create({ ...input, showroomId: "nope" })).rejects.toBeInstanceOf(
      EnquiryShowroomNotFoundError,
    );
    await expect(service.create({ ...input, offerId: 2 })).rejects.toBeInstanceOf(
      OfferNotForThisEnquiryError,
    );
  });

  it("still succeeds when the notifier fails (the enquiry is stored)", async () => {
    const { service, errors } = setup({
      enquiryCreated: () => Promise.reject(new Error("smtp down")),
    });
    const receipt = await service.create(input);
    expect(receipt.created).toBe(true);
    expect(errors).toHaveLength(1);
  });
});
