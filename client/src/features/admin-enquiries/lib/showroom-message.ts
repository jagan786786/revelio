import type { AdminEnquiry, ContactChannel } from "@/services/fairquote";

const PREFERS: Record<ContactChannel, string> = {
  call: "a phone call",
  whatsapp: "WhatsApp",
  email: "email",
};

/** A WhatsApp chat with the showroom, with the enquiry written out and ready to send. */
export function whatsAppToShowroom(enquiry: AdminEnquiry, phone: string): string | null {
  const { whatsapp } = enquiry.showroomContact;
  if (!whatsapp) return null;
  const text = [
    `Hello ${enquiry.showroomName}, a FairQuote buyer would like to hear from you about the ${enquiry.variantName}.`,
    "",
    `Name: ${enquiry.buyerName}`,
    `Mobile: ${phone}`,
    `Prefers: ${PREFERS[enquiry.preferredContact]}`,
    ...(enquiry.message ? [`Message: ${enquiry.message}`] : []),
    `Reference: ${enquiry.id.slice(0, 8).toUpperCase()}`,
  ].join("\n");
  return `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
