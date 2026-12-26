/**
 * DTO (out): enquiries as JSON, and the links that open a call, a WhatsApp chat or an email
 * to the showroom with the enquiry reference filled in.
 */
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryReceipt,
  EnquirySummary,
  ShowroomContact,
} from "../models/enquiry.model.js";

export function toEnquiryJson(enquiry: Enquiry) {
  return {
    id: enquiry.id,
    showroomId: enquiry.showroomId,
    variantId: enquiry.variantId,
    offerId: enquiry.offerId,
    buyerName: enquiry.buyerName,
    phone: enquiry.phone,
    preferredContact: enquiry.preferredContact,
    message: enquiry.message,
    status: enquiry.status,
    createdAt: enquiry.createdAt,
  };
}

/** GET /v1/admin/enquiries: what an admin needs to pass the enquiry on, and when consent was given. */
export function toAdminEnquiryJson(enquiry: AdminEnquiry) {
  return {
    ...toEnquirySummaryJson(enquiry),
    // Asked for one by one (POST …/contact), so the log knows who saw which number.
    phone: maskPhone(enquiry.phone),
    consentedAt: enquiry.consentedAt,
    statusChangedAt: enquiry.statusChangedAt,
    closeReason: enquiry.closeReason,
    showroomEmailFailed: enquiry.showroomEmailFailed,
    showroomContact: toContactJson(enquiry.showroomContact),
  };
}

/**
 * Staff send the buyer's details to what they find here, so it holds only what the showroom has
 * confirmed. `unconfirmed` says what is on file but held back.
 */
function toContactJson(contact: AdminEnquiry["showroomContact"]) {
  const { phone, email, whatsapp, emailConfirmed, whatsappConfirmed } = contact;
  return {
    phone,
    email: emailConfirmed ? email : null,
    whatsapp: whatsappConfirmed ? whatsapp : null,
    unconfirmed: [
      ...(email && !emailConfirmed ? ["email"] : []),
      ...(whatsapp && !whatsappConfirmed ? ["whatsapp"] : []),
    ],
  };
}

/** "+919849012345" → "+91••••••2345": enough to recognise a caller, not to ring one. */
function maskPhone(phone: string): string {
  return `${phone.slice(0, 3)}${"•".repeat(Math.max(0, phone.length - 7))}${phone.slice(-4)}`;
}

/** GET /v1/enquiries: each enquiry with the names the list shows. */
export function toEnquirySummaryJson(summary: EnquirySummary) {
  return {
    ...toEnquiryJson(summary),
    showroomName: summary.showroomName,
    variantName: summary.variantName,
    saleReportedAt: summary.saleReportedAt,
    purchaseAnswer: summary.purchaseAnswer,
  };
}

/** Every value is encoded, so nothing in a name or message can break out of the URL. */
export function contactLinks(contact: ShowroomContact, enquiry: Enquiry) {
  const reference = enquiry.id.slice(0, 8).toUpperCase();
  const text = `Hi ${contact.showroomName}, I'm interested in the ${contact.variantName}. FairQuote enquiry ${reference}.`;
  return {
    call: `tel:${contact.phone}`,
    whatsapp: contact.whatsapp
      ? `https://wa.me/${contact.whatsapp.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`
      : null,
    email: contact.email
      ? `mailto:${contact.email}?subject=${encodeURIComponent(`Enquiry ${reference}: ${contact.variantName}`)}&body=${encodeURIComponent(text)}`
      : null,
  };
}

export function toReceiptJson(receipt: EnquiryReceipt) {
  return {
    enquiry: toEnquiryJson(receipt.enquiry),
    showroom: {
      id: receipt.contact.showroomId,
      name: receipt.contact.showroomName,
      phone: receipt.contact.phone,
      whatsapp: receipt.contact.whatsapp,
      email: receipt.contact.email,
    },
    contactLinks: contactLinks(receipt.contact, receipt.enquiry),
  };
}
