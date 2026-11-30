# 0016. Sync internal ani.pm episode changes with Continue Watching

## Context

The Watch player holds a third party frame. For anime it can play ani.pm, which has its own next and previous controls. Our bridge already listens for play, pause, seek, time, language and ready messages, but it drops the `episodechange` message. The Watch page writes history on its own episode button, on progress ticks and on close. An internal ani.pm episode change reaches none of those paths, so Continue Watching keeps the old episode and Resume can take you back to the wrong place.

ani.pm is a special frame. Its terms require it to run unsandboxed, uncovered and without a click shield. We cannot add our own next and previous buttons over it or block its controls. The fix must observe what the frame did and reconcile our state. A remount would replay the first load experience and could show the one time ad note again, so the chosen path must keep the frame running.

TMDB season and episode are the only numbering the site shows and stores. ani.pm uses an AniList id and episode number, sometimes split across parts or counted across whole shows. Spec 0009 defines the forward mapping from TMDB to ani.pm and a reverse helper for catalogue links. This feature needs that reverse helper in the player with the active match, including manual picks, and TMDB season counts from the details fetched by the Watch page.

Watch history is one Firestore row per user and TMDB title. Watch Together rooms already write `season`, `episode` and `server` together when the episode changes. No new field or collection is wanted, so this work is a targeted improvement to the existing player wiring rather than a storage change. The Firestore rules live in the console, so the nested `server` keys still need a check there before release.

## Options considered

### Option 1: Observe the frame and reconcile in place

The bridge listens for `episodechange` and repeated `ready`, reads state, maps back to TMDB, and updates our picker, history and room without reloading the iframe. The frame keeps its own playback.

**Pros**:
- Keeps ani.pm uncovered and untouched, as its terms require.
- No replay of the first load experience or ad note.
- Reuses the existing one row per title model and existing room write.

**Cons**:
- Reverse mapping is harder for split parts, whole show runs and manual picks.
- Needs careful state guards so stale events and time resets do not write wrong data.

### Option 2: Route the event through our own goToEpisode path

Treat the internal change like our own Next button, resolve the target again and remount the iframe at the mapped episode.

**Pros**:
- Reuses the existing app driven episode path and its guards.
- Every part of our UI follows the same route.

**Cons**:
- Remounts the frame, which can replay the first load experience and ad note.
- Risks double navigation, because ani.pm has already moved before we load again.
- History can lag while the new frame connects.

### Option 3: Trust the frame payload and store ani.pm numbers

Use the event data directly and save the raw AniList id and episode without reverse mapping.

**Pros**:
- Fastest to build and needs no reverse mapping work.
- Few guards, because the event payload drives the write.

**Cons**:
- Breaks the rule that TMDB numbering is the single truth.
- Needs a new history field and a Firestore rules change.
- Can store a wrong or partial episode when the payload is not defined.

## Rationale

The frame owns its controls, and ani.pm terms rule out an overlay or a blocked press. Observing the frame is the only path that keeps the viewer's action intact. A remount would repeat the first load experience and could show the ad note again, so the app must follow the frame rather than drive it.

The project already chose one history row per TMDB title and a single combined room write with `season`, `episode` and `server`. Writing raw ani.pm numbers would add fields, a rules change and a second source of truth for Resume. Reverse mapping is more work, but it keeps every existing reader of history correct, including Continue Watching, details and other devices.

Strict validation and coalescing protect the new path from the messy parts of third party messages. A wrong history row is worse than a missed one, so unmapped, partial and unavailable cases keep the last good row and explain the gap with a toast. No new telemetry is added because the app has no analytics surface for this path and a toast is enough feedback.
