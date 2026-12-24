/**
 * FEATURE: enquiries. A signed-in buyer asks a showroom to get in touch about a car, and
 * gets call / WhatsApp / email links with the reference filled in.
 *
 *   routes/ → controllers/ → services/ → repositories/ · dto/ · models/ (types and the
 *   ShowroomDirectory and EnquiryNotifier ports) · notifiers/ · errors/
 */
import { defineFeature } from "../../shared/http/feature.js";
import { EmailReportController, type EmailReports } from "./controllers/email-report.controller.js";
import { EnquiryController } from "./controllers/enquiry.controller.js";
import { enquiryRoutes } from "./routes/enquiry.routes.js";
import type { EnquiryService } from "./services/enquiry.service.js";

export { BuyerEmail } from "./alerts/buyer-email.js";
export { blankOldEnquiries } from "./repositories/enquiry-retention.js";
export { NewEnquiryAlert } from "./alerts/new-enquiry-alert.js";
export { ShowroomEmail } from "./alerts/showroom-email.js";
export { createdEvent, statusChangedEvent } from "./dto/enquiry.request.js";
export { ENQUIRY_CREATED, ENQUIRY_STATUS_CHANGED } from "./models/enquiry.model.js";
export type {
  Enquiry,
  EnquiryNotifier,
  EnquiryStatusChange,
  ShowroomContact,
  ShowroomDirectory,
} from "./models/enquiry.model.js";
export { CompositeEnquiryNotifier } from "./notifiers/composite-notifier.js";
export { LoggingEnquiryNotifier } from "./notifiers/logging-notifier.js";
export { PostgresEnquiryRepository } from "./repositories/enquiry.pg-repository.js";
export { EnquiryForwarding } from "./services/enquiry-forwarding.js";
export { EnquiryService } from "./services/enquiry.service.js";

export type EnquiryDependencies = {
  enquiryService: EnquiryService;
  emailReports: EmailReports;
};

export const enquiryFeature = defineFeature<EnquiryDependencies>({
  name: "enquiries",
  register: (app, deps) => {
    enquiryRoutes(app, {
      controller: new EnquiryController(deps.enquiryService),
      emailReports: new EmailReportController(deps.emailReports),
    });
  },
});
