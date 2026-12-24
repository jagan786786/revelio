import { describe, expect, it } from "vitest";
import {
  EnquiryShowroomNotFoundError,
  IdempotencyKeyReusedError,
  OfferNotForThisEnquiryError,
} from "../../../../src/features/enquiries/errors/enquiry.errors.js";
import type {
  EnquiryNotifier,
  EnquiryStatusChange,
  NewEnquiry,
} from "../../../../src/features/enquiries/models/enquiry.model.js";
import { InMemoryEnquiryRepository } from "../../../../src/features/enquiries/testing/in-memory-enquiry-repository.js";
import { EnquiryService } from "../../../../src/features/enquiries/services/enquiry.service.js";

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
  const offer = { id: 1, showroomId: input.showroomId, variantId: input.variantId };
  const showrooms = {
    findContact: (showroomId: string) =>
      Promise.resolve(
        showroomId === offer.showroomId
          ? {
              showroomId,
              showroomName: "Near Motors",
              variantName: "Thar",
              phone: "+919849000001",
              whatsapp: null,
              email: null,
            }
          : null,
      ),
  };
  const notified: string[] = [];
  const changes: EnquiryStatusChange[] = [];
  const errors: unknown[] = [];
  const service = new EnquiryService(
    new InMemoryEnquiryRepository([offer]),
    showrooms,
    notifier ?? {
      enquiryCreated: (enquiry) => {
        notified.push(enquiry.id);
        return Promise.resolve();
      },
      enquiryStatusChanged: (change) => {
        changes.push(change);
        return Promise.resolve();
      },
    },
    (error) => errors.push(error),
  );
  return { service, notified, changes, errors };
}

const everything = { status: null, search: null, showroomId: null };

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
      enquiryStatusChanged: () => Promise.resolve(),
    });
    const receipt = await service.create(input);
    expect(receipt.created).toBe(true);
    expect(errors).toHaveLength(1);
  });
});

describe("admin inbox: moving an enquiry on", () => {
  it("goes new → sent → closed and tells the buyer each time", async () => {
    const { service, changes } = setup();
    const { enquiry } = await service.create(input);

    expect((await service.changeStatus(enquiry.id, "sent", { by: "admin" })).status).toBe("sent");
    expect((await service.changeStatus(enquiry.id, "closed", { by: "admin" })).status).toBe(
      "closed",
    );
    expect(changes.map((c) => [c.userId, c.status])).toEqual([
      [input.userId, "sent"],
      [input.userId, "closed"],
    ]);
  });

  it("refuses to move a closed enquiry (409), and says where it is now", async () => {
    const { service } = setup();
    const { enquiry } = await service.create(input);
    await service.changeStatus(enquiry.id, "closed", { by: "admin" });
    await expect(service.changeStatus(enquiry.id, "sent", { by: "admin" })).rejects.toMatchObject({
      status: 409,
      code: "status_not_allowed",
    });
  });

  it("404s an unknown enquiry", async () => {
    const { service } = setup();
    await expect(
      service.changeStatus("00000000-0000-4000-8000-000000000000", "sent", { by: "admin" }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("lists every buyer's enquiries, filtered by status", async () => {
    const { service } = setup();
    const { enquiry } = await service.create(input);
    await service.create({ ...input, userId: "user_2", idempotencyKey: "second-key-1" });
    await service.changeStatus(enquiry.id, "sent", { by: "admin" });
    expect((await service.listInbox(everything)).enquiries).toHaveLength(2);
    expect(
      (await service.listInbox({ ...everything, status: "sent" })).enquiries.map((e) => e.id),
    ).toEqual([enquiry.id]);
  });
});
