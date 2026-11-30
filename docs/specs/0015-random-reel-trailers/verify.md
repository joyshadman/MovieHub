# Verify: Random reel trailers · spec 0015 · updated 2026 11 30
_Steps derived from spec 0015 and the reels contract in spec 0012. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Open `/reels` signed out, then reload → feed loads without sign in and the first titles differ when the trending pool has more than 20 trailers        → AC-1, AC-2
- [ ] Inspect the feed → up to 20 real titles, both movies and shows, no title without a YouTube trailer key        → AC-2
- [ ] Force a trending failure, then use retry → error state appears and retry builds a fresh random feed        → AC-8
- [ ] Watch the first reel → it starts on open, fills the viewport, and shows the title and a counter such as 3 of 20        → AC-3
- [ ] Try the sound control → unmuted attempt, muted fallback, and the toggle reflects the real player state by pointer and keyboard        → AC-4
- [ ] Let a clip end, then reach the last reel → the feed advances, then stops with a replay control        → AC-5
- [ ] Move by buttons, arrow keys and swipe → one reel at a time, previous disabled on first, next disabled on last, one iframe mounted        → AC-6
- [ ] Use Play, Details and My List → Watch opens, the title page opens, and signed out visitors get the existing sign in prompt only for My List        → AC-7
- [ ] Force loading and empty states → skeleton, browse link and retry all appear        → AC-8
- [ ] Check keyboard focus, reduced motion, and phone, tablet and desktop layouts → all controls still work and the transition is disabled when reduced motion is set        → AC-9
- [ ] Hide and show the tab, then leave the page → playback pauses and resumes on the same reel, and no sound continues after leaving        → AC-10
- [ ] Check startup, details trailers and hover previews, and confirm no new env var or Firestore field → unchanged        → AC-11

## Value sourcing
- [ ] Compare feed titles with TMDB daily trending for `movie` and `tv` → every reel comes from one of those two lists        → spec 0012 value sourcing
- [ ] Check each mounted YouTube key against the active title's trailer key → no missing key reaches the feed        → spec 0012 value sourcing
- [ ] Reload twice and count the feed → the order and chosen titles change, the count stays at 20 or fewer, and both types stay represented        → spec 0015 assumption
- [ ] Compare backdrop art and counter with the active reel → both come from the active formatted trending item and its position        → spec 0012 value sourcing
- [ ] Watch the sound button after a blocked autoplay and after a real click → muted state follows the player report, then real unmute        → spec 0012 value sourcing
- [ ] Let YouTube report state 0 → the reel advances from that ended signal        → spec 0012 value sourcing
- [ ] Open Play and Details from the same reel → routes use that active item's type and id, with `state.play` only on Play        → spec 0012 value sourcing
- [ ] Toggle My List signed in and signed out → existing watchlist state drives the label and signed out visitors see the prompt        → spec 0012 value sourcing
- [ ] Hide the tab while a reel plays → `visibilitychange` pauses and resumes the same reel        → spec 0012 value sourcing

## Commands
- [ ] `npx eslint src/utils/reels.js` → no errors        → AC-2
- [ ] `npm run build` → production build passes        → AC-11
- [ ] `git diff --check` → no whitespace errors        → AC-11

## Acceptance-criteria coverage
- AC-1 covered by UI step 1 · AC-2 covered by UI steps 1 to 3 and value sourcing steps 1 to 3 · AC-3 covered by UI step 4
- AC-4 covered by UI step 5 and value sourcing step 5 · AC-5 covered by UI step 6 and value sourcing step 6 · AC-6 covered by UI step 7
- AC-7 covered by UI step 8 and value sourcing steps 7 and 8 · AC-8 covered by UI steps 3 and 9 · AC-9 covered by UI step 10
- AC-10 covered by UI step 11 and value sourcing step 9 · AC-11 covered by UI step 12 and commands
- Spec 0015 requirements 1 to 5 covered by UI steps 1 to 3, value sourcing step 3, UI step 11 and commands
