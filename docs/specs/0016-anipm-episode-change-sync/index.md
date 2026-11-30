# 0016. Sync internal ani.pm episode changes with Continue Watching

**Date**: 2026 11 30
**Status**: In Progress

## Summary

When you press next or previous inside ani.pm, MovieHub currently keeps the old Continue Watching row because our player never listens for the frame's episode change message. This decision observes the frame, turns the new ani.pm episode back into our TMDB season and episode, and writes the existing history row and room record without reloading the frame. It keeps one row per title, uses no new database field, and leaves ani.pm untouched and uncovered.

## Requirements

**User stories**:
- As a viewer, I want next and previous inside ani.pm to move my Continue Watching row to the new episode, so Resume opens the episode I was actually watching.
- As a viewer, I want our episode picker to show the new episode without reloading the frame, so playback is not interrupted.
- As a room member, I want an allowed internal episode change to move the room with it, so everyone stays together.
- As a viewer with an episode that cannot be mapped, I want the old good row kept and a short reason shown, so I never resume a wrong episode.

**Acceptance criteria**:
- **AC-1**: On `episodechange` or a repeated `ready` from ani.pm, the bridge reads fresh state with `getState`, accepts only messages from the frame origin and source, and emits `onEpisodeChange` with `anilistId`, `episode`, `lang`, `hasPrevious`, `hasNext` and `paused`. A change expected from our own episode control or room follow is marked and does not emit a new change.
- **AC-2**: An accepted change reverse maps to a complete TMDB season and episode using the active match entries, the generated map fallback and TMDB `seasonCounts`. Our episode picker marks the new episode selected in place and the frame does not remount.
- **AC-3**: The existing history row is written at once with the new `lastSeason`, `lastEpisode`, `progressSec: 0`, `duration: 0`, and `server` set to `sourceId: anipm` with `anilistId`, `aniEpisode` and `lang`. The new `ready` and `timeupdate` events then overwrite the duration and progress. No new history field is added.
- **AC-4**: Resume from Continue Watching or details opens the stored AniList entry, ani.pm episode and second on any device, with the MovieHub fallback of spec 0009 when that entry cannot play.
- **AC-5**: In Watch Together, an allowed internal change publishes one `episode` action that writes `season`, `episode`, position `0`, `playing: !paused` from the same `getState` reply, and the full server together. The host can do this in host mode and any member can do it in open mode. A guest in host mode is put back after about 500 ms by sending `loadEpisode` with the room `server.aniEpisode`, the room `audio.lang` and `start: 0`, with the existing host controls message.
- **AC-6**: If `getState` times out or the frame unmounts while reading, no history or room write happens, late replies are ignored, and the sync state returns to idle.
- **AC-7**: If reverse mapping is missing or partial, or the new episode is not available in the current Sub or Dub language, the last good history and room state stay unchanged and one short toast gives the reason.
- **AC-8**: Rapid next and previous presses coalesce to the latest event. Only the final episode is written and stale reads cannot overwrite newer state.
- **AC-9**: An accepted change clears `currentTime`, `ended`, `lastTick` and autoplay flags in the bridge. The time reset is not reported as a seek and the old ended state does not start the next episode countdown.
- **AC-10**: Values from the frame are validated strictly and quietly. A message with an AniList id outside the active match entries for this title and season, a non positive integer episode, or an unexpected origin is ignored with no toast. A next split part is valid because its AniList id is in the active match entries.
- **AC-11**: Non animation titles never load the anime map or change behavior. The MovieHub server episode path, other pages and the frozen startup stay as they are.
- **AC-12**: `context/ani.pm.md` records the observed episode change payload and repeated ready behavior. Spec 0009 gains one pointer line to this spec, and the Firestore console rules are checked for nested `server.anilistId` and `server.aniEpisode` updates.
- **AC-13**: If a Firestore history or room write fails, the viewer sees one short toast. There is no tight retry loop, and the next progress save or room action can retry.
- **AC-14**: Expected changes from our episode bar, our next controls and room followers are marked before they reach the frame. A repeated `ready` matching the marked `(anilistId, aniEpisode)` is consumed without a second history or room write.
- **AC-15**: A signed out viewer still sees the local picker and playback state follow an internal change, but no history or room write is attempted and no toast is shown for the missing user.

