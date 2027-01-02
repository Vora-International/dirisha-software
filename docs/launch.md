# Launch guide

Dirisha runs without any of this. Each part switches on by itself when its keys are there. Do them in this order.

Keys go into Vercel, **Settings → Environment Variables**, for Production. After adding one, deploy again. Never put a key in this repository, a chat or a screenshot.

## 1. The database file

Open Supabase, **SQL Editor**, paste [`supabase/migrations/20270101000001_launch.sql`](../supabase/migrations/20270101000001_launch.sql) and run it once. It adds M-Pesa, texts, two-step sign-in and the list of who may join. Nothing changes for anyone until you switch it on.

## 2. Who may join

The door is closed. Nobody new can open an account until you let them in, under **Settings → Early access** in Dirisha. Only the team of Dirisha sees that page. The first owner who ever opened an account is the team.

Everybody you add gets an email with a link. Tenants and caretakers come in by invitation from their landlord and need no place on the list.

## 3. M-Pesa that confirms itself

You need a till or paybill, and a **live** app at [developer.safaricom.co.ke](https://developer.safaricom.co.ke) for that number with "C2B" switched on.

1. Put the number on the property: **Properties → Edit → How tenants pay you**
2. **Settings → M-Pesa that confirms itself**, choose the number, paste the consumer key and secret
3. Send KSh 10 to the number. It shows up within a few seconds

The two keys are used once to connect and are not kept. A payment finds its home by the account number the tenant typed, then by the M-Pesa code they sent as proof. What cannot be matched waits in **Alerts** and is placed with one tap. The same M-Pesa code never counts twice.

Tell tenants to type their house number as the account number.

## 4. Texts

| Variable                     | Where it comes from                                                   |
| ---------------------------- | --------------------------------------------------------------------- |
| `AT_KEY`, `AT_USER`          | Africa's Talking, your live app                                       |
| `AT_FROM`                    | The sender name they approved for you, such as `DIRISHA`. Optional    |
| `WA_TOKEN`, `WA_PHONE`       | Meta, WhatsApp Cloud API: a permanent token and the id of your number |
| `WA_TEMPLATE`, `WA_LANGUAGE` | Optional. Only when the template is not `dirisha_notice` in `en`      |

WhatsApp needs a template that Meta has approved, in the group "Utility":

```
Message from {{1}}. {{2}}. {{3}} See it here: {{4}} Thank you.
```

With both, WhatsApp goes first and SMS takes over when it does not arrive. Then each owner switches texts on under **Settings → Texts to tenants**. Only bills, reminders and receipts are texted, at most six a month for each tenant.

## 5. Two-step sign-in

**Settings → Two-step sign-in**, for everybody who wants it. Every owner should. From then on the database itself refuses a password without the code. It needs no key.

## 6. Copies of everything

- **By hand:** Settings → Your data → Take a copy. One Excel file with homes, tenants, bills, payments and meters
- **By Supabase:** the Pro plan makes a copy every day and keeps it for a week
- **By GitHub, every night:** [`backup.yml`](../.github/workflows/backup.yml). It refuses to run while this repository is public. Make the repository private, then add two secrets under **Settings → Secrets → Actions**:
  - `BACKUP_DATABASE_URL`: Supabase, **Connect → Session pooler**, with the password
  - `BACKUP_PASSPHRASE`: a long sentence. Keep it somewhere else too. Without it no copy can be opened

Photos and contracts are files, not part of the database copy.

To bring a copy back, into a new and empty project, never over a live one:

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in dirisha.dump.enc -out dirisha.dump   # asks for the passphrase
# first run the files in supabase/migrations there, then fill in the data, with the triggers asleep
PGOPTIONS='-c session_replication_role=replica' pg_restore --no-owner --data-only --exit-on-error -n public -n private -d "$NEW_DATABASE_URL" dirisha.dump
PGOPTIONS='-c session_replication_role=replica' pg_restore --no-owner --data-only -n auth -t users -t identities -t mfa_factors -d "$NEW_DATABASE_URL" dirisha.dump
```

Try it once before you need it.

## 7. Before you ask for money

- A lawyer in Kenya reads the terms, the privacy page and the warning that a tenancy may be cancelled. Dirisha only warns. It never ends an agreement
- Register with the Office of the Data Protection Commissioner if the law asks it of you
- Vercel and Supabase on their paid plans
