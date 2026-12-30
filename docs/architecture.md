# Architecture

## One month, step by step

```mermaid
sequenceDiagram
  actor C as Caretaker
  actor L as Landlord
  actor T as Tenant
  participant D as Dirisha
  participant B as Database
  C->>D: Types the meters, also without internet
  D->>B: save_readings, checks each number
  L->>D: Make the bills
  D->>B: make_bills, one bill for each home and month
  D->>T: Bill by email, notice on the phone
  T->>L: Pays by M-Pesa, straight to the landlord
  T->>D: Sends the message or a screenshot
  D->>B: send_proof. Nothing counts yet
  L->>D: Looks at the own phone, then confirms
  D->>B: answer_proof, which makes the payment
  D->>T: Receipt
```

## Tables

```mermaid
erDiagram
  accounts ||--o{ members : "owner, manager, caretaker"
  accounts ||--o{ buildings : ""
  buildings ||--o{ units : "homes, each with its kind"
  units ||--o{ tenancies : "one at a time"
  units ||--o{ readings : "one a month for each meter"
  units ||--o{ issues : "repairs"
  tenancies ||--o{ bills : "one a month"
  tenancies ||--o{ payments : ""
  tenancies ||--o{ proofs : "wait for the landlord"
  tenancies ||--o{ files : "contracts"
  tenancies ||--o{ moves : "moving out, damage, deposit"
  buildings ||--o{ costs : ""
  accounts ||--o{ notices : "each sent once"
  accounts ||--o{ events : "history"
```

Every table carries `account_id`. Row level security compares it with the memberships of the person who asks. Tables with amounts are closed to caretakers. Tenants read no table at all: `my_home` gives them their own home and nothing else.

## One ledger

`private.charges` lists what a tenancy owes: what was open before, each bill, damage. `private.credits` lists what came in. `private.parts` lays one over the other, oldest charge first. Balance, late, the map, the dashboard, all reports and the reminders are read from there.

`books` hands the ledger of an account to the reports page once. `src/lib/report.ts` is plain arithmetic without a browser or a database, so filters answer at once and `tests/report.test.mjs` can prove that every report adds up to the same money.

## Functions that change money

| Function                        | Promise                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `make_bills`                    | A home is billed once a month, also when the button is pressed twice. Prices are copied, so a new price changes no old bill |
| `add_payment`, `answer_proof`   | The same form is saved once. The same M-Pesa code is refused twice                                                          |
| `settle_move`                   | Deposit, damage and open bills end at zero, or the rest stays open                                                          |
| `cancel_bill`, `cancel_payment` | Need a reason. The paper stays, marked as cancelled                                                                         |
| `open_paper`                    | Gives exactly one bill or receipt to whoever has its link                                                                   |

Numbers of bills and receipts run without gaps, because the account row is locked while they are made.

## Notices and reminders

Whatever happens writes a row in `notices`. After the answer has gone back to the person, `src/lib/notify.ts` takes the rows that were not sent and sends them by push and email. `take_notices` hands out each row once, also when two servers ask at the same moment. When the mail server does not answer, the email is tried again, three times in all.

Every morning at eight in Nairobi `/api/cron` calls `morning`: reminders before and after rent is due, the list of who is late, meter day. `private.told` remembers what was said, so running it twice sends nothing twice. Nobody is reminded more than once a day.

## Readings without internet

`src/ui/queue.ts` keeps each reading in the phone's own storage before anything is sent. `public/sw.js` keeps the readings page itself. When the phone is online again the queue empties in small groups. The server answers for each reading, so one wrong number does not hold back the others. Signing out clears both.

## Emails and PDFs

Tenants see the name of the building and of the landlord, not ours. Answers go to the landlord. Bills go out five at a time over one open connection. The PDF is drawn on the server with `pdf-lib`, one A4 page with its own fonts.

## Later

| Step                                      | Where it fits                                                 |
| ----------------------------------------- | ------------------------------------------------------------- |
| M-Pesa payments that arrive by themselves | A route that receives Daraja messages and calls `add_payment` |
| Bills and reminders by WhatsApp           | A third way out in `src/lib/notify.ts`                        |
| eTIMS invoices                            | After `make_bills`                                            |
