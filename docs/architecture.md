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
  L->>D: Make 14 bills
  D->>B: make_bills, one bill for each home and month
  L->>D: Send by email
  D->>T: Bill, PDF and private link
  T->>L: Pays by M-Pesa, straight to the landlord
  L->>D: Pastes the M-Pesa message
  D->>B: add_payment, once for each code
  D->>T: Receipt
```

## Tables

```mermaid
erDiagram
  accounts ||--o{ members : "owner, manager, caretaker"
  accounts ||--o{ invites : ""
  accounts ||--o{ buildings : ""
  buildings ||--o{ units : "homes"
  units ||--o{ tenancies : "one at a time"
  units ||--o{ readings : "one a month for each meter"
  tenancies ||--o{ bills : "one a month"
  tenancies ||--o{ payments : ""
  accounts ||--o{ events : "history"
```

Every table carries `account_id`. Row level security compares it with the memberships of the person who asks.

## Functions that change money

| Function                        | Promise                                                                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `make_bills`                    | A home is billed once a month, also when the button is pressed twice. Prices are copied onto the bill, so a new price never changes an old bill |
| `add_payment`                   | The same form is saved once. The same M-Pesa code is refused twice                                                                              |
| `cancel_bill`, `cancel_payment` | Need a reason. The paper stays, marked as cancelled                                                                                             |
| `open_paper`                    | Gives exactly one bill or receipt to whoever has its link                                                                                       |

Numbers of bills and receipts run without gaps, because the account row is locked while they are made.

## Readings without internet

`src/ui/queue.ts` keeps each reading in the phone's own storage before anything is sent. `public/sw.js` keeps the readings page itself. When the phone is online again the queue empties in small groups. The server answers for each reading, so one wrong number does not hold back the others. Signing out clears both.

## Emails and PDFs

Tenants see the name of the building and of the landlord, not ours. Answers go to the landlord. Bills go out five at a time over one open connection. The PDF is drawn on the server with `pdf-lib`, one A4 page with its own fonts.

## Later

| Step                                      | Where it fits                                                 |
| ----------------------------------------- | ------------------------------------------------------------- |
| M-Pesa payments that arrive by themselves | A route that receives Daraja messages and calls `add_payment` |
| Bills by WhatsApp                         | A second sender beside `src/lib/mail.ts`                      |
| eTIMS invoices                            | After `make_bills`                                            |
