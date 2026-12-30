<p align="center"><img src="public/icon.svg" width="64" alt=""></p>
<h1 align="center">Dirisha</h1>
<p align="center">Rent software for Kenya. Landlords see who has paid. Caretakers read the meters. Tenants have their bills, receipts and repairs in one place.</p>
<p align="center">
  <a href="https://dirisha.vorainternational.com">Website</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

![The first page of a landlord, with sample homes](docs/img/home.webp)

Dirisha is Swahili for window. On the map of a property, the light comes on in every home that has paid.

## Three people, one app

| Landlord or manager                                                                                                                                                                                                                                                                                                                    | Caretaker                                                                                                                                                                                                        | Tenant                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Properties of every kind: apartments, flats, bungalows, mansions, a single house<br>Homes from a bedsitter to five bedrooms, each with its own rent<br>All bills of a month with one button<br>Confirms what tenants say they paid<br>Costs, deposits, contracts, history<br>Eleven reports, own charts, filters, Excel, CSV and print | Types water and electricity, with a photo, also without internet<br>Sees and closes repairs<br>Checks a home before somebody moves out<br>Sees paid or not paid, and the one number that counts. Never an amount | Bills, receipts, meters and contract<br>Sends the M-Pesa message or a screenshot as proof<br>Pays all, a part, or up to a year ahead<br>Reports what is broken and follows it<br>Asks to move out and sees how the deposit was settled |

| The map of a property                                           | Knock on a home                                         | A tenant's first page                             |
| --------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------- |
| ![A block of flats, one label for each home](docs/img/map.webp) | ![An open door and who lives there](docs/img/door.webp) | ![Bill, meters and repairs](docs/img/tenant.webp) |

Money never passes through Dirisha. Tenants pay the landlord's own till, paybill or bank.

## How it is built

Next.js 16, React 19 and TypeScript on Vercel. Postgres, login and private files on Supabase. No component library, no chart library, no trackers.

```mermaid
flowchart LR
  subgraph Phone or computer
    UI[Pages] --- Q[(Readings waiting<br/>on the phone)]
  end
  subgraph Vercel, Frankfurt
    P[Proxy<br/>session and security policy] --> S[Next.js server<br/>pages and actions]
    C[Every morning at 8] --> S
  end
  subgraph Supabase, Frankfurt
    A[Login]
    D[(Postgres<br/>rules and sums)]
    F[(Private files)]
  end
  UI -->|cookie that scripts cannot read| P
  S -->|as the signed-in person| D
  S --> A
  S --> F
  S -->|bills, receipts, reminders| M[Email]
  S -->|notices| N[Phones that said yes]
```

Four decisions explain most of the code:

1. **The browser never talks to the database.** It talks to our server, which talks to the database as the signed-in person.
2. **The database guards itself.** Who may see what is decided in Postgres. A mistake in a page cannot show one landlord the homes of another.
3. **There is one ledger.** Payments cover the oldest charge first. The dashboard, every report, the reminders and the word "late" read from the same place, so they cannot disagree.
4. **Money is only ever added.** Bills and payments change through locked functions. They are cancelled with a reason, never edited or erased.

## Folders

```
src/app/(door)       sign in, sign up, forgotten password
src/app/(app)        the app, one folder for each page
src/app/p            a bill or receipt, opened from its private link, and the PDF
src/app/api          readings from the phone, and the morning job
src/actions          everything that changes something: door, account, homes, tenants, money
src/lib              session, database, reports, Excel files, email, push, PDF, M-Pesa messages
src/ui               the map, the door, meters, charts, sheets, forms
src/proxy.ts         runs before every page: session and security policy
supabase/migrations  the database: tables, rules, functions
tests                see below
```

## Run it on your computer

You need Node 22 and a Supabase project of your own.

```bash
npm install
cp .env.example .env.local      # then fill it in
npx supabase db push            # or paste supabase/migrations/*.sql, in order, into the SQL editor
npm run dev                     # http://localhost:3000
```

| Variable                              | What it is                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`                        | Address of the project                                                                                    |
| `SUPABASE_PUBLISHABLE_KEY`            | The public key                                                                                            |
| `SUPABASE_SECRET_KEY`                 | **Secret.** Login links, limits on guessing, sending notices. The key pair for push is worked out from it |
| `SMTP_PASS`                           | **Secret.** App password of the mailbox that sends                                                        |
| `CRON_SECRET`                         | **Secret.** Any long random text. Vercel sends it with the morning job, nobody else can start it          |
| `APP_URL`                             | Address of the app, used in links                                                                         |
| `SMTP_USER`, `SMTP_HOST`, `SMTP_PORT` | Optional. The mailbox, if not the usual one                                                               |

Secrets live in Vercel only. Never in this repository, in a chat or in a screenshot.

## Tests

| Command                            | What it proves                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                    | Types and formatting                                                                                                 |
| `npm test`                         | Sums, dates, M-Pesa messages, and that all reports agree with each other under every filter                          |
| `npm run test:rules`               | The database rules, attacked by a rival landlord, a caretaker, a tenant and a stranger                               |
| `npm run test:app`                 | From sign up to moving out with three people and an attacker, without internet, with reminders, push and Excel files |
| `python3 tests/buttons_test.py`    | Every other button and form, one person in two roles, a dead and a slow line, closing the account                    |
| `python3 tests/everywhere_test.py` | Every page for every role on ten screens, 320 to 1920 pixels. Accessibility in light and dark                        |
| `python3 tests/browsers.py`        | The same app in Firefox and in WebKit, the engine of Safari                                                          |

The last five use a real Postgres 16 and PostgREST on your own computer. Build first, then:

```bash
POSTGREST=/path/to/postgrest bash tests/up.sh
curl -X POST --data-binary @tests/seed.sql http://localhost:3099/test/do   # a sample landlord, not for test:app
```

Login, mail and push services are stand-ins in `tests/stack.mjs` and `tests/mail.mjs`. No test touches live data.

## Going live

1. `npm run check && npm test && npm run build`
2. New database changes: a new file in `supabase/migrations`, never a change to one that is live
3. Deploy to Vercel. Region and morning job are in `vercel.json`

## Licence

Copyright 2026 Vora International. All rights reserved. See [LICENSE](LICENSE). The font Instrument Sans is used under the SIL Open Font License.
