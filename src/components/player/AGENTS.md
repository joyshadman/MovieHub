# Watch player

## Overview

The full screen Watch player: the page is `src/Pages/Watch.jsx`, and the hooks and panels it uses live here. It plays a TMDB title through third party frames (frameXTV first, two plain backup embeds, and ani.pm for anime only), adds our own controls and subtitles where the frame allows it, and ties playback to history and Watch Together rooms. Background on frameXTV's message API is in [docs/video-player.md](../../../docs/video-player.md).

## Key files

| File | Owns |
|---|---|
| `src/Pages/Watch.jsx` | The player page: source choice, server rotation, history writes, room wiring, ani.pm state |
| `src/config/streamSources.js` | The source list (`framex`, `vidlink`, `vidsrc`, `anipm`) and their embed URLs |
| `src/services/frameX.js` | frameXTV embed URL, message reader, server list, audio and subtitle lookups |
| `useFrameXPlayer.js` / `useAniPmPlayer.js` | Command and event bridge for each frame (`postMessage`) |
| `useAniPmOption.js` | Whether ani.pm can play this episode, as a state machine (`checking`, `ready`, `none`, `unavailable`, `unsure`, `error`) |
| `src/services/animeMatch.js` | TMDB to AniList match and episode mapping, from `public/anime-map.json` |
| `useWatchTogether.js` / `TogetherPanel.jsx` | Room sync and the members and chat panel (`src/services/watchTogether.js`) |
| `src/services/subtitles.js` / `SubtitleOverlay.jsx` | Our subtitle files, the frame rate drift fix, and drawing cues |

## Conventions

- TMDB season and episode are the only numbering the site shows and stores. ani.pm entry and episode numbers are derived (`resolveEpisode`) for the frame and kept in `server` so other devices play the same episode.
- Which source a viewing starts on: a room link opens on the room's `server`, then a Resume target on its stored `server.sourceId`, else a fresh play (anime starts on ani.pm). A hand pick lasts only for that viewing (spec 0009, AC-15).
- In a room every member loads the room's server and ani.pm entry, never their own match. `season`, `episode` and `server` change in one write.
- Our own controls and subtitles exist only on desktop frameXTV. Phones, tablets, dub mode, volume boost mode (`boostMode`) and ani.pm use the frame's own controls (`ownControls`).
- frameXTV's JSON API is called through `/fx` (rewritten in `vercel.json`, proxied in `vite.config.js`), never straight from the browser.

## Gotchas

- Every frame is sandboxed with `FRAME_SANDBOX` (no pop ups, no top navigation) except ani.pm. Its terms require it to run unsandboxed, uncovered, with no click interception, so never put an overlay or a sandbox on it.
- ani.pm and the anime map load only for TMDB genre Animation (id 16, `isAnimation`). Non anime titles must never touch them.
- `public/anime-map.json` is built by `prebuild` and git ignored. Corrections for everyone go in `src/data/animeOverrides.json`; the committed fallback is refreshed with `npm run anime-map`.
- Our volume never goes above 1: frameXTV's `setVolume` writes `video.volume` directly, and the audio sits in a cross origin frame we can not amplify. Boost exists only as frameXTV's own Audio Boost menu (150% free, higher levels behind its wallet gate), so "Boost" reloads in its own player (`enterBoost`), for this viewer only.
- Firestore rules are not in the repo. A new field on rooms or history needs a rules update in the Firebase console.
- `Watch.jsx` is large and stateful: many effects read the latest handlers through `latest.current`. Check the existing ref before adding a new effect that calls `chooseSource` or similar.

## Related specs

- [0004](../../../docs/specs/0004-watch-progress-sync/index.md) watch progress · [0005](../../../docs/specs/0005-watch-together/index.md) Watch Together · [0007](../../../docs/specs/0007-room-subtitles-dubs-tour/index.md) room subtitles and dubs · [0009](../../../docs/specs/0009-anime-tmdb-first-anipm-backup/index.md) anime on ani.pm · [0011](../../../docs/specs/0011-audio-labels-subtitle-drift/index.md) audio labels and subtitle drift

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
