# 0011 · Rationale

Decision history for [spec 0011](./index.md): the context, the options weighed, and why the chosen one won.

## Context

Viewers can't tell which server carries which audio language. frameXTV's stream API (`api.framextv.tech/api/stream`) is the only place that says, and only some servers fill it in. Checked live on 2026-10-25 for Fight Club and Game of Thrones S1E1:

| Server | What it reports |
|---|---|
| Giant | `audioTracks`: English (default) and Hindi |
| Super Barbarian | `audioTracks`: English |
| Bowler | no `audioTracks`, but quality labels like `"720p \| English"` |
| Titan, Minion Prince, Battle Copter, Root Rider, Royal Champion | nothing |

The HLS playlists themselves don't help: Super Barbarian's names its four audio tracks only "Track 1" to "Track 4", and the others list none. The stream answers are per episode for TV, not per title. frameXTV can also switch servers inside its own frame without telling us (seen 2026-10-24: Titan became Royal Champion), and its postMessage API does not expose the active server. So any label describes the server we asked for, not proof of what is playing.

Subtitles come from frameXTV's subtitle API (OpenSubtitles files) and are drawn by our own overlay on desktop, with a manual timing offset that a Watch Together room shares (spec 0007). Truly automatic sync would need to hear the dialogue, but the video plays in a frame on another site, and the browser gives our page no access to its audio. What we can see is the video's length (frameXTV's `timeupdate` messages carry `duration`) and every cue's time in the file. A file made for 23.976 fps video but played against a 25 fps copy (or the reverse) is off by a fixed ratio of about 4%, so the error grows from zero at the start to minutes by the end, and the manual offset can't fix it.

The length comparison is noisy. Files usually end before the video does, because of end credits, so "ends about 4% early" looks exactly like a normal movie with long credits. "Runs past the end" is far more telling, but needs margins: Fight Club's correct English file ends 13 s after frameXTV's slightly trimmed copy (0.16% past the end), and OpenSubtitles files often carry a stray "Synced by" or advert line minutes after the real last line. frameXTV offers up to 3 files per language; Fight Club's "English (3)" covers only the first 68 minutes (an old two CD release), a case left for later (see Follow-up).


## Options considered

### Option 1: Read languages from the existing server check, auto fix only overshooting drift (chosen)

Extend the per title server check (which already fetches every server's stream answer to find empty servers) to also keep each server's reported languages. Add a pure drift check over the parsed cues and the video length that acts only when the file clearly runs past the end, applied automatically with a notice, Undo, and a settings switch.

**Pros**:
- No new requests, no new dependency, no stored data.
- Never shows a language a server didn't state.
- Viewers who hit a mismatched file never watch it drift; a wrong guess is one tap from reversal.

**Cons**:
- Most servers show no label today.
- The drift fix fires rarely: only when the last line of dialogue falls near the video's end. Films whose last line comes 3 to 6 minutes before the end of the credits are not caught.
- It can still misfire on a good file (an extended cut's subtitles against a theatrical stream, or a stray line the trailing cue filter misses).

### Option 2: Guess unknown languages from TMDB's original language

Label silent servers with the title's original language, marked as a guess.

**Pros**:
- Every server gets a label.

**Cons**:
- Often wrong for exactly the case viewers care about (a dubbed copy), and a wrong label is worse than none.

### Option 3: Fix drift in both directions

Also scale files that end about 4% before the video.

**Pros**:
- Catches files made for PAL video played against film rate copies.

**Cons**:
- Can't be told apart from a normal file on a movie with 4 to 6 minutes of credits, so it would wrongly stretch good subtitles and lean on Undo.

### Option 4: A manual "Fix frame rate" button instead of auto apply

Run the same check, but only offer a button in Subtitle settings when it fires.

**Pros**:
- No surprise changes, no notice or Undo state, trivially personal in rooms.

**Cons**:
- A viewer has to notice the drift, open settings, and know what a frame rate fix is; most won't, so the drifting file stays.

### Option 5: Audio based sync

Detect speech in the soundtrack and line the cues up with it.

**Pros**:
- Fixes constant offsets and drift alike, the real "auto sync".

**Cons**:
- Impossible here: the video plays in a frame on frameXTV's site, and the browser gives our page no access to its audio. Fetching the stream ourselves would only work for some servers and could still describe a different stream than frameXTV ends up playing.


## Rationale

Both features lean on what the player already knows for sure. The per title server check already downloads every server's stream answer, so the language labels are free and always match what that server said. Showing nothing for silent servers keeps every label true; a TMDB guess would be wrong for the very dubbed copies viewers want to tell apart.

For drift, the deciding force is that end credits make "ends early" ambiguous, while "runs past the end" is rare for a correct file once stray trailing lines are dropped. The 2% trigger sits well above the 0.16% trimming seen on Fight Club and below the 4.1% to 4.3% frame rate jumps. The engineer chose auto apply with a notice over a manual button (Option 4): a viewer who doesn't know what frame rate means would never find the button. The settings switch keeps the manual path anyway. The cross check (2026-10-25) showed the fix will fire rarely; it is kept because it costs no requests and fixes a case nothing else can, while its misfires are visible and reversible. Audio based sync was the engineer's original hope, but the cross site frame rules it out.
