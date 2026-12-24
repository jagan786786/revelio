# Pilot data for Hyderabad

Real cars, prices and showrooms to start with, in the format the admin pages upload. Collected on
**24 December 2026** from public pages. It is a starting point, not checked data: go through "Check
first" before buyers see it.

| File                  | Upload it on                          | Holds                                             |
| --------------------- | ------------------------------------- | ------------------------------------------------- |
| `cars.csv`            | Showrooms and cars                    | 13 cars: Hyundai Creta, Tata Nexon, Tata Nexon EV |
| `pincodes.csv`        | Areas (add RTO `TG-08` Medchal first) | 7 pincodes in west Hyderabad                      |
| `showrooms.csv`       | Showrooms and cars                    | 6 dealers                                         |
| `prices.csv`          | Publish prices                        | Ex-showroom prices, each with its page            |
| `quotes-template.csv` | Showroom quotes                       | Only the header: fill it from real proformas      |

Upload them in that order. The price page asks you to confirm each one, because a first price has
nothing to be compared with: that is the moment to look at the manufacturer's own list. Don't run
`npm run db:seed` on the real database; it adds the demo cars and made-up showrooms.

## Check first

- **Prices** are from ZigWheels, not from the manufacturers. Manufacturers often raise prices on 1
  January, so compare them again in the new year.
- **Showrooms**: ring each number. The KUN Hyundai ones are on the dealer's own page; the other three
  come from ZigWheels' dealer list. Email and WhatsApp are empty on purpose: with
  `SHOWROOM_ENQUIRY_EMAILS=on`, a wrong address sends a buyer's number to a stranger.
- **Left out**: Tata dealers that share the phone number +91 80452 48675 (it belongs to several
  companies, so probably to the directory), and the Mahindra Thar (ZigWheels says that the old one
  ended on 22 September 2026 and that a new one replaced it).
- **Pincode positions** are the middle of the area, by eye. They only decide the distance shown.

## Not here, because it can't be looked up

- **Dealer quotes.** Ask each showroom for a written proforma for one car, enter it, and have a second
  person approve it against the paper.
- **Paid invoices**, to compare our totals with (see the release checklist, FQ-006).
- **Insurers' quotes.** Our range (3.5% to 5.5%) comes from car websites.
