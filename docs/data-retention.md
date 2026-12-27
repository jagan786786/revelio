# What we keep about people, and for how long

What the code does today, and what the owner still has to decide. The privacy policy
(`client/src/features/legal`) has to say the same. This is not legal advice: a lawyer reads both.

**Blanked** means that the name, number or text becomes empty and the row stays without the person, so
that counts and prices remain right. We never remove rows ([api-security.md](api-security.md#soft-delete-only)).

| What                                                                           | Kept until                                                                       | What does it                             |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------- |
| Enquiry: name, number, message, staff notes                                    | `ENQUIRY_KEEP_DAYS` after it was closed, or the account is closed                | Daily job                                |
| Test drive: name, number                                                       | `ENQUIRY_KEEP_DAYS` after the visit, or the account is closed                    | Daily job                                |
| An enquiry that nobody closes                                                  | For ever, or the account is closed. **So close them**                            | Staff, in the inbox                      |
| Price paid: where the invoice is, its number                                   | The buyer withdraws it, or closes the account                                    | At once                                  |
| Saved quotes, wrong price reports: names and free text                         | The account is closed, also for those the buyer removed before                   | At once                                  |
| Price checks, shortlist, notifications                                         | The account is closed. They hold no name                                         | At once                                  |
| Dealer: business, GSTIN, contact, papers                                       | The account of the person who applied is closed                                  | At once                                  |
| Invited dealer staff: display name                                             | They or, if they never came, the person who invited them closes the account      | At once                                  |
| What staff entered or decided                                                  | The record for ever; whose it was, until their account is closed (then "erased") | At once                                  |
| Sign-in at Clerk: email address, name, password                                | For ever: closing the account **locks** it there, it isn't removed               | **Delete locked users in Clerk by hand** |
| Emails sent                                                                    | As long as Brevo is set to keep them                                             | **Set it in Brevo**                      |
| Request counts in Redis (only with `REDIS_URL`): network address or account id | One minute                                                                       | Redis                                    |
| Logs: request ids, addresses of the network, no names, numbers or messages     | As long as the hosting keeps them                                                | **Set it at the hosting**                |
| Backups: everything above, as it was that day                                  | Until the file is deleted                                                        | **Delete them on the schedule below**    |

## What the owner decides

1. **`ENQUIRY_KEEP_DAYS`.** The production API doesn't start until it is set. `0` means for ever and
   has to be typed on purpose. 180 is a common start: long enough for a buyer who comes back.
2. **Backups**: how many days. A blanked number lives on in every older backup, so what we tell buyers
   is `ENQUIRY_KEEP_DAYS` plus this. 30 days of nightly backups is a common start.
3. **After a restore** from a backup, accounts closed since then are open again. Before letting buyers
   in, close them again: the list of closed accounts is in the database that broke, or in Clerk.
4. **Clerk**: closing an account locks the sign-in, so that a mistake can be undone. Decide after how many
   days you delete locked users in Clerk's dashboard; 30 is a common start. Until then their email
   address is still there, and the answer to "did you delete everything?" is no.
5. **Brevo and the hosting's logs**: the same number of days as the backups.

## When somebody asks

- "What do you have on me?" and "Delete it": Settings, Privacy and data. Both work without us,
  except for the email address at Clerk (above).
- Somebody without an account, for example a dealer's contact person: find them by hand, and write down
  what was done and when.
