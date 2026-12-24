import {
  safeContactLinks,
  toEnquiryReceipt,
} from "@/services/fairquote/enquiries/enquiries.mapper";
import { describe, expect, it } from "vitest";

describe("contact links", () => {
  it("keeps call, WhatsApp and email links", () => {
    const links = {
      call: "tel:+914012345678",
      whatsapp: "https://wa.me/919849012345?text=Hi%20Metro%20Motors",
      email: "mailto:sales@metro.example?subject=Enquiry%20AB12",
    };
    expect(safeContactLinks(links)).toEqual(links);
  });

  it("drops anything that could run script or leave for another site", () => {
    expect(
      safeContactLinks({
        call: "javascript:alert(1)",
        whatsapp: "https://evil.example/wa.me/9198",
        email: 'mailto:x"><script>',
      }),
    ).toEqual({ call: null, whatsapp: null, email: null });
  });

  it("gives the receipt a short reference", () => {
    const receipt = toEnquiryReceipt({
      enquiry: { id: "ab12cd34-0000-4000-8000-000000000000" },
      showroom: { name: "Metro Motors" },
      contactLinks: { call: "tel:+914012345678", whatsapp: null, email: null },
    });
    expect(receipt.reference).toBe("AB12CD34");
  });
});