## Decision

**Chosen option**: Option 1: Observe the frame and reconcile in place

We listen for the frame's episode change, read its authoritative state, reverse map to TMDB, and update our state, history and room without remounting ani.pm.

## Feature design

**Data model sketch**:

| Entity | Key | Fields used here | Rules |
|---|---|---|---|
| `history/{uid}.items[]` | one item per user and TMDB title | `lastSeason`, `lastEpisode`, `progressSec`, `duration`, `progress`, `server` with `sourceId`, `providerId`, `anilistId`, `aniEpisode`, `lang` | Existing fields only. `server` is set on ani.pm writes. One row per title. A new episode resets progress and duration to `0`; later frame events fill them. Signed out viewers have no row. |
| `watch_rooms/{id}` | room id | `title`, `season`, `episode`, `server` with `sourceId`, `providerId`, `anilistId`, `aniEpisode`, `audio`, `playing`, `position`, `control`, `members` | `season`, `episode` and `server` change in one write. No new field. |
| Anime match, browser and build artifact | `type:tmdbId` and `anilistId` | `a`, `s`, `o`, `episodes`, `start`, `via`, plus TMDB `seasonCounts` | `a` is required. `s` is nullable for whole show entries. `o` defaults to `0`. `via` is `map`, `search` or `manual`. Manual picks win in this browser. All entries for the title and season are valid, including the next split part. |
| ani.pm state, in memory only | `anilistId` and `episode` | `episode`, `hasPrevious`, `hasNext`, `lang`, `paused`, `currentTime`, `duration` | Read on `episodechange` and repeated `ready`. Never written to Firestore. |

**State transitions**:

`idle → reading → applying → failed → idle`

- `idle`: no active read. A new frame event starts a read unless it matches an expected change marker from our controls or a room follow.
- `reading`: one `getState` call is in flight. A newer event replaces the pending target, so only the latest is applied.
- `applying`: map, validate, update local state, write history and publish the room action when a user and room permit it.
- `failed`: write nothing, show one toast where the cause is user visible, then return to idle.
- Timeout or unmount during `reading` goes straight to idle and ignores late replies.

**API surface**:

| Surface | Direction | Key inputs | Key outputs | Auth or origin | Key errors |
|---|---|---|---|---|---|
| `episodechange` embed event | ani.pm to page | event envelope `{ ns, v, event, data }`, payload fields observed during build | trigger to read state | `event.source` is the frame and `event.origin` is ani.pm | ignored when origin or source is wrong |
| `ready` embed event | ani.pm to page | same envelope, repeated after episode changes | trigger to read state and refresh duration | same origin check | ignored when no response within 8 s |
| `getState` reply | page command through `aniPmPlayer.send` | matching command id | `result.state` with `anilistId`, `episode`, `lang`, `hasPrevious`, `hasNext`, `paused`, `currentTime`, `duration` | frame reply with matching id | timeout, no matching id, unmount |
| Expected change marker | Watch page to bridge | `anilistId`, `aniEpisode` from our episode control or room follow | suppresses one matching repeated `ready` | local React ref | none |
| `onEpisodeChange` callback | bridge to Watch page | fresh state from `getState` | accepted episode change for the Watch handler | local React callback | none |
| `animeMatch.reverseEpisode` reverse helper | local function call | `anilistId`, `aniEpisode`, `seasonCounts`, active match entries | TMDB `{ season, episode }`, or an `unavailable` reason | local call, no auth | missing map entry, episode beyond TMDB list |
| `recordWatch` | Watch page to Firestore | `uid`, `movie`, `season`, `episode`, `t: 0`, `duration: 0`, `server` | one updated history item | signed in owner only | skipped when signed out, denied write, offline |
| `publishState` episode action | Watch page to Firestore room | `season`, `episode`, `position: 0`, `playing: !paused` from the same `getState` reply, full `server` | one room document update | room member and control mode | skipped when signed out, denied action in host mode |
| `loadEpisode` putback command | Watch page to ani.pm | room `server.aniEpisode`, `room.audio.lang`, `start: 0` | frame returns to the room episode without a remount | frame command from the Watch page | timeout ignored |
| `context/ani.pm.md` update | documentation | observed event payload and repeated ready behavior | reliable contract for later player work | local repo change | none |

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| Accept a frame event | `anilistId`, `episode`, `lang`, `hasPrevious`, `hasNext`, `paused` | `getState` reply `result.state`, not the unconfirmed event payload |
| Accept a frame event | event trust | `readAniPmMessage` check of `event.source` and `event.origin` |
| Accept a frame event | accepted AniList id set | `useAniPmOption` active match entries for this title and season, including the next split part |
| Suppress an expected echo | marked `(anilistId, aniEpisode)` | Watch handler when our episode control or a room follow starts the change |
| Map the new episode | TMDB `season` and `episode` | `animeMatch.reverseEpisode` with active match entries, generated map fallback and `aniOption.basics.seasonCounts` |
| Map a manual pick | match entries | `useAniPmOption` active match from `mh:anime-match:{type}:{tmdbId}` |
| Write history | `uid` and TMDB title fields | Firebase auth user and the current `movie` prop; skip the write when `uid` is missing |
| Write history | `progressSec: 0` and `duration: 0` | decided rule for an episode change |
| Write history | first later progress and duration | new `ready` and `timeupdate` events after the change |
| Write history | `server.anilistId` and `server.aniEpisode` | fresh state from `getState` |
| Write history | `server.lang` | current Sub or Dub state, confirmed by fresh frame state |
| Publish room | `season`, `episode`, full `server` | reverse mapped target plus fresh `getState` values |
| Publish room | `position: 0` | decided start at 0 |
| Publish room | `playing` | `!paused` from the same `getState` reply |
| Publish room | permission | `together.allowed` and room `control` |
| Reject a change | toast reason | mapping result, availability reason, timeout or write failure branch |
| Put back a guest | target episode and server | current `room.server`, `room.episode` and `room.audio.lang` |
| Put back a guest | start second | `0` |
| Signed out viewer | local-only behavior | missing Firebase auth user, with no history or room write and no toast |
| Update the doc | observed event payload | real message captured during implementation |

