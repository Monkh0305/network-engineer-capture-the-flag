# Room scores and final results

## Time-based scoring

Each correct flag submitted before the deadline earns `max(0, base + floor(500 * remainingMilliseconds / durationMilliseconds) - hintsPenaltyForThisMission)`. The base is 1,000 points for each mission in a newly created room. All missions use the room start time; mission selection, refresh, and reconnect do not reset the scoring clock. Time bonuses are rounded down to whole points. For a 30-minute room, solves at minutes 6, 15, and 24 with penalties 0, 30, and 60 earn 1,400 + 1,220 + 1,040 = 3,660.

An opened hint is charged once, against its own mission at successful submission. Unsolved missions earn zero and cannot deduct points from other missions. Hints cannot be newly opened on solved missions. Wrong or duplicate flags earn nothing. At timeout or host end, persisted awarded scores are preserved; no completed or previously recorded score is recalculated. Bots use the same scoring function with their simulated completion times and hint penalties. Review question answers do not award competition points; the legacy finish action cannot bypass mission completion.

Standings use total score descending, then solved mission count descending, then earliest last correct flag. Exact ties share a rank; join time only stabilizes display order. Scoring inputs come from the server clock and database, never client-supplied score/time values.

## Changed files

- `server/competitions.ts`: session-based host authorization, removal of score/rank/penalty fields for non-hosts before game end, protected room leaderboard, reconnect support, shared ranks, presence, and one conditional finalization path for host/timeout/all-finished. Finalization preserves earned scores. Bots count toward game completion. Final rooms reject flag, hint, answer, and finish mutations.
- `src/pages/LearningPathPage.tsx`: role-specific competition views, personal mission progress, numeric-free hint/submission feedback for players, a dedicated host observer view with only the live board, timer, and host controls, final results including time/hints/player badges, and early-end notification.
- `src/App.tsx`: `/competition/:roomCode` and `/competition/:roomCode/results` routes preserve room identity through refresh and old competition links.
- `src/types/index.ts` and `src/services/api.ts`: score fields are optional because the server deliberately omits them; add solved mission IDs, online status, and host-ended reason.
- `scripts/competition.test.mjs` and `package.json`: `npm run test:competition` uses real session cookies and HTTP requests against an isolated temporary SQLite database.

The existing polling architecture is retained: running clients receive updated room state within approximately 1.5 seconds; countdown clients poll every 0.5 seconds. Online presence means authenticated activity within the last 30 seconds. Results reuse the existing competition design and highlight ranks 1–3 plus the current user's row. Uncompleted players have no completion time and display a dash.

## Automated checks

```sh
npm run test:competition
npm run lint
npm run build
```

Tests cover hidden nested score fields in room/hint/flag/rejoin responses, full host data and bots, equal zero-score ranks, forbidden player/other-host end actions, idempotent ending, immutable scores after timeout, rejected post-game mutations, bot completion, and final-score visibility on the last successful flag.

## Manual test: host and two player windows

1. Run `npm run dev`, then open `http://localhost:3000/competition` in three separate browser profiles (or browsers) so each has an independent login session. Sign in with three different accounts.
2. In the host window, create a room with three missions and a five-minute duration. Join using the room code in both player windows. Add one Bot from the host's lobby, then start.
3. Confirm that only the host sees Live Leaderboard and Host Control. Both players should see the score-reveal card, mission progress, no mission point badge, and no numeric hint cost.
4. In a player's DevTools Network tab inspect room polling and hint GET/POST responses. Confirm there are no `score`, `rank`, `scoreValue`, `awardedScore`, `penalty`, or `totalPenalty` fields at any nesting level. Open a hint and submit an incorrect then correct flag: feedback should show correctness/status without points. Host polling should reflect the player's progress and earned score.
5. In the player's DevTools Console, substitute the room code below. Both calls must return 403, even with `isHost: true`:

   ```js
   await fetch('/api/competitions/rooms/CODE/leaderboard').then(r => r.status)
   await fetch('/api/competitions/rooms/CODE/end', {
     method: 'POST', headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ isHost: true })
   }).then(r => r.status)
   ```

6. Refresh a player window and temporarily close/reopen it at `/competition/CODE`. Its scores must remain hidden. Resize to a narrow/mobile viewport and check mission navigation, hints, submit controls, and the message card.
7. Confirm the host sees no mission navigation, lab, hints, or flag form, and is absent from participant counts and rankings. Host flag/hint/answer/finish POST requests must return 409. Have both players complete all missions in a room without bots: the game must finish without waiting for the host. In another running room, click End Competition: first dismiss the confirmation and verify the game continues, then confirm ending.
8. Within the polling interval, all three windows must navigate to `/competition/CODE/results`. Confirm the early-end message, full scoreboard, ranks/top-three colors, personal row highlight, mission counts, completion time/hint counts when available, and Bot/player labels. Submit and unlock controls are absent.
9. From the host console, call the end endpoint again. It must return 200 with unchanged `endedAt`, `endReason`, and scores. From a player console, POST to the room's `/flag` or `/hints/HINT_ID`: both must return 409. GET `/leaderboard` must now return 200 for both players.
10. Refresh results, then open the old `/competition/CODE` URL: it must redirect to results with full scores. Repeat in a fresh room and let the timer expire; existing flag scores must be preserved. Repeat without bots and complete all missions in both player windows: the last correct flag must finish the room automatically. Repeat with a Bot: finishing all human missions must wait for the Bot or the host/timer.

Automated verification uses SQLite. The PostgreSQL adapter is retained, but these tests do not connect to a live PostgreSQL service. Browser steps above are manual acceptance checks.

The host retains room membership only for access and room discovery, and is excluded from all competition standings and completion checks, including rooms created before this change. Empty host-only rooms keep running until the timer or host ends them.
