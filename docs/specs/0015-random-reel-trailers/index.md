# 0015 · Random reel trailers

**Status**: Assumed
**Date**: 2026 11 30
**Authorized by**: Joy Shadmane, during /develop

Decision record in [rationale.md](rationale.md). Verify steps in [verify.md](verify.md).

## Code area
`src/utils/reels.js`, `docs/scope/scope.md`

## Requirements
1. Opening `/reels` builds a feed whose titles differ across loads when the trending pool has more than 20 trailers.
2. The feed still uses only daily trending movies and shows, skips titles without a YouTube trailer key, is capped at 20, and keeps both types in the mix.
3. Retry after an error builds a new random feed.
4. Navigation, playback, My List, reduced motion and the frozen startup screen stay unchanged.
5. Lint on touched files and `npm run build` pass.

## Ratify
This decision was recorded by /develop, not deliberated. Run `/architect trailer reels: ratify the random reel feed rule` to deliberate and ratify it. Until then it stays flagged as an owed decision, and it does not block marking the feature done.
