# 0012 · Trailer reels feed

**Date**: 2026-11-29
**Status**: In Progress

## Summary

Add a public `/reels` page that plays movie and show trailers one at a time, full screen, so you can swipe or tap through a short feed instead of opening each title first. The feed uses the daily trending lists and the YouTube trailer keys the app already fetches, so it needs no new data source, no new credentials and no Firestore changes. Each clip tries to start with sound, falls back to muted when the browser blocks it, and advances when the clip ends.

## Requirements

**User stories**:
- As a visitor, I want a feed of trailers I can move through quickly so that I can find something to watch without opening each title.
- As a visitor, I want to control sound and reach the title so that a trailer can lead straight to watching or saving.
- As someone on a phone, I want swipe and tap controls so that the feed works with one hand.

**Acceptance criteria** (the contract, each criterion is independently checkable):
- **AC-1**: A public `/reels` route loads without sign in and is reachable from the desktop navbar and the mobile tab bar. No other route or startup behavior changes.
- **AC-2**: The feed holds up to 20 real titles taken from daily trending for both movies and TV, alternating between the two, and skips any title with no YouTube trailer key. Loading state, empty state and a retry on failure are all reachable.
- **AC-3**: The first reel starts on open. Each reel fills the viewport with its trailer fitted inside it and the title backdrop filling the remaining space, and shows the title and a counter such as 3 of 20.
- **AC-4**: Playback tries unmuted first. If the browser refuses sound, the reel continues muted and an unmute button is shown. The sound button works with pointer and keyboard and reflects the real player state.
- **AC-5**: A reel advances to the next one when YouTube reports the clip ended. On the last reel, playback stops and a replay from the start control appears.
- **AC-6**: Next and previous move one reel at a time by swipe, by arrow keys, and by visible buttons. Previous is disabled on the first reel and next on the last. Only one YouTube player is mounted at a time.
- **AC-7**: A reel offers Play, Details and My List. Play opens the Watch player for that title, Details opens its title page, and My List uses the existing watch list action with the existing sign in prompt for visitors who are signed out.
- **AC-8**: While the feed loads, a skeleton is shown. When trending returns nothing or no title has a trailer, an empty state links back to browsing. A failed trending request shows a retry button.
- **AC-9**: The page works on phone, tablet and desktop with visible keyboard focus. When the visitor prefers reduced motion, the slide transition is disabled but every control still works.
- **AC-10**: Playback pauses when the tab is hidden and resumes with the same reel when it becomes visible again. Leaving the page unmounts the player so no sound continues.
- **AC-11**: No new Firestore collection, field or rule, no new environment variable, and no change to the frozen startup screen, the details trailers tab or the hover previews.

## Decision

**Chosen option**: Option 1: Full screen vertical feed driven by YouTube trailers

Build `/reels` as a public page with one active YouTube trailer at a time, fed by daily trending movie and TV titles and their existing cached trailer keys, with our own controls and navigation around the embed.

## Feature design

**Data model sketch**:
None. The feed is derived at read time from TMDB trending results and trailer keys, and held in page state. There is no new entity, field, relationship or migration. My List uses the existing `watchlists` collection through its existing context.

**State transitions**:
- Feed: `loading` → `ready` (reels found) or `empty` (none found) or `error` (trending failed), with `error` → `loading` on retry.
- Current reel index: starts at 0, moves by previous or next within `0..total-1`, stops at the last reel until replay resets it to 0.
- Playback per active reel: `starting` → `playing with sound` or `playing muted` (browser refused sound) → `ended` → next reel, or `paused` while the tab is hidden → resumes on the same reel.

**API surface**:
| Function or route | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `movieApi.getTrending('movie')` and `movieApi.getTrending('tv')` | GET through `tmdbFetch` | type: string | formatted titles with id, title, backdrop, type | public | returns `[]` on network or TMDB failure |
| `movieApi.getTrailerKey(type, id)` | GET through `tmdbFetch` | type: string, id: number, both required | YouTube key string or null | public | resolves null on failure, pending promise cached |
| `/reels` | client route | none | page with the active reel | public | not found falls through to the 404 route |
| `/details/:type/:id` with `state: { play: true }` | client navigation | type, id from the active title | details page opens the Watch player | public | missing or bad id shows the existing details error |
| Watchlist context toggle | existing action | title id and type from the active title | saved or removed state | signed in | signed out shows the existing sign in prompt |

