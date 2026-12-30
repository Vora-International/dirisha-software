# Security

Found a weakness? Write to dirisha@vorainternational.com. Please do not open a public issue. Give us time to fix it before you tell others.

## What protects the data

| Risk                                | What stands in the way                                                                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One landlord reading another's data | Row level security on every table, tested with a rival account                                                                                           |
| A caretaker looking at money        | Roles are checked in the database, not only by hiding buttons                                                                                            |
| A tenant looking at a neighbour     | Tenants read no table. One function gives them their own home                                                                                            |
| A false payment                     | A tenant's proof counts only after the landlord confirms it. A message that names another till is marked                                                 |
| Stolen session                      | The cookie cannot be read by scripts, travels only encrypted and is not sent by other websites                                                           |
| Code put into a name or a note      | Everything is escaped. The content security policy allows only our own scripts, each with a one-time number. No inline styles                            |
| Forms sent by another website       | Next.js and our own routes compare the origin                                                                                                            |
| Guessing passwords                  | At least 10 characters, and tries are limited by address and by account                                                                                  |
| Finding out who has an account      | Sign up and forgotten password always answer the same                                                                                                    |
| Changed or vanished payments        | No one can edit or delete them, not even the owner. Every change is in the history                                                                       |
| Guessing a tenant's link            | A random key with 122 bits. Not listed by search engines                                                                                                 |
| Harmful files                       | Photos are made anew on the phone, checked by content on the server, limited to 4 MB and kept private. The database decides on each file who may open it |
| Notices sent to a strange address   | Push goes only to the services of Google, Mozilla, Apple and Microsoft                                                                                   |
| Formulas in Excel files             | Text from people is always written as text                                                                                                               |
| Leaked keys                         | Only in Vercel. `.gitignore` refuses key files, and the checks on GitHub search for them                                                                 |

## Honest limits

No software is impossible to break. These are open:

- There is no second step at sign in yet.
- Whoever has the link to a bill can open that bill. That is what makes it work without an account.
- The code has been tested by its makers. An independent security test has not been done yet. Do one before large numbers of landlords use it.
- Backups depend on the Supabase plan. Use a paid plan before real customers.
