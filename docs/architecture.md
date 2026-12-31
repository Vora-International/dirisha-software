# Architecture

## One month, step by step

```mermaid
sequenceDiagram
  participant C as Caretaker
  participant L as Landlord
  participant T as Tenant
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
  L->>D: Sees the money on the phone, then confirms
  D->>B: answer_proof, which makes the payment
  D->>T: Receipt
```

## Tables

```mermaid
flowchart LR
  accounts["accounts<br/>one landlord or manager"]
  accounts --> members["members<br/>owner, manager, caretaker"]
  accounts --> notices["notices<br/>each sent once"]
  accounts --> events["events<br/>history"]
  accounts --> buildings["buildings"]
  buildings --> costs["costs"]
  buildings --> units["units<br/>homes, each with its kind"]
  units --> tenancies["tenancies<br/>one at a time"]
  units --> readings["readings<br/>one a month for each meter"]
  units --> issues["issues<br/>repairs"]
  tenancies --> bills["bills<br/>one a month"]
  tenancies --> proofs["proofs<br/>wait for the landlord"]
  tenancies --> payments["payments"]
  tenancies --> files["files<br/>contracts"]
  tenancies --> moves["moves<br/>moving out, damage, deposit"]
```

An arrow means "has many".

Every table carries `account_id`. Row level security compares it with the memberships of the person who asks. Tables with amounts are closed to caretakers. Tenants read no table at all: `my_home` gives them their own home and nothing else.

## One ledger

`private.charges` lists what a tenancy owes: what was open before, each bill, damage. `private.credits` lists what came in. `private.parts` lays one over the other, oldest charge first. Balance, late, the map, the dashboard, all reports and the reminders are read from there.

`books` hands the ledger of an account to the reports page once. `src/lib/report.ts` is plain arithmetic without a browser or a database, so filters answer at once and `tests/report.test.mjs` can prove that every report adds up to the same money.

`src/lib/statement.ts` tells the story of one tenant from the same rule: every month, what was billed, what was paid and on which day. The page, the PDF and the Excel file of a tenant are drawn from that one list.

## Three weeks late

The first page of a tenant counts the days since the oldest open bill was due. After 21 days the red card says that the tenancy may be cancelled, with two things to do: pay now, or call and agree on a day. A payment that waits to be confirmed and covers the whole sum keeps the warning away. Dirisha never ends an agreement by itself. The number of days is `LETTER` in `src/app/(app)/tenant-home.tsx`.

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

## The look

`src/styles` has one file for each part, put together by `src/app/app.css`. All colours are variables in `base.css`, once for the day and once for the night. The houses have a day and a night picture as well, so dark mode is a real evening and not a grey day. No style is written into the HTML, because the security policy does not allow it.

## M-Pesa

```mermaid
flowchart LR
  T["Tenant pays<br/>till or paybill"] --> S["Safaricom"]
  S -->|"secret address"| R["api/paid"]
  R --> M["money_in<br/>each code once"]
  M --> H{"Whose is it?"}
  H -->|"account number,<br/>or a proof with this code"| P["Payment and receipt"]
  H -->|"not clear"| W["Waits in To do"]
  W -->|"one tap"| P
```

`connectTill` in `src/actions/launch.ts` registers an address with a long random part for each till. The keys of Safaricom are used for that and thrown away. Only the server may call `money_in`, and `arrivals` keeps every message, so nothing is lost when no home fits.

## Texts

`src/lib/text.ts` is the third way out of `notices`: WhatsApp first, SMS when that fails. The database decides who gets a text: only when the owner switched it on, only bills, reminders and receipts, at most six a month for each tenant.

## Two steps

Supabase keeps the second factor. `private.whole` sits inside the functions that every rule uses, so a password alone reads nothing once a second step is on, also outside the app.

## Search engines

Only `/welcome` may be found. Every other page answers with `noindex`, also bills opened from a private link.

## Later

| Step                                    | Where it fits                                          |
| --------------------------------------- | ------------------------------------------------------ |
| A payment request on the tenant's phone | Next to the amount on `/pay`, with the same `money_in` |
| eTIMS invoices                          | After `make_bills`                                     |
