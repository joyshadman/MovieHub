# 0012 · Rationale

## Context

The site already shows trailers in three places: a muted background preview on the details hero and on cards, video tiles in the details trailers tab, and a YouTube window when you tap Trailer. None of these gives you a lean forward, one after another experience. The goal of this feature is a dedicated place to browse trailers as a feed, with a clear way through to the title itself.

The stack is fixed by `AGENTS.md`: React 19, Vite 7, Tailwind 4, framer motion and Firebase. TMDB calls already go through `src/services/movieApi.js`, which has `getTrending(type)` for daily trending and `getTrailerKey(type, id)` for a cached YouTube trailer key. YouTube embeds are already driven through `postMessage` in `src/components/TrailerBackdrop.jsx`, so the same protocol can be reused without adding a player library. The frameXTV embed documentation in `context/framextvdoc.md` was reviewed as a possible clip source. frameXTV embeds stream whole titles with autoplay, mute and custom control options, but they do not provide trailers, so using them here would mean playing a full film from a chosen timestamp rather than a trailer.

You asked for clips to start with sound. Browsers do not allow unmuted autoplay until the origin has a user gesture, so the first clip can only try sound and must fall back cleanly. The sound button is a real gesture and can turn audio on at any time. This is a browser rule, not a defect to work around.

The page is public like the details page. My List keeps its existing sign in requirement. No new Firestore collection, field, rule or environment variable is part of this decision.

## Options considered

### Option 1: Full screen vertical feed driven by YouTube trailers

One reel fills the screen. The trailer is fitted inside the viewport with backdrop art behind it, and `postMessage` drives playback, sound and the end of the clip. The feed comes from daily trending trailer keys already in `movieApi.js`.

**Pros**:
- Reuses the data and the embed protocol the app already has, so no new service, credential or data model.
- Trailers are short by nature, which suits a one after another feed.
- The existing title pages and player handle everything after the viewer leaves the feed.

**Cons**:
- Browsers can refuse unmuted autoplay, so the first clip may be silent until a tap.
- A 16:9 trailer in a portrait viewport leaves space above and below, filled with backdrop art rather than video.
- A cold load can issue several video requests, though `getTrailerKey` caches them.

### Option 2: Horizontal shelf of trailer cards

Add a scrolling shelf to an existing page, with small inline previews and a link to each title.

**Pros**:
- No new route or navigation changes, and it fits the existing row patterns.
- Cheaper to load because only visible cards need preview players.

**Cons**:
- Does not give the lean back, one at a time feel that was asked for.
- Trailers stay small and compete with the other rows on the page.

### Option 3: frameXTV embeds as the clip source

Use frameXTV iframes with autoplay, muted and custom control settings, following `context/framextvdoc.md`.

**Pros**:
- One embed API with explicit server and quality options and automatic fallback across extraction servers.
- Our own controls can drive it through `postMessage`, as the Watch player already does.

**Cons**:
- frameXTV streams full movies and shows, not trailers, so a reel would be a full title from a timestamp and could run for hours.
- It would add a second video path for a page whose whole point is short trailers.
- It needs stream lookups through the `/fx` proxy and can inherit frameXTV server failures.

## Rationale

The point of the feature is short trailers that lead to a title. The app already has a trailer key for almost every trending title and already knows how to talk to a YouTube embed, so Option 1 is the shortest path to a working feed and keeps the same video experience as the rest of the site. Option 2 was rejected because a row of small previews is not the requested experience. Option 3 was rejected after reading the frameXTV doc: its embeds are full title streams, so they would turn a trailer feed into a feed of whole films and would add stream lookup failures for no benefit. The tradeoff accepted is that unmuted autoplay is best effort and a portrait screen shows backdrop art around a wide trailer.