**Key invariants**:

- TMDB season and episode are the single numbering shown and stored. ani.pm numbers are derived and kept only in `server`.
- One history row per user and TMDB title. A new episode replaces the old one.
- The first history write for a new episode carries `duration: 0`; later frame events fill it.
- Room `season`, `episode` and `server` always change in one write, with `playing` from the same state read.
- ani.pm stays unsandboxed, uncovered and without a click shield. No overlay or click interception is added.
- An internal change never remounts the ani.pm frame. A host mode putback uses `loadEpisode`, not a remount.
- Changes expected from our controls or room follows are marked and suppress the matching repeated `ready`.
- A next split part is valid when its AniList id is in the active match entries for the title and season.
- Signed out viewers change local state only.
- No new Firestore field, no new collection and no new environment value.
- No write on invalid values, timeout, unmount or partial mapping.
- Latest event wins when presses arrive quickly.
- No new log or metric. Do not fake a gesture or work around ani.pm controls.

**Security model**:

History writes stay owner only by `uid`. Room writes stay member only and follow the existing host mode or open mode rule. Frame messages are accepted only from the ani.pm frame window and origin, with a positive integer episode and an AniList id in the current active match entries for the title and season, including the next split part. No regulated data is involved. The console rules need a check that nested `server.anilistId` and `server.aniEpisode` are allowed on episode updates, but no rule text changes in this repo.

**Configuration required**: None. No new environment value or credential.

**Critical test scenarios**:
- Happy path: watch an anime on ani.pm, press its next control, see the picker and Continue Watching move to the new TMDB episode with no frame reload, verifies **AC-1**, **AC-2**, **AC-3**, **AC-9**.
- Split part and whole show: press next across an AniList part boundary and on a whole show entry, then Resume on another device, verifies **AC-2**, **AC-4**, **AC-10**.
- Expected echo: use our own Next button and a room follow, confirm the repeated `ready` makes no second history or room write, verifies **AC-14**.
- Room open mode: a member presses next inside ani.pm and every member moves to the same episode and server, verifies **AC-5**.
- Room host mode: a guest presses next and is put back to the room episode with `loadEpisode`, the room language and second `0`, with the host controls message and no remount, verifies **AC-5**.
- Unmapped or unavailable: press next to an episode TMDB does not list or the current language lacks, see the old row kept and one toast, verifies **AC-7**.
- Rapid changes: press next then previous quickly, see only the final episode written, verifies **AC-8**.
- Timeout and unmount: block `getState` or leave the player before the reply, see no write and no late update, verifies **AC-6**.
- Bad message: send a message from another origin or with an AniList id outside the active match entries, see it ignored without a toast, verifies **AC-10**.
- Signed out viewer: confirm the local picker follows an internal change with no Firestore write and no toast, verifies **AC-15**.
- Non anime: open a normal movie and confirm no anime map load and no new behavior, verifies **AC-11**.
- Write failure: deny the Firestore write, see one toast and a later save succeed, verifies **AC-13**.
- Documentation check: confirm `context/ani.pm.md` carries the observed payload and spec 0009 points here, verifies **AC-12**.

