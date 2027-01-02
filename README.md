<p align="center"><img src="public/icon.svg" width="64" alt=""></p>
<h1 align="center">Dirisha</h1>
<p align="center">Rent software for Kenya. Landlords see who has paid. Caretakers read the meters. Tenants have their bills, receipts and repairs in one place.</p>
<p align="center">
  <a href="https://dirisha.vorainternational.com">Website</a> ·
  <a href="docs/launch.md">Launch guide</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/home-dark.webp">
  <img src="docs/img/home.webp" alt="The first page of a landlord: the building, lit windows for paid homes, and who still has to pay. Sample homes">
</picture>

Dirisha is Swahili for window. When a home has paid, its light comes on. A dark window has not paid yet.

## Three people, one app

| Landlord                                         | One home                                            | Tenant                                      | Three weeks late                                 | Caretaker                                                  |
| ------------------------------------------------ | --------------------------------------------------- | ------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------- |
| ![Who has paid, on a phone](docs/img/owner.webp) | ![One tenant, late, in red](docs/img/one-home.webp) | ![All paid, in green](docs/img/tenant.webp) | ![The warning to a tenant](docs/img/letter.webp) | ![Meters and repairs for the day](docs/img/caretaker.webp) |

Red is unpaid, yellow is part paid, green is paid. It means the same on every page.

**Landlords and managers**

- Apartments, flats, bungalows, mansions or a single house, from one unit to hundreds
- House numbers their own way: A1, 101, G01, or anything they type
- All bills of a month with one button, and reminders to those who owe
- A page for each tenant: what was billed, what was paid and when, as a PDF or an Excel file with their name on it
- Moving out: the check, photos, damage, and what is left of the deposit
- Twelve reports with filters, for Excel or print
- Tenants from an Excel file or a pasted list
- M-Pesa payments that confirm themselves, once the till is connected

**Caretakers**

- Type water and electricity, with a photo, also without internet
- See and close repairs, and check a home before somebody moves out
- See paid or not paid. Never an amount

**Tenants**

- One card with what is due, and bills and receipts to download
- Send the M-Pesa message or a screenshot as proof: all, a part, or up to a year ahead
- Report what is broken, and ask to move out
- After three weeks without payment, the card warns that the tenancy may be cancelled

Everybody signs in with their email, and with a second step if they want it. Tenants and caretakers come in by invitation. New landlords [ask for early access](https://dirisha.vorainternational.com/contact).

Money never passes through Dirisha. Tenants pay the landlord's own till, paybill or bank.

## How it is built

Next.js 16, React 19 and TypeScript on Vercel. Postgres, login and private files on Supabase. No component library, no chart library, no trackers.

```mermaid
flowchart LR
  subgraph B["Phone or computer"]
    UI["Pages"] --- Q[("Readings waiting<br/>on the phone")]
  end
  subgraph V["Vercel, Frankfurt"]
    P["Proxy<br/>session and security policy"] --> S["Next.js server<br/>pages and actions"]
    C["Every morning at 8"] --> S
  end
  subgraph DB["Supabase, Frankfurt"]
    A["Login"]
    D[("Postgres<br/>rules and sums")]
    F[("Private files")]
  end
  UI -->|"cookie that scripts cannot read"| P
  S -->|"as the signed-in person"| D
  S --> A
  S --> F
  S -->|"bills, receipts, reminders"| M["Email, WhatsApp, SMS"]
  K["M-Pesa"] -->|"money that came in"| S
  S -->|"notices"| N["Phones that said yes"]
```

Four decisions explain most of the code:

1. **The browser never talks to the database.** It talks to our server, which talks to the database as the signed-in person.
2. **The database guards itself.** Who may see what is decided in Postgres. A mistake in a page cannot show one landlord the homes of another.
3. **There is one ledger.** Payments cover the oldest charge first. The dashboard, every report, the reminders and the word "late" read from the same place, so they cannot disagree.
4. **Money is only ever added.** Bills and payments change through locked functions. They are cancelled with a reason, never edited or erased.

## Folders

```
src/
  app/
    (door)/          the first page for strangers, sign in, invited sign-up, forgotten password
    (app)/           the app, one folder for each page
      home/[id]/     one home: its tenant, meters, bills, and report/ as a page, PDF and Excel file
      pay/           send a payment, and the thank-you
    p/               a bill or receipt, opened from its private link, and the PDF
    api/             readings from the phone, M-Pesa messages, and the morning job
  actions/           everything that changes something: door, account, homes, tenants, money, launch
  lib/               session, database, sums, house numbers, reports, PDF, Excel, email, texts, push, M-Pesa
  ui/                what pages are made of: the building, the money card, search, charts, forms
  styles/            one file for each part of the look. Colours, light and dark, are in base.css
  proxy.ts           runs before every page: session and security policy
supabase/migrations  the database: tables, rules, functions
tests/               see below
docs/                launch guide, how it works inside, and the pictures on this page
public/img           the houses, by day and by night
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

M-Pesa, WhatsApp, SMS and backups each have their own keys, all optional: see the [launch guide](docs/launch.md).

Secrets live in Vercel only. Never in this repository, in a chat or in a screenshot.

## Tests

| Command                            | What it proves                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                    | Types and formatting                                                                                                 |
| `npm test`                         | Sums, dates, M-Pesa messages, and that all reports agree with each other under every filter                          |
| `npm run test:rules`               | The database rules, attacked by a rival landlord, a caretaker, a tenant and a stranger                               |
| `npm run test:app`                 | From sign up to moving out with three people and an attacker, without internet, with reminders, push and Excel files |
| `python3 tests/launch_test.py`     | M-Pesa that confirms itself, texts, lists from Excel, the guest list, two steps, and what search engines may see     |
| `python3 tests/buttons_test.py`    | Every other button and form, one person in two roles, a dead and a slow line, closing the account                    |
| `python3 tests/click_test.py`      | A customer presses every button and link on every page. Empty account, no and bad connection, and trying to break it |
| `python3 tests/everywhere_test.py` | Every page for every role on ten screens, 320 to 1920 pixels. Accessibility in light and dark                        |
| `python3 tests/browsers.py`        | The same app in Firefox and in WebKit, the engine of Safari                                                          |

The last seven use a real Postgres 16 and PostgREST on your own computer. Build first, then:

```bash
POSTGREST=/path/to/postgrest bash tests/up.sh
curl -X POST --data-binary @tests/seed.sql http://localhost:3099/test/do   # a sample landlord, not for test:app and test:rules
```

Login, mail, push, M-Pesa and text services are stand-ins in `tests/stack.mjs` and `tests/mail.mjs`. No test touches live data.

## Going live

1. `npm run check && npm test && npm run build`
2. New database changes: a new file in `supabase/migrations`, never a change to one that is live
3. Open a pull request. When the check is green, merge it: Vercel puts `main` live by itself. Region and morning job are in `vercel.json`

## Licence

Copyright 2026 Vora International. All rights reserved. See [LICENSE](LICENSE). The font Instrument Sans is used under the SIL Open Font License.
