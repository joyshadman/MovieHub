# Verify: About page explanation copy · scope row 25 · updated 2026-12-01

_Steps derived from the Done when line of scope row 25. This feature needed no design spec. `/check verify` runs these; `/test` can lock the durable ones._

## UI / manual

- [ ] Open `/about` → the hero says `MovieHub is a movie streaming platform.` and the line below explains browsing movies and shows, saving and picking up where you left off → Done when: short friendly words about the site
- [ ] Hero has no `Our story` button and no `Watch showreel` button; `Take the tour` still works → Done when: hero matches the requested copy and controls
- [ ] Read the Our story section → eyebrow is `Our story`, heading is `Made so you can watch with less hassle.`, and the text explains why MovieHub exists and what it grew into → Done when: short friendly words about the page
- [ ] Confirm each section exists on the page: `#about`, `#story`, `#values`, `#developer`, `#updates`, `#community` → Done when: every section and anchor still work
- [ ] As a signed in admin, publish an update and delete one → both still work → Done when: updates and admin actions still work
- [ ] As a signed out or non admin user, the publish form and delete buttons do not appear → Done when: updates and admin actions still work
- [ ] Check phone, tablet and desktop widths → hero and story layout unchanged except the hero text/buttons and story text/headline → Done when: no card or layout changes

## Commands

- [ ] `npx eslint src/Pages/About.jsx` → no errors → Done when: no card or layout changes
- [ ] `npm run build` → build completes without errors → Done when: no card or layout changes

## Scope criteria coverage

- Site and page copy covered by steps 1 and 3
- Hero controls covered by step 2
- Anchors and navigation covered by step 4
- Updates and admin covered by steps 5 and 6
- Layout unchanged covered by step 7 and both commands