import type { AdminEnquiry, ContactLinks, Enquiry, EnquiryReceipt } from "./enquiries.types";

export type ApiEnquiry = {
  id: string;
  showroomId: string;
  showroomName: string;
  variantId: string;
  variantName: string;
  preferredContact: Enquiry["preferredContact"];
  message: string | null;
  status: Enquiry["status"];
  createdAt: string;
  saleReportedAt?: string | null;
  purchaseAnswer?: boolean | null;
};

export type ApiEnquiryReceipt = {
  enquiry: { id: string };
  showroom: { name: string };
  contactLinks: { call: string; whatsapp: string | null; email: string | null };
};

export function toEnquiry(api: ApiEnquiry): Enquiry {
  return {
    id: api.id,
    showroomId: api.showroomId,
    showroomName: api.showroomName,
    variantId: api.variantId,
    variantName: api.variantName,
    preferredContact: api.preferredContact,
    message: api.message,
    status: api.status,
    createdAt: api.createdAt,
    saleReported: Boolean(api.saleReportedAt),
    bought: api.purchaseAnswer ?? null,
  };
}

/**
 * Only links that open a phone call, WhatsApp or an email are ever put in an href. Anything
 * else (a `javascript:` URL, another site) is dropped, even if the API were to send it.
 */
const SAFE_LINK = {
  call: /^tel:\+?[0-9]{6,15}$/,
  whatsapp: /^https:\/\/wa\.me\/[0-9]{6,15}(\?text=[A-Za-z0-9%._~!*'()-]*)?$/,
  email: /^mailto:[^\s<>"]+$/,
} as const;

const keep = (kind: keyof typeof SAFE_LINK, link: string | null) =>
  link !== null && SAFE_LINK[kind].test(link) ? link : null;

export const safeWhatsAppLink = (link: string) => keep("whatsapp", link);

export function safeContactLinks(links: ApiEnquiryReceipt["contactLinks"]): ContactLinks {
  return {
    call: keep("call", links.call),
    whatsapp: keep("whatsapp", links.whatsapp),
    email: keep("email", links.email),
  };
}

export function toEnquiryReceipt(api: ApiEnquiryReceipt): EnquiryReceipt {
  return {
    enquiryId: api.enquiry.id,
    reference: api.enquiry.id.slice(0, 8).toUpperCase(),
    showroomName: api.showroom.name,
    links: safeContactLinks(api.contactLinks),
  };
}
export type ApiAdminEnquiry = ApiEnquiry & {
  buyerName: string;
  phone: string;
  consentedAt: string | null;
  statusChangedAt: string | null;
  closeReason: AdminEnquiry["closeReason"];
  showroomContact: Omit<AdminEnquiry["showroomContact"], "unconfirmed"> &
    Partial<Pick<AdminEnquiry["showroomContact"], "unconfirmed">>;
};

/**
 * An API from before contacts were confirmed (during a release) sends them all and doesn't say so.
 * Nothing vouches for them then, so they are held back here.
 */
function toShowroomContact(
  api: ApiAdminEnquiry["showroomContact"],
): AdminEnquiry["showroomContact"] {
  const { phone, whatsapp, email, unconfirmed } = api;
  if (unconfirmed) return { phone, whatsapp, email, unconfirmed };
  const onFile = (["email", "whatsapp"] as const).filter((channel) => api[channel]);
  return { phone, whatsapp: null, email: null, unconfirmed: onFile };
}

export const toAdminEnquiry = (api: ApiAdminEnquiry): AdminEnquiry => ({
  ...toEnquiry(api),
  buyerName: api.buyerName,
  phone: api.phone,
  consentedAt: api.consentedAt,
  statusChangedAt: api.statusChangedAt,
  closeReason: api.closeReason,
  showroomContact: toShowroomContact(api.showroomContact),
});
