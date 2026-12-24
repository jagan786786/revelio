import type { Business } from "@/config/business";
import { siteConfig } from "@/config/site";
import { LegalDocument, Section } from "./legal-document";

export function Terms({ business }: { business: Business }) {
  const { name, address, contactEmail } = business;
  return (
    <LegalDocument title="Terms of use">
      <p>
        These terms are between you and {name}, {address}, which runs {siteConfig.name}. By creating
        an account you agree to them.
      </p>
      <Section title="What FairQuote is">
        <p>
          We work out what a new car should cost on the road, and show quotes we collected from
          showrooms. We are not a dealer, an insurer or a lender: you buy from the showroom, and
          that contract is between you and it.
        </p>
      </Section>
      <Section title="Prices are estimates">
        <ul>
          <li>
            Taxes and fees are set by the authorities and can change. Prices, offers and waiting
            times are set by manufacturers, insurers and showrooms.
          </li>
          <li>
            A quote we show was given on the date beside it. The showroom decides whether it still
            holds.
          </li>
          <li>Check the final itemised proforma with the showroom before you pay anything.</li>
          <li>Nothing here is tax, legal or financial advice.</li>
        </ul>
      </Section>
      <Section title="Your account">
        <ul>
          <li>You are 18 or older, and what you tell us about yourself is true.</li>
          <li>
            Keep your password to yourself, and tell us if someone else has used your account.
          </li>
          <li>Send enquiries only for yourself, or for someone who asked you to.</li>
          <li>
            Don’t copy our data in bulk, try to get into other people’s accounts, or get in the way
            of the service. We may close an account that does.
          </li>
          <li>You can delete your account at any time in Settings.</li>
        </ul>
      </Section>
      <Section title="Our responsibility">
        <p>
          We take care to be right, but can’t promise that every figure is, or that the service is
          always available. As far as the law allows, we aren’t responsible for a loss that comes
          from relying on an estimate, or for what a showroom does. Nothing here takes away rights
          that the law gives you as a consumer.
        </p>
      </Section>
      <Section title="Changes, law and contact">
        <p>
          When we change these terms, the date at the top changes too. Indian law applies, and the
          courts of {siteConfig.region} decide disputes. Write to us at{" "}
          <a href={`mailto:${contactEmail}`} className="text-primary hover:underline">
            {contactEmail}
          </a>
          .
        </p>
      </Section>
    </LegalDocument>
  );
}