## Build plan

1. Extend `useAniPmPlayer.js` to handle `episodechange` and repeated `ready`, call `getState`, validate the frame origin, a positive integer episode and an AniList id in the active match entries, mark expected changes from our controls and room follows, reset playback state, and expose `onEpisodeChange` with `paused` plus episode fields. Record the observed payload in `context/ani.pm.md`. Satisfies **AC-1**, **AC-9**, **AC-10**, **AC-12**, **AC-14**.
2. Add the reverse episode helper in `animeMatch.js` or `useAniPmOption.js`, using active match entries including the next split part, the generated map fallback and `seasonCounts`, with a reason for missing or partial results. Satisfies **AC-2**, **AC-7**, **AC-10**, **AC-12**.
3. Wire the Watch handler with the `idle`, `reading`, `applying`, `failed` state machine, coalescing and guards so the picker and server state update in place with no remount, including the signed out local-only path. Satisfies **AC-2**, **AC-6**, **AC-8**, **AC-9**, **AC-14**, **AC-15**.
4. Write history at once with `t: 0`, `duration: 0` and the full ani.pm server, skip the write when signed out, guard with `aniInStep`, `sameAni` and `onThisEpisode`, then let `ready` and `timeupdate` fill progress and duration. Satisfies **AC-3**, **AC-4**, **AC-8**, **AC-15**.
5. Publish the room episode action with `season`, `episode`, `position`, `playing: !paused` from the same state read and full server in one write, with control mode checks. Put a host mode guest back with `loadEpisode` using the room `server.aniEpisode`, `audio.lang` and `start: 0`, with the existing message and no remount. Satisfies **AC-5**, **AC-14**.
6. Add rejection and failure handling for unmapped, partial, unavailable, invalid, timeout, unmount and Firestore failure cases with one toast each where the viewer needs to know, and stay quiet for invalid messages and signed out viewers. Satisfies **AC-6**, **AC-7**, **AC-10**, **AC-13**, **AC-15**.
7. Run regression checks for non anime titles, MovieHub playback, other pages, the frozen startup, no remount, no overlay, no duplicate writes from expected echoes and the signed out path. Check console rules and add the pointer line to spec 0009. Satisfies **AC-11**, **AC-12**, **AC-14**, **AC-15**.

## Consequences

**Positive**:
- Continue Watching follows the episode you actually watched inside ani.pm.
- Resume keeps the exact AniList entry and episode on every device.
- Rooms follow allowed internal changes with one write and no split state.
- The frame keeps running, so no first load replay or ad note repeat.

**Negative / tradeoffs**:
- Reverse mapping remains a source of edge cases for split parts, whole show runs and manual picks.
- An unmapped or unavailable change keeps the old row and needs a toast, so the row can legitimately lag the frame.
- Strict validation ignores some real messages if ani.pm changes its payload without notice.
- The console rules check is a manual release step outside the repo.

**Neutral**:
- No schema change, no new field, no new environment value and no new telemetry.
- Spec 0009 keeps its requirements and gains one pointer line to this decision.
- The frozen startup and other pages are untouched.

## Follow-up

- [ ] Confirm the real `episodechange` payload shape while implementing and write it into `context/ani.pm.md`.
- [ ] Check the Firebase console rules allow nested `server.anilistId` and `server.aniEpisode` on episode updates.
- [ ] Add the pointer line in spec 0009 once this spec is confirmed.
- [ ] Revisit this decision if ani.pm publishes a documented episode change contract, so the bridge can read the payload directly instead of calling `getState`.
