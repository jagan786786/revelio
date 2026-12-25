/**
 * npm run alerts:test: sends a test alert the way a real one goes out, so you know that it
 * reaches the person on call. Run it after setting ON_CALL_EMAILS, and when that person changes.
 */
import { loadConfig } from "../config/env.js";
import { BrevoEmailSender } from "../shared/email/brevo-email-sender.js";
import { createLogger } from "../shared/logging/logger.js";
import { OnCall } from "../shared/monitoring/on-call.js";

const config = loadConfig();
if (!config.email || config.onCallEmails.length === 0) {
  console.error("Set ON_CALL_EMAILS, BREVO_API_KEY and EMAIL_FROM first: nobody would be told.");
  process.exit(1);
}
const onCall = new OnCall(createLogger(config), new BrevoEmailSender(config.email), {
  recipients: config.onCallEmails,
  environment: config.env,
});
await onCall.notify({
  name: "test_alert",
  status: "test",
  message: "This is a test. All is well.",
  at: new Date(),
});
console.log(`Sent to ${String(config.onCallEmails.length)} address(es). Check that it arrived.`);
