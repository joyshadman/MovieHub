# Verify: Smooth Continue Watching row · scope row 24 · updated 2026-12-01

_Steps derived from the Done when line of scope row 24. This feature needed no design spec. `/check verify` runs these; `/test` can lock the durable ones._

## UI / manual

- [ ] Sign in with watch history, then open Home → the row shows real titles, episode labels and progress bars → Done when: real history data
- [ ] Desktop, press a card and move the pointer sideways → the row follows the pointer without stutter → Done when: no stutter on desktop
- [ ] Release after a short sideways drag → the row eases to the nearest card with gentle easing → Done when: gentle snap
- [ ] Drag vertically on a card → the page scrolls and the row does not take over the gesture → Done when: no stutter on desktop
- [ ] Tab to the left and right arrows and activate each → the row moves one card with a visible focus ring → Done when: arrows and keys still work
- [ ] Focus the row and press ArrowRight then ArrowLeft → the row moves one card each time → Done when: arrows and keys still work
- [ ] After a drag, Tab to Resume or Remove on a card and press Enter → the chosen action runs → Done when: arrows and keys still work
- [ ] Turn on reduced motion, then drag, use an arrow and press an arrow key → no pointer slide, and arrows and keys jump instantly → Done when: reduced motion turns the slide off
- [ ] Phone viewport, drag a card sideways with a finger → the row scrolls natively with the finger and snaps to a card on release → Done when: no stutter on phone
- [ ] Phone viewport, swipe vertically on a card → the page scrolls normally → Done when: no stutter on phone
- [ ] Remove one card, then use Clear all → the row updates and a toast confirms each action → Done when: real history data

## Commands

- [ ] `npx eslint src/Pages/ContinueWatching.jsx` → no errors → Done when: arrows and keys still work
- [ ] `npm run build` → build completes without errors → Done when: whole row

## Scope criteria coverage

- Real history data covered by steps 1 and 11
- Drag without stutter covered by steps 2, 4, 9 and 10
- Gentle snap covered by step 3
- Arrows and keys covered by steps 5, 6 and 7
- Reduced motion covered by step 8
- Build health covered by both commands
