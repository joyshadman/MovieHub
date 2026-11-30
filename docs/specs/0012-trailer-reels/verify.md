# Verify: Trailer reels · spec 0012 · updated 2026-11-29

_Steps derived from spec 0012 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] Open `/reels` signed out → page loads without sign in, first reel starts, Reels appears in the desktop navbar and mobile tab bar → AC-1
- [ ] Inspect the feed → at most 20 titles, movie and TV alternating, any title without a YouTube key skipped → AC-2
- [ ] Stub a trending item with a changed title, year and backdrop → reel title and art follow that item → value sourcing, active reel title and backdrop
- [ ] Move three reels forward and read the counter → it shows `4 of N` and N matches feed length → AC-3, value sourcing, counter
- [ ] Open with autoplay sound blocked → reel continues muted with an unmute button, click enables sound, button state follows the player → AC-4, value sourcing, sound state
- [ ] Let a clip finish → next reel starts; let the last finish → playback stops and Watch again appears → AC-5, value sourcing, ended state
- [ ] Move by swipe, arrow keys and visible buttons → one reel per step, previous disabled on first, next disabled on last, one iframe in the DOM → AC-6
- [ ] Press Play → details route opens Watch overlay for the same title → AC-7, value sourcing, route target
- [ ] Press Details → correct title page opens → AC-7
- [ ] Press My List signed out → sign in prompt; signed in → saved state toggles → AC-7, value sourcing, saved state
- [ ] Stub empty trending → empty state links to browsing; stub a failed request → retry reloads the feed → AC-2, AC-8
- [ ] Hide the tab → player pauses; show it → same reel resumes; leave `/reels` → iframe is gone → AC-10, value sourcing, visibility
- [ ] Check phone, tablet and desktop with reduced motion on → controls work, focus is visible, slide transition is disabled → AC-9
- [ ] Check details trailers tab, hover previews and first load startup screen → unchanged → AC-11
- [ ] Stub a reel order with a missing trailer key in the middle → remaining order stays stable and count drops by one → value sourcing, feed order and count
- [ ] Force a null backdrop on an active title → fallback art is shown instead of a broken image → value sourcing, active backdrop fallback

## Commands

- [ ] `npm run build` → production build passes → AC-11
- [ ] `npx eslint src/Pages/Reels.jsx src/components/ReelPlayer.jsx src/utils/reels.js src/services/movieApi.js src/App.jsx src/components/Navbar.jsx src/Pages/MovieDetails.jsx` → no errors or warnings → AC-11

## Acceptance-criteria coverage

- AC-1 covered by the signed out open and nav link step.
- AC-2 covered by feed inspection, empty state and retry steps, plus feed order and count step.
- AC-3 covered by counter and active title and backdrop steps.
- AC-4 covered by the sound fallback step.
- AC-5 covered by the clip end and replay step.
- AC-6 covered by the navigation and single iframe step.
- AC-7 covered by Play, Details and My List steps.
- AC-8 covered by loading skeleton observation and empty and failed feed steps.
- AC-9 covered by responsive and reduced motion step.
- AC-10 covered by visibility and unmount step.
- AC-11 covered by regression step and both commands.
- Value sourcing rows covered by title and backdrop, counter, sound state, ended state, route target, saved state, visibility, feed order and count, and fallback art steps.
