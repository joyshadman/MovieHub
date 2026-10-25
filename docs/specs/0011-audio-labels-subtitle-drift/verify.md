# Verify: Audio language labels and subtitle drift fix · spec 0011 · updated 2026-10-25
_Steps derived from spec 0011 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Desktop, open Fight Club (TMDB 550), wait for the server check (a few seconds), open Settings, Servers → Giant shows "English · Hindi" on a second muted line, Super Barbarian "English", Bowler "English", Titan and the others no language line; the Down / HD / 4K tags are unchanged → AC-1, AC-2
- [ ] Desktop, pick Giant → the top right badge reads "Giant… · English · Hindi" (truncated with an ellipsis if long) → AC-3
- [ ] Desktop, pick "Best available" → badge shows only "Auto server", no languages → AC-3
- [ ] Desktop, switch to a backup source (VidLink, VidSrc) or ani.pm on an anime → no badge languages anywhere → AC-3
- [ ] Desktop, let the rotation move from one server to the next → the badge languages follow the new server (none for a silent server) → AC-3
- [ ] Network tab: count `api.framextv.tech/api/stream` requests while opening a title and opening Settings → exactly one per server from the server check (plus the existing Giant audio request when Settings opens), nothing added by the labels → AC-4
- [ ] TV title: change episode right after the player opens, before the check answers → no labels from the previous episode ever show; labels for the new episode appear once its check answers → AC-4
- [ ] Block one stream request (DevTools request blocking on one `provider=` URL) and reload → that server shows no language and is not skipped as empty; the check is asked again after about 30 s instead of 5 minutes → AC-4
- [ ] Desktop, subtitles on with a file whose cues were multiplied by 25 / 23.976 (served locally or via a request override) and a last line within ~1 minute of the end → once the video length is known, "Subtitle timing adjusted for frame rate" with Undo shows top center inside the player, also in full screen and while the controls are hidden, and fades after 8 s → AC-5
- [ ] Press Undo (also by keyboard: Tab to it, Enter) → original timings return and the notice hides → AC-6
- [ ] Settings, Subtitles, Style & timing → a "Frame rate fix" switch shows (off after Undo); turning it on scales again; the ± timing offset moves the subtitles with the switch on and off → AC-6
- [ ] Fight Club English subtitle file (ends 0.16% past the video) → no notice, no switch, timings unchanged → AC-7
- [ ] A file ending about 4% before the video, and a good file with a stray "Synced by" line 4 minutes after the last real line → no notice, no switch → AC-7
- [ ] Phone viewport (Pixel 7): subtitles still come from frameXTV's own player, no notice, no switch; Settings, Servers lists only sources as before (MovieHub server rows exist only with our desktop controls) → AC-8, AC-1
- [ ] Watch Together, two desktop members on a drifted file → both see the notice; one presses Undo → the other stays scaled, and the room document gets no write (watch the Firestore `subs` field) → AC-8

## Value sourcing
- [ ] Languages come from `audioTracks` labels; a "Track 2" label falls back to its `language` code turned into a name ("hi" → Hindi) → audioTracks row
- [ ] A server whose answer marks the second track `default: true` lists that track first → order row
- [ ] Two tracks "English" and "english" show once → deduping row
- [ ] Bowler's "720p | English" counts as English; a label like "480p | <b>x</b>" or text over 20 characters is dropped → Bowler row
- [ ] Badge languages are the page's `providerId`'s; none with Auto server or a non frameXTV source → badge row
- [ ] A check result for another title or episode is ignored → which episode row
- [ ] Drift check waits for a length over 300 s reported equal (within 1 s) twice in a row; a length change over 2% within the same load runs it again → video length row
- [ ] Stray trailing cues more than 60 s after the cue before them are dropped before the file's end is measured → lastEnd row
- [ ] Only 23.976/25 and 24/25 are tried; a file 10% past the end is left alone → candidate ratios row
- [ ] Accept margin is max(15 s, 0.5% of the length) → accept margin row
- [ ] Notice shows only while the fix is on and for 8 s after it is applied → notice row
- [ ] Switch shows only when a ratio was found, its value is whether the fix is on → settings switch row
- [ ] Drawn time = start × ratio + offset when on, start + offset when off → overlay row

## Commands
- [ ] `npm run build` → builds with no errors → all
- [ ] `npx eslint src/Pages/Watch.jsx src/services/frameX.js src/services/subtitles.js src/components/player/SettingsMenu.jsx` → no problems → all

## Acceptance-criteria coverage
- AC-1 server rows and phone step · AC-2 Bowler steps · AC-3 badge steps · AC-4 network, stale episode, failed server steps · AC-5 drifted file step · AC-6 Undo and switch steps · AC-7 Fight Club, early and stray steps · AC-8 phone and room steps
