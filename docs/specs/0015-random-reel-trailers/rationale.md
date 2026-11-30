# Rationale · 0015 Random reel trailers

Decision record moved here when the verify steps were saved.

## Owed decision
Spec 0012 fixes the reel feed to alternating daily trending movies and shows in trending order. You asked for random titles on every load, which changes which titles enter the feed and their order. The rule for that randomness was not recorded.

## Assumption built on
Each call to build the feed still reads TMDB daily trending for movies and shows, and still uses existing YouTube trailer keys with titles that have no key skipped. The movie candidates and show candidates are each shuffled with `Math.random()` before they are interleaved, so every load picks a different set of up to 20 titles while both types stay represented. Trailer keys are resolved in that shuffled order, and the feed stops once 20 titles with keys are found. Retry builds another random feed. No new data source, field, setting or screen is added.
