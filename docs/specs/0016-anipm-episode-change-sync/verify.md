# Verify: ani.pm episode change sync · spec 0016 · updated 2026 11 30

_Steps derived from spec 0016 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

1. [ ] Sign in, play an anime on ani.pm, press next inside the frame, and expect the picker and Continue Watching row to move to the mapped TMDB episode with no frame reload. → AC-1, AC-2, AC-3, AC-9
2. [ ] Resume that row and expect the exact AniList entry, ani.pm episode, and second. → AC-4
3. [ ] Press previous inside the frame and expect the same sync path. → AC-1
4. [ ] Cross a split part boundary and a whole show season boundary, then Resume, and expect the mapped episode and stored entry. → AC-2, AC-4, AC-10
5. [ ] Set a manual match, press next inside the frame, and expect the mapping and Resume to follow it. → AC-2, AC-4
6. [ ] Press next then previous quickly and expect only the final episode written. → AC-8
7. [ ] In an open room, press next inside ani.pm and expect one combined episode write with mapped season and episode, position `0`, `playing` from state, and the full server. → AC-5
8. [ ] In host mode, have a guest press next and expect putback after about 500 ms using room `server.aniEpisode`, room `audio.lang`, and `start: 0`, with the host controls message and no remount. → AC-5
9. [ ] Use our episode controls and room follows, then expect the repeated `ready` to be consumed with no second history or room write. → AC-14
10. [ ] Move to an episode TMDB does not list or the current language lacks, and expect the old row kept with one short toast. → AC-7
11. [ ] Block `getState`, trigger a timeout, and leave the player before a reply, and expect no write and no late update. → AC-6
12. [ ] Send a message from the wrong origin or frame, an id outside the active match, or a non positive episode, and expect it ignored with no toast. → AC-10
13. [ ] Sign out, press next inside ani.pm, and expect local state to follow with no Firestore write and no missing user toast. → AC-15
14. [ ] Open a normal movie and expect no anime map load and no behavior change. → AC-11
15. [ ] Deny a Firestore write, expect one toast, then allow a later progress save to succeed. → AC-13
16. [ ] Confirm `context/ani.pm.md` has the observed payload, spec 0009 points here, and the console rules allow nested server keys. → AC-12

## Value sourcing

1. [ ] Make an event payload disagree with `getState` and confirm the written values come from `getState`.
2. [ ] Post from another window and another origin and confirm both are ignored.
3. [ ] Use a valid next split part id and an unrelated id and confirm only the first is accepted.
4. [ ] Trigger an expected echo and confirm no duplicate write.
5. [ ] Vary split parts and whole show counts and confirm the mapped season and episode change correctly.
6. [ ] Change the manual match and confirm the mapping follows it.
7. [ ] Sign in and out and confirm the history row follows the current user only.
8. [ ] Inspect the first write and confirm `progressSec: 0` and `duration: 0`.
9. [ ] Let playback advance and confirm later events fill duration and progress.
10. [ ] Switch entry, episode, and language inside the frame and confirm stored server values follow.
11. [ ] Compare the room write with the mapped values and fresh state.
12. [ ] Confirm room position is `0` and `playing` is the inverse of frame `paused`.
13. [ ] Switch control mode and confirm permission follows it.
14. [ ] Trigger each rejection branch and confirm its toast reason.
15. [ ] Change room episode and audio, then put a guest back, and confirm the target and `start: 0`.
16. [ ] Confirm the signed out path stays local only.
17. [ ] Confirm the documented payload matches the real message.

## Commands

- [ ] `npm run lint` → no new errors → AC-11
- [ ] `npm run build` → production build succeeds → AC-11

## Acceptance-criteria coverage

- AC-1 covered by steps 1 and 3 · AC-2 covered by steps 1, 4, and 5 · AC-3 covered by step 1 · AC-4 covered by steps 2, 4, and 5 · AC-5 covered by steps 7 and 8 · AC-6 covered by step 11 · AC-7 covered by step 10 · AC-8 covered by step 6 · AC-9 covered by step 1 · AC-10 covered by steps 4 and 12 · AC-11 covered by steps 14 and commands · AC-12 covered by step 16 · AC-13 covered by step 15 · AC-14 covered by steps 9 and 16 · AC-15 covered by steps 13 and 16
