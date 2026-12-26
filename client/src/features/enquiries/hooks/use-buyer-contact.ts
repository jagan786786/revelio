"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { useAccount } from "@/features/account";
import { enquirySchema, type EnquiryOutput, type EnquiryValues } from "../lib/schema";

/**
 * The form behind <BuyerContactForm>. A buyer's name and number live only in its memory and in the
 * request; nothing goes to browser storage.
 */
export function useBuyerContact() {
  const { account } = useAccount();
  return useForm<EnquiryValues, unknown, EnquiryOutput>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      buyerName: account?.fullName ?? "",
      phone: "",
      preferredContact: "call",
      message: "",
      consent: false,
    },
  });
}
