import type { Business } from "@/config/business";
import { siteConfig } from "@/config/site";
import { LegalDocument, Section } from "./legal-document";

/**
 * What the code really does with personal data. When that changes (a new provider, something new
 * that is stored or sent), this page changes with it: docs/release-checklist.md.
 */
export function PrivacyPolicy({ business }: { business: Business }) {
  const { name, address, contactPerson, contactEmail } = business;
  return (
    <LegalDocument title="Privacy policy">
      <p>
        {siteConfig.name} is run by {name}, {address}. This page says what we know about you, why,
        who else sees it, and how to get it back or have it removed.
      </p>
      <Section title="What we keep">
        <ul>
          <li>Your account: name, email address and, if you sign in with Google, your picture.</li>
          <li>Your buying preferences: pincode, kind of buyer, payment and budget.</li>
          <li>
            Cars you priced, quotes you saved, your shortlist and the prices you reported, so that
            you can find them again.
          </li>
          <li>
            Enquiries you send to a showroom: your name, mobile number, how you want to be contacted
            and your message.
          </li>
          <li>
            Private price requests: the car, your pincode and how you buy, what showrooms answered
            and which one you chose. Test drives you book: your name, mobile number and the time.
          </li>
          <li>
            What you paid for your car, only if you choose to share it: the amounts, dates, showroom
            and which paper shows it. We check it and use it in our market figures without your
            name. Take it back at any time and it no longer counts.
          </li>
          <li>
            If you sell cars through us: your business name, GSTIN, contact person and number, where
            your papers are, and who works at your branches.
          </li>
          <li>Notifications we showed you, and which ones you want.</li>
          <li>
            Technical records: your IP address and the pages asked for, and what went wrong when a
            page breaks. We use them to keep the service safe and working.
          </li>
        </ul>
      </Section>
      <Section title="Why">
        <p>
          To show you prices, to pass on the enquiries you ask us to, to tell you what happened to
          them, and to protect the service. We don’t sell your data or show you advertising.
        </p>
      </Section>
      <Section title="Who else sees it">
        <ul>
          <li>
            A showroom gets your name, number and message only when you send it an enquiry and agree
            to that. What it does with them afterwards is its own responsibility.
          </li>
          <li>
            When you ask several showrooms for a private price, they see the car, your pincode and
            how you buy, but not who you are. The one whose price you choose gets your name and
            number, once you agree. The same goes for the showroom where you book a test drive.
          </li>
          <li>
            Where a showroom’s own people work with FairQuote, each time one opens your number, it
            is recorded.
          </li>
          <li>
            Our staff see an enquiry to pass it on. Each time one opens your number, it is recorded.
          </li>
          <li>
            Companies that work for us: Clerk (accounts and sign-in), Brevo (email), Cloudflare
            (keeps robots out at sign-up) and the companies that host our servers. Some of them
            handle data outside India.
          </li>
          <li>
            OpenStreetMap, only when you open the map of showrooms: your browser loads the map from
            it, so it sees your IP address and which area you look at.
          </li>
          <li>Authorities, when the law requires it.</li>
        </ul>
      </Section>
      <Section title="Your location">
        <p>
          We ask your browser where you are only when you press “Use my current location” or the
          location button beside a pincode. We use it, rounded to about a kilometre, to find your
          pincode, and don’t keep it. The pincode you choose is kept with your account or, before
          you sign in, only in your browser.
        </p>
      </Section>
      <Section title="In your browser">
        <p>
          We use the cookies that keep you signed in, and keep your current price check in your
          browser. It is removed when you sign out. We use no advertising or tracking cookies.
        </p>
      </Section>
      <Section title="How long">
        <p>
          While you have an account. When you delete it, we remove your name, number and messages
          from your enquiries and test drives and hide the rest, and you can’t sign in any more.
          Backups keep older copies for a limited time.
        </p>
      </Section>
      <Section title="What you can do">
        <ul>
          <li>See and download everything we hold: Settings, Privacy and data.</li>
          <li>Correct your name and preferences: Settings.</li>
          <li>Delete your price history or your account: Settings, Privacy and data.</li>
          <li>
            Take back your agreement to share your number, name someone to act for you, or complain:
            write to us. If our answer doesn’t help, you can complain to the Data Protection Board
            of India.
          </li>
        </ul>
      </Section>
      <Section title="Who to write to">
        <p>
          {contactPerson}, {name}, {address}.{" "}
          <a href={`mailto:${contactEmail}`} className="text-primary hover:underline">
            {contactEmail}
          </a>
        </p>
      </Section>
      <p>{siteConfig.name} is for people aged 18 and over.</p>
    </LegalDocument>
  );
}
