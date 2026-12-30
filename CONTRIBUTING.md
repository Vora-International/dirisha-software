# Working on Dirisha

- One change, one branch, one pull request with a short text about why.
- Before you push: `npm run format && npm run check && npm test && npm run build`.
- When you touch money, roles or readings, run `npm run test:rules` and the browser tests in the README, too.
- A failing test is never deleted. Fix the code. If the test is wrong, say why in the commit.
- Database changes are new files in `supabase/migrations`. Old files never change once they are live.
- Words in the app are short and plain. Say what happened and what to do next.
- No new package without a good reason. Each one is a risk and makes the app slower.
- No secrets in code, chats or screenshots.