**Value sourcing**:
| Action | Value produced or displayed | Source |
|---|---|---|
| Build the feed | title, id, type and backdrop for each reel | `getTrending` formatted results for movie and TV |
| Build the feed | trailer key, and whether a title is skipped | `getTrailerKey(type, id)`; null means skip |
| Build the feed | reel order and count | alternating movie and TV candidates, capped at 20 titles with keys |
| Show the active reel | title text and backdrop art | active formatted trending title, with the existing fallback art helper when backdrop is null |
| Show the active reel | counter such as 3 of 20 | active index plus one, and the feed length |
| Control sound | muted or unmuted state | YouTube `onStateChange` reports and the button action, checked against the real player state |
| Advance the reel | clip ended | YouTube `playerState` 0 reported through `postMessage` |
| Play or open details | target route | `/details/${type}/${id}` from the active title; `state.play` is true only for Play |
| Save a title | My List on or off and sign in prompt | existing watchlist context, which reads the signed in user from Firebase auth |
| Pause or resume | tab hidden state | `document.visibilitychange` |

**Key invariants**:
- At most one YouTube iframe is mounted, so two reels can never play sound at once.
- A title with no trailer key never enters the feed and never renders an empty iframe.
- The active index stays inside the feed range, and previous on the first or next on the last does nothing.
- Every reel's title and type come from the same formatted trending item used for its trailer lookup.
- Unmuting is only attempted as a result of a real user gesture after the browser blocks autoplay sound.

**Security model**:
Public read. No protected data is shown or written by this feature. My List keeps its existing per user scope and sign in check. No new role, ownership rule or compliance scope is introduced.

**Configuration required**:
No new environment variables or credentials. The page reuses the TMDB token or key already read in `movieApi.js`.

**Critical test scenarios**:
- Happy path: open `/reels`, the first reel plays, next and previous move by button, arrow key and swipe, and Play opens the Watch player, verifies **AC-1**, **AC-3**, **AC-6**, **AC-7**.
- Sound fallback: open with autoplay sound blocked, the reel continues muted with an unmute button, a click turns sound on, verifies **AC-4**.
- Feed failure: TMDB trending fails, the retry button reloads the feed, verifies **AC-2**, **AC-8**.
- End of feed: the last clip ends, playback stops and replay returns to the first reel, verifies **AC-5**.
- Visibility and access: hide the tab and confirm the player pauses, then check a signed out visitor sees the sign in prompt only on My List, verifies **AC-7**, **AC-10**.
- Regression: the details trailers tab, hover previews and the first load startup screen behave as before, verifies **AC-11**.

## Build plan

- [x] Add the lazy `/reels` route, the desktop nav link and the mobile tab bar link, and set the document title on the page, satisfies **AC-1**.
- [x] Build the feed source in `movieApi.js` or a small helper: fetch daily trending for movie and TV, interleave, resolve trailer keys with a small concurrency cap, skip titles without a key, cap at 20, satisfies **AC-2**.
- [x] Build the YouTube reel player following the `TrailerBackdrop` postMessage protocol, with unmuted first attempt and muted fallback, sound toggle, ended detection, visibility pause and a single mounted iframe, satisfies **AC-3**, **AC-4**, **AC-5**, **AC-10**.
- [x] Build the full screen reels page around it: fitted trailer with backdrop fill, title and counter, Play, Details and My List actions, next and previous by button, key and swipe, replay at the end, and reduced motion handling, satisfies **AC-3**, **AC-6**, **AC-7**, **AC-9**.
- [x] Add loading skeleton, empty state and error with retry, satisfies **AC-2**, **AC-8**.
- [x] Recheck that no Firestore or env change was introduced and that details trailers, hover previews and the frozen startup screen are untouched, satisfies **AC-11**.

## Consequences

**Positive**:
- One clear place to browse trailers, with a direct route into watching or saving a title.
- No new service to run and no new credential to manage.
- Reuses the cached trailer keys, so returning visitors load the feed quickly.

**Negative / tradeoffs**:
- The first clip will often be muted because browsers block unmuted autoplay, and the sound button needs a tap to enable audio.
- Cold loads can make several TMDB video requests before the feed is full.
- A portrait screen shows backdrop art around a wide trailer instead of edge to edge video.
- The mobile tab bar gains a sixth item, so its layout needs care to keep tap targets comfortable.

**Neutral**:
- The page is a new lazy route, so it adds no cost to other pages until visited.
- No data model or rules change means no console work in Firebase.

## Follow-up

- [ ] Watch real trailer availability after launch. If many trending titles lack a YouTube key, revisit the feed source or widen it beyond daily trending.
- [ ] Consider a saved or liked reel list later. That needs new storage and a Firestore rules change, so it is deliberately out of this build.
- [ ] Check the six item mobile tab bar on small phones during `/check verify` and adjust the compact styling if the labels crowd.
