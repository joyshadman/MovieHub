# 0011 · Server audio language labels and subtitle frame rate drift fix

**Date**: 2026-10-25
**Status**: In Progress

## Summary

The watch player will show the audio language of each frameXTV server, but only when the server itself says what it is (Giant, Super Barbarian, and Bowler today). On desktop it will also catch one kind of broken subtitle timing on its own: a file made for a different frame rate (the video speed, in frames per second), which drifts further out of sync as the movie goes on. The fix is narrow and will not fire often; when it does, a notice and a settings switch let you undo it. Both features reuse data the player already loads, so they add no new requests.

## Requirements

**User stories**:
- As a viewer choosing a server, I want to see which audio language it plays so I can pick the dub I want.
- As a viewer watching with subtitles on desktop, I want subtitles made for the wrong frame rate fixed for me, so they don't drift further and further from the dialogue.

**Acceptance criteria**:
- **AC-1**: In Settings, Servers (on every device), each server whose stream answer for this title or episode states audio languages shows them on a second line under its name, default language first, joined by " · " (Giant: "English · Hindi"). The existing right side tag (Down, HD, 4K) is unchanged. A server that states no language shows no language text.
- **AC-2**: Bowler's languages come from the text after "|" in its source quality labels ("720p | English" counts as English), keeping only text of letters and spaces, 20 characters or fewer.
- **AC-3**: On desktop, the badge naming the current server also shows that server's languages, in the same format, once known. It shows nothing extra when no frameXTV server is chosen (Auto server, or a non frameXTV source such as ani.pm), and it follows the rotation when the server changes.
- **AC-4**: The labels add no network requests. They come from the per title or per episode server check the player already runs. Until that check answers, or for a server that failed or timed out in it, no language shows. An answer that arrives after the viewer moved to another episode is ignored.
- **AC-5**: On desktop, once a subtitle file's cues and the video's length are known, the player runs the drift check (rules in Key invariants). When it finds a ratio, the player scales every cue by it and shows a notice inside the player, "Subtitle timing adjusted for frame rate", with an Undo button.
- **AC-6**: Undo restores the file's original timings and hides the notice. Subtitle settings show a "Frame rate fix" switch whenever the check found a ratio, so the fix can be turned off or back on after the notice fades. The manual timing offset keeps working on top of either the scaled or the original timings.
- **AC-7**: A file is never changed when the check finds no ratio: its last cue (after dropping stray trailing cues) ends before the video ends, or less than 2% after it, or no ratio brings it within the accept margin. Fight Club's English file (0.16% past the end) stays as it is.
- **AC-8**: Phone subtitles (drawn by frameXTV's own player) behave exactly as before. In a Watch Together room each desktop member's player runs the check on the file it shows; auto scaling, Undo, and the switch are personal and never published to the room.

## Decision

**Chosen option**: Option 1: Read languages from the existing server check, auto fix only overshooting drift.

Show a server's audio languages only when its own stream answer states them, and automatically scale subtitle timings only when the file runs past the end of the video by a known frame rate ratio, with a notice, Undo, and a settings switch.

## Feature design

**Data model sketch**: none stored. In memory only:
- Server check result per title or episode (`streamQuery` key, as today): `{ empty: string[], audio: { [serverId]: string[] } }`, each list already ordered default first. Cached 5 minutes when every server answered, 30 seconds when any server failed or timed out.
- Drift state in the Watch page, keyed by `driftKey = subtitle url + loadKey` (`loadKey` already covers source, server, season, episode, and reload): `{ key, ratio: number | null, on: boolean }`, where `on` starts `true` when a ratio is found.

**State transitions** (drift, per `driftKey`): `waiting` (cues or a known length missing) → `checked` with `ratio` or with `null`. With a ratio: `on` ↔ `off` by Undo (to off) or the settings switch (either way). A new `driftKey` starts again at `waiting`. Within one `driftKey`, if the known length later changes by more than 2%, the check runs again from the original cues and `on` resets to `true` (a found ratio) or the state becomes `null`.

**API surface** (internal functions, no new endpoints):

| Function | Where | Inputs | Outputs | Errors |
|---|---|---|---|---|
| `checkProviders(ref)` (replaces `findEmptyProviders`) | `src/services/frameX.js` | `{ id, isTV, season, episode }` | `Promise<{ empty, audio }>` | a server that fails or times out counts as unknown: not empty, no languages |
| `audioOf(answer)` | `src/services/frameX.js` | one stream answer | language display names, default first, deduped | none, returns `[]` |
| `findDriftRatio(cues, duration)` | `src/services/subtitles.js` | parsed cues, video length in seconds | a ratio, or `null` | none, returns `null` on missing or bad input |
| `scaleCues(cues, ratio)` | `src/services/subtitles.js` | cues, ratio | a new array with `start` and `end` multiplied; the input is never changed | none |

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Server row, badge | a server's languages from `audioTracks` | `audioOf` over that server's `/api/stream` answer in the server check: the union over all `sources[]` of each `audioTracks[]` entry's `label`; if the label is empty or matches `/^track \d+$/i`, its `language`, turned into a display name with `Intl.DisplayNames` when it is a 2 or 3 letter code; anything still empty is dropped |
| Server row, badge | order | entries with `default === true` first (the first default wins), then the order they appear in |
| Server row, badge | deduping | case insensitive, trimmed display name; the first copy is kept |
| Server row, badge | Bowler's languages | union over `sources[].quality` of the trimmed text after the last "\|", kept only if it matches `/^[A-Za-z ]{1,20}$/` |
| Badge | which server's languages | the page's `providerId`; nothing when it is null or the source is not frameXTV |
| Server row, badge | which episode's answer | the `streamQuery` key of the current title and episode; a result for another key is ignored |
| Drift check | the video's length | `player.duration`, counted as known when finite, over 300 s, and equal within 1 s in two consecutive `timeupdate` messages |
| Drift check | the file's end (`lastEnd`) | the largest cue `end` after dropping stray trailing cues: while the last cue starts more than 60 s after the end of the cue before it, drop it |
| Drift check | candidate ratios | constants in `subtitles.js`: `(24000 / 1001) / 25` (about 0.95904) and `24 / 25` (0.96) |
| Drift check | accept margin | `max(15, duration * 0.005)` seconds |
| Notice | whether it shows | a ratio was found for the current `driftKey`, `on` is true, and fewer than 8 s have passed since it was applied |
| Settings switch | whether it shows, its value | a ratio exists for the current `driftKey`; value is `on` |
| Overlay | the drawn cue times | one `useMemo` in `Watch.jsx`: `on && ratio ? scaleCues(cues, ratio) : cues`, then the existing manual offset is added when drawing |

**Key invariants**:
- A language is shown only when the server's own answer states it; never derived from the title.
- Trigger: `lastEnd >= duration * 1.02`. Accept a ratio `r` when `lastEnd * r <= duration + margin`. If both ratios pass, use the one leaving `lastEnd * r` closest to `duration` (the two differ by 0.1%, so the choice is close to arbitrary and harmless).
- The check runs once per `driftKey` when cues and a known length are both present, and again only if the known length changes by more than 2% within that key.
- Scaled cues are produced in exactly one place (the `useMemo` above). The subtitle cache keeps the original cues, so Undo and the switch are instant.
- Drawn time of a cue = `start * ratio + offset` when on, `start + offset` when off.
- Nothing about the drift fix is ever published to a room or written anywhere. The shared room offset is applied as usual on top.
- No change to frameXTV's own subtitle rendering on phones.

**UX details**:
- Notice: top center inside the player's own container (so it shows in full screen and in the rotated phone stage), above the subtitle overlay and below the settings panel, shown even while the controls are hidden, `role="status"`, fades after 8 s. Undo is a real button reachable by keyboard.
- Settings switch: in the Subtitles part of Settings, next to the timing offset, labelled "Frame rate fix", shown only when a ratio was found.
- Server row: languages on a second, muted line under the server name.
- Badge: "Giant XI · English · Hindi"; truncate with an ellipsis if it doesn't fit.

**Security model**: no change. Read only public API data, nothing stored or sent.

**Configuration required**: none.

**Critical test scenarios**:
- Happy path: in Settings, Servers, Giant reads "English · Hindi", Super Barbarian "English", Bowler "English", Titan nothing, on desktop and on a phone, verifies **AC-1**, **AC-2**.
- Badge on desktop for Giant shows its languages after the check answers; with Auto server or ani.pm it shows only the name, verifies **AC-3**.
- Network log shows no stream requests beyond the existing server check; switching episode before the check answers shows no labels from the old episode, verifies **AC-4**.
- A file whose cues are all multiplied by 25 / 23.976 is scaled back and the notice shows; Undo restores it; the settings switch turns it back on; the manual offset still moves either version, verifies **AC-5**, **AC-6**.
- Fight Club's English file, a file ending 4% early, and a good file with a stray "Synced by" line 4 minutes after the last real line are all left alone, verifies **AC-7**.
- On a phone viewport subtitles behave as before; in a room, two desktop members both get the fix, and one member's Undo leaves the other scaled and writes nothing to the room, verifies **AC-8**.

## Build plan

Tracer Bullet: each slice runs end to end (data to visible UI) before the next.

1. Extend the server check in `frameX.js` into `checkProviders` returning `{ empty, audio }`, with `audioOf` reading `audioTracks` and Bowler's quality labels, the label rules above, and the 5 minute or 30 second cache. Move the one caller in `Watch.jsx` to it, storing `audio` even when `empty` is empty and ignoring a stale key. Satisfies **AC-2**, **AC-4**.
2. Show the languages on a second line under each server in Settings, Servers. Satisfies **AC-1**.
3. Show the current server's languages on the desktop badge. Satisfies **AC-3**.
4. Add `findDriftRatio` (stray cue filter, trigger, ratios, margin) and `scaleCues` to `subtitles.js`. Satisfies **AC-5**, **AC-7**.
5. In the Watch page, add the drift state keyed by `driftKey`, the known length rule, the single `useMemo` for drawn cues, the in player notice with Undo, and the Frame rate fix switch in Subtitle settings; never publish any of it to the room. Satisfies **AC-5**, **AC-6**, **AC-8**.

## Consequences

**Positive**:
- Viewers can find the Hindi dub on Giant without opening each server.
- A frame rate mismatched file that runs past the end stops drifting, with no effort from the viewer.

**Negative / tradeoffs**:
- Most servers show no label today; the feature looks thin until frameXTV reports more.
- A label can be wrong when frameXTV switches servers inside its frame; we can't detect that.
- The drift fix fires rarely: files whose last line comes well before the end of the credits, and files that drift but end early, are not fixed, and the manual offset can't fix them either.
- It can misfire on a good file (for example an extended cut's subtitles against a theatrical stream); the notice, Undo, and switch are the safety net.
- In a room, the shared offset was tuned by whoever set it on their own timing; a member who turned the fix off, or a phone member, may see slightly different timing.
- Labels appear a few seconds after the player opens, when the server check answers.

**Neutral**:
- `findEmptyProviders` is renamed and its result changes shape; its one caller in `Watch.jsx` moves with it.
- The notice must render inside the player's own container, because a page level toast is hidden while the player is full screen.

## Follow-up

- [ ] Best fitting file per language (skip half movie files like Fight Club "English (3)"), and remembering a viewer's manual offset per title: both raised and deferred during design on 2026-10-25.
- [ ] Spec 0007 is still `Assumed` and its AC-5 verify steps describe a Miner first order that changed on 2026-10-24; ratify it with `/architect` when you can.

Decision history (context, options, rationale): [rationale.md](./rationale.md).
