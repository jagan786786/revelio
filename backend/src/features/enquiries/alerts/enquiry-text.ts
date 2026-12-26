/** An enquiry written out for its showroom: the same facts by email and on WhatsApp. */
import type { ContactChannel } from "../../../shared/domain/contact.js";
import type { AdminEnquiry } from "../models/enquiry.model.js";

const PREFERS: Record<ContactChannel, string> = {
  call: "a phone call",
  whatsapp: "WhatsApp",
  email: "email (ask for the address when you call)",
};

export const referenceOf = (enquiry: Pick<AdminEnquiry, "id">) =>
  enquiry.id.slice(0, 8).toUpperCase();

export const enquiryLines = (enquiry: AdminEnquiry): string[] => [
  `Name: ${enquiry.buyerName}`,
  `Mobile: ${enquiry.phone}`,
  `Prefers: ${PREFERS[enquiry.preferredContact]}`,
  ...(enquiry.message ? [`Message: ${enquiry.message}`] : []),
  `Reference: ${referenceOf(enquiry)}`,
];

/** A WhatsApp chat with the showroom, ready to send. Encoded, so nothing breaks out of the URL. */
export function whatsAppToShowroom(enquiry: AdminEnquiry, whatsapp: string): string {
  const text = [
    `Hello ${enquiry.showroomName}, a FairQuote buyer would like to hear from you about the ${enquiry.variantName}.`,
    "",
    ...enquiryLines(enquiry),
  ].join("\n");
  return `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
