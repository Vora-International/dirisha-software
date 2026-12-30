# Dirisha

Rent software for landlords in Kenya. One bill a month for rent, water and electricity, meter readings that work without internet, and a receipt for every payment.

Dirisha is Swahili for window. In the app each home is a window. When the rent is in, the light comes on.

|         |                                                                                 |
| ------- | ------------------------------------------------------------------------------- |
| Website | https://dirisha.vorainternational.com                                           |
| Made by | [Vora International](https://vorainternational.com)                             |
| Status  | First version. Bills and receipts go out by email. WhatsApp can be used by hand |

## What it does

| Part     | What you can do                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------- |
| Homes    | See the month at a glance: paid, partly paid, due, empty                                                        |
| Readings | Enter water and electricity numbers floor by floor, with a photo. Works without internet and sends itself later |
| Bills    | Make all bills of a month with one button, email them with a PDF, share a private link                          |
| Payments | Paste the M-Pesa message. The home, amount, date and code fill themselves in                                    |
| Receipts | Numbered, with a barcode, sent by email                                                                         |
| Reports  | Twelve months of rent, water and electricity, who still owes, a guide to rental income tax, files for Excel     |
| Team     | Owner, manager and caretaker. A caretaker sees homes and meters, never money                                    |
| History  | Who did what, and when. Bills and payments are cancelled with a reason, never deleted                           |

## How it is built

```mermaid
flowchart LR
  subgraph Phone or computer
    UI[Pages] --- Q[(Readings waiting<br/>on the phone)]
  end
  subgraph Vercel, Frankfurt
    P[Proxy<br/>session and security policy] --> S[Next.js server<br/>pages and actions]
  end
  subgraph Supabase, Frankfurt
    A[Login]
    D[(Postgres<br/>rules and sums)]
    F[(Meter photos)]
  end
  UI -->|cookie that scripts cannot read| P
  S -->|as the signed-in person| D
  S --> A
  S --> F
  S -->|bills, receipts, login links| M[Mail server]
  T[Tenant] -->|private link| P
```

Three decisions explain most of the code:

1. **The browser never talks to the database.** It talks to our server, which talks to the database as the signed-in person.
2. **The database guards itself.** Who may see what, and every sum, is decided in Postgres. A mistake in a page cannot show one landlord the homes of another.
3. **Money is only ever added.** Bills and payments change through locked functions. Nothing is edited or erased.

More in [docs/architecture.md](docs/architecture.md) and [SECURITY.md](SECURITY.md).

## Folders

```
src/app/(door)     sign in, sign up, forgotten password
src/app/(app)      the app itself, one folder for each page
src/app/p          what a tenant opens from the link, and the PDF
src/app/actions.ts everything that changes something
src/lib            database, session, mail, PDF, papers, formats, M-Pesa messages
src/ui             buttons, sheets, tabs, icons, the bill and the receipt
src/proxy.ts       runs before every page: session and security policy
supabase/migrations the database: tables, rules, functions
tests              see below
```

## Run it on your computer

You need Node 22 or newer and a Supabase project of your own.

```bash
npm install
cp .env.example .env.local      # then fill it in
npx supabase db push            # or paste supabase/migrations/*.sql into the SQL editor
npm run dev                     # http://localhost:3000
```

| Variable                              | What it is                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------- |
| `SUPABASE_URL`                        | Address of the project                                                      |
| `SUPABASE_PUBLISHABLE_KEY`            | The public key                                                              |
| `SUPABASE_SECRET_KEY`                 | **Secret.** Makes login links and slows down guessing. Nothing else uses it |
| `SMTP_PASS`                           | **Secret.** App password of the mailbox that sends                          |
| `SMTP_USER`, `SMTP_HOST`, `SMTP_PORT` | Optional. The mailbox, if not the usual one                                 |
| `APP_URL`                             | Address of the app, used in links                                           |

Secrets live in Vercel only. Never in this repository, in a chat or in a screenshot.

## Tests

| Command                         | What it proves                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| `npm run check`                 | Types and formatting                                                                    |
| `npm test`                      | Sums, words, dates, M-Pesa messages, barcodes                                           |
| `npm run test:rules`            | The database rules, attacked by a rival landlord, a caretaker and a stranger            |
| `npm run test:app`              | The whole app in Chrome: from sign up to receipt, without internet, at six screen sizes |
| `python3 tests/browsers.py`     | The same screens in Firefox and in WebKit, the engine of Safari                         |
| `python3 tests/buttons_test.py` | Every other button, an empty account, a slow network, a line that dies                  |

The last four use a real Postgres 16 and PostgREST on your own computer. Start them with `POSTGREST=/path/to/postgrest bash tests/up.sh` after `npm run build`. The login service and the mail server are stand-ins in `tests/stack.mjs` and `tests/mail.mjs`. No test touches live data.

## Going live

1. `npm run check && npm test && npm run build`
2. New database changes: a new file in `supabase/migrations`, never a change to an old one
3. Deploy to Vercel, region Frankfurt

## Licence

Copyright 2026 Vora International. All rights reserved. See [LICENSE](LICENSE). The font Instrument Sans is used under the SIL Open Font License.
