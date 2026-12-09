# Player profile

- Profile picture, display name, bio, account identity, level and XP. Edit display name/bio and choose a JPG/PNG/WebP up to 5 MB; the browser crops it to a 160px square. Saved profile data persists across refresh. Login username and email are unchanged.
- Completed missions counts distinct mission IDs across course progress and finished competition solves. Repeating the same mission does not inflate this statistic.
- Competition count and best rank use finished rooms joined as a player. Host-only rooms and ongoing competitions are excluded.
- History shows final rank, score, solved/total missions, completion time if available, hints and a link to room results, with ten rows per page. It uses the same room standings as the results page.
- Personal GitHub-style calendar and category progress use existing recorded activity and progress.

Validation: `npm run lint`, `npm run test:competition`, `node --experimental-strip-types --test scripts/learning-activity.test.mjs`, and `npm run build`.

Manual checks:
1. Open `/profile`, edit the display name and bio, choose a picture, save and refresh. Confirm saved values persist and account login identity stays the same.
2. Use a second account: it must have its own profile and history. Invalid image types, names over 40 characters and bios over 200 characters must be rejected.
3. Participate in and finish a competition. Check history against room results, then use the Results link. Starting an ongoing room must not expose its scores through profile history.
4. Create a room as Host: it must not count as a player competition. Complete a previously solved mission again: distinct completed mission count must not increase.
5. Check the empty state with a new account, narrow mobile layout, keyboard controls and both themes. Accounts with more than ten finished rooms can page through history.

Automated tests use isolated SQLite databases; live PostgreSQL and browser acceptance checks are not automated here.
