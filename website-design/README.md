# Newspaper showcase

Open `global-toleen-design.html` at the project root with VS Code Live Server. Its single main stylesheet is root-level `website-design.css`; supporting scripts and chart styles live in `website-design/`, and all photographs and SVG textures live in `website-design/images/`. No package installation or external font/CDN connection is required.

## Current newspaper layout

At widths of 1200px and above, articles use roughly 78% of the page and an internal “Elsewhere in this edition” photo column uses the remaining 22%. The overview links to all five team stories; each expanded article omits itself. Narrower layouts put related stories below the article, with two columns on mobile. All five contributions are integrated; photographs remain labeled as context.

For all five completed charts, edit the full explanation paragraphs in the overview's marked `data-story-copy` blocks. The map retains `#map-explanation-copy` there. Expanded articles and decorative zoom previews contain only their brief introductory reminders. `newspaper-layout.js` mirrors canonical copy into the inert newspaper duplicate and mirrors chapter headlines into related-story links; photo captions, controls, source lines, and methodological notes are excluded.

The transition copy keeps the visible newspaper's exact width, position, padding, and continuous side frame at scale 1 while darkening. It no longer fits itself into a smaller rectangle. The first handoff starts before the overview conclusion: darkening begins while the first summary paragraph is 20% of a viewport below the screen and reaches black before that paragraph enters view. The four-second pause is available at that boundary; Continue uses the same anchor and Keep reading bypasses the first handoff. The 450ms full-screen fade, 250ms question reveal, and reversible scroll-to-zoom phases are preserved. Only decorative previews transform; each chart has one untransformed live instance.

The existing Arizona Mirror photograph now sits directly below TRAC, replacing the longer map explanation and its collapse controls. Its image height is capped at 180px on desktop and 140px on mobile. It flows outside the pinned map on mobile. The old explanation reservations and collapse calculations are removed.

All showcase chart colors come from shared CSS tokens. The map's eight rose bins and thresholds are unchanged. Deported uses `#651338`, Released/other `#ebb3c2`, Transferred `#c85f83`, and Not released `#430b24`; unmatched/unrecorded categories use neutral grays. Sankey stages use other rose tones. Detention fills are opaque and match their legend swatches; white and black halos distinguish selected paths and keyboard readouts. The calendar count bins use rose tones 1–6 and 8; its unchanged ±50% change scale uses rose tones 1, 3, 4, 6, and 8 from decreases through zero to increases. The middle swatch is labeled No change. Unavailable comparisons use paper-colored cells with dashed outlines; partial-month hatching remains intact. Citizenship stacks and their HTML legend swatches share burgundy, rose, and pale rose category tokens; background trends use neutral gray.

Current verification covered exact-size fade-entry geometry, question-before-zoom ordering, reverse scrolling, direct navigation, all 23 year links, shared colors in nodes/dots/areas/legends, Sankey selection and filters, detention filters/keyboard readouts and its 47-row table, and 1440px/390px layouts without page-wide overflow. Controller checks cover timing, rapid/reverse progress, reduced motion, and cancellation. Protected original files, datasets, libraries, and backup checksums remain unchanged.

The closing article has one canonical headline and paragraph source in `#conclusion`, mirrored into a compact overview paragraph. Its zoom uses that paragraph as the starting frame, without an empty chart preview. The conclusion zoom uses an inert copy of the exact live article frame and typography, then hands off without another heading or “Closing perspective” page. The last paragraph must become fully visible before a further 1.5 viewports of native reading travel elapse; only then does it fade completely black before the terminal movie credits appear. There is no closing timer. Long paragraphs extend the reading stage before the hold. Scrolling backward restores the conclusion. Credits read “Presented and visualized by” and list Toleen Abujolban, Brian Graf, Shebly Alonso E, Faith Lopez, and Megan Brown; names appear only in that final credits screen. The paper footer is removed, and team review notes are available in the overview. Reduced motion and no-script show one ordinary conclusion followed by static black credits.

## Reading and control refinements

The four non-scrolling chart articles retain one additional viewport of native reading travel with live, untransformed controls before their exit zoom and fade. The choropleth year walkthrough is unchanged. Tall articles finish their natural reading before the buffer; no timers or scroll interception are added. Reduced-motion/no-script layouts have ordinary articles without the hold.

Citizenship filters and year/measure buttons use 14px text with at least 44px targets. The chart is capped at 1000px, the same-month comparison heading wraps into two lines, and long country labels wrap without abbreviations. Numeric calculations, table values, category ordering, and playback remain unchanged.

## Megan and Shelby integration

Showcase-owned `megan.js`/`megan.css` and `shelby.js`/`shelby.css` copy the pulled implementations without importing or modifying their original files. State filters remain independent. The original calendar update/state-list functions, month-selection event payload, and citizenship update hook remain available. Shelby’s globals are isolated. The optional missing offline JavaScript dataset is not requested; both renderers use the existing project-root CSVs and bundled D3.

Megan retains 47 calendar months (October 2022–August 2026), count/change modes, state-dependent count bins, ±50% change clamping, tooltips, keyboard selection, and incomplete-month hatching. Shelby retains all five year choices, original comparable-month calculations, exclusion of August 2026, count/share modes, category filters with at least one retained, year playback/pause at 2.2 seconds, sparklines, warnings, and the exact-value table. Both keep original chart typography and reduced-motion behavior.

The zoom controller now recognizes all five charts, including the calendar’s rectangle marks and citizenship’s zero-row states. It captures new previews after transitions settle and treats successful and failed chart loads as settled when restoring direct chapter links. Full explanations for all five stories live in the overview; expanded articles contain brief reminders and original methodological caveats. Loading failures provide local dataset paths without blocking the other chapters.

Numeric parity checks compare all calendar locations and both metrics, and 210 citizenship state/year/category snapshots plus trends, ranking, shares, and comparisons against the original functions. Browser checks cover tooltips, Enter/Escape/month selection, partial months, category guards, playback, tables, color/legend matching, all five previews, internal story links, direct-link loading/failure recovery, and contained mobile horizontal scrolling. Original files, datasets, and backups retain their checksums.

## Editing the story

Search the showcase HTML for `#PLACEHOLDER_TEXT` to fill in editorial headlines, introductions, contextual explanations, photo captions, transitions, and the conclusion. Historical timeline summaries and sources come directly from `data/toleen-data/timeline.csv`; they are part of the visualization and are not placeholders. Years with no recorded milestones remain visible without invented narrative.

The showcase’s chapter labels use topics rather than contributor names. The chapter order is choropleth history, monthly arrest calendar, citizenship bars, arrest-pathway Sankey, detention outcomes area chart, then conclusion and credits. Overview previews, related-story links, and Next story controls use that same order. Original files in `individual/` and the backup archive are unchanged.

## Layout and behavior

The page fills the window with 16px desktop and 12px mobile gutters, without a maximum page width. A continuous soft off-white surface (`#f7f7f3`) uses the faint local `images/paper-grain.svg` tile. The front page retains its grayscale TIME banner (now `clamp(240px, 38svh, 420px)` high) and small Guardian protest photo.

The map chapter uses the continuous side-by-side layout: a 64px year rail at the far left, followed by the historical timeline and a larger pinned map. On mobile, the map pins above the timeline and 48px rail. Historical paragraphs are 20px with 1.7 line spacing; source links are 14px. All 23 years remain visible, with 17 historical summaries and 21 source links read directly from `timeline.csv`. Years without events remain compact. Chart labels retain their original appearance; map bins and thresholds are unchanged.

A compact contextual photograph below TRAC accompanies the map; its detailed explanation is edited once in the overview.

The Sankey has no forced scrolling hold or scroll-controlled playback. Hover slows playback to `0.1` versus the normal `0.6` rate. Pinning retains the selected dot and route; Escape clears it, and changing location resets it. Pause/play and the slider remain available. The original graph, path geometry, and readouts are retained; colors use the shared outcome palette.

Black questions use centered bold condensed typography. The first overview hands off before its conclusion summary. At that boundary, stopping allows the four-second pause before the 450ms full-viewport fade and 250ms question reveal; scrolling onward drives the first transition directly. The question stays on solid black until native scrolling advances the article zoom. Later return/entry stages reverse with scrolling and keep question, black hold, and article reveal distinct. Return/Continue controls and direct chapter/year links bypass presentation layers. Reduced motion and no-script browsing show static black questions and ordinary articles without pinning or zoom transforms.

## Image credits

- `images/time-ice-agents.jpg` (1200×800): Michael M. Santiago/Getty Images via [TIME](https://time.com/article/2026/10/27/ice-does-not-belong-at-the-polls/). Shallow lead banner with a fade to paper.
- `images/guardian-ice-protest.jpg` (465×310): Star Tribune/Getty Images via [The Guardian](https://www.theguardian.com/us-news/2026/jan/23/minnesota-economic-blackout-ice-protests). Bordered sidebar image, no more than 320px wide.

Both are downloaded local originals displayed in grayscale through CSS and are not labeled public domain. The archival `images/ice-agents.jpg` appears in the arrest chapter: U.S. DHS / ICE, date unspecified, via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:ICE_Agents.jpg), public domain.

- `images/minneapolis-protest.jpg` (1280×854): an ICE OUT NOW sign on snow, January 23, 2026, by [Fibonacci Blue](https://commons.wikimedia.org/wiki/File:Protest_against_ICE_in_downtown_Minneapolis_23_January_2026_-_ICE_OUT_NOW.jpg), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Displayed in grayscale with responsive cropping.
- `images/karnes-facility.jpg` (800×499): ICE's March 13, 2012 archival photograph of the Karnes County Civil Detention Center, via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:120313.KarnesCountyDetentionCenterICE.jpg), public domain. Displayed below the detention chart with its date clearly identified; it does not depict that chart's reporting period.

## Selected opening photographs and main-paper reveal

The opening now uses five supplied photographs in their supplied order. Each scroll interval holds its photograph for 70%, then dissolves during the final 30%. All eight selected files are stored locally at their supplied native dimensions and displayed in grayscale. Photographer credits not identified from the supplied image references remain explicitly marked for completion.

- `images/opening-protest-01.jpg` (678×452): User-supplied reference · Photographer credit pending. [Source](https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQh5AJ8quWYCCdDlkZ6Xpv-JeRH5qN-nGTicPqPFg-ajA&s=10).
- `images/opening-protest-02.jpg` (679×452): User-supplied reference · Photographer credit pending. [Source](https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQG-1RakaLjbFJIzzPPLtEXamJm-6uLJaexVuWQL9nwdzy_JeDwm4yMSto&s=10).
- `images/opening-scripps-protest.jpg` (1280×694): Via Scripps · Photographer credit pending. [Source](https://ewscripps.brightspotcdn.com/dims4/default/33ae0d9/2147483647/strip/true/crop/1320x716+0+0/resize/1280x694!/quality/90/?url=http%3A%2F%2Fewscripps-brightspot.s3.amazonaws.com%2Fc8%2F88%2F63aefe3c480385512677a1742288%2F861b59d0-4882-40ec-9bef-5641fb2fb480.jpg).
- `images/opening-boston-march.jpg` (1440×960): Via The Boston Globe · Photographer credit pending. [Source](https://bostonglobe-prod.cdn.arcpublishing.com/resizer/v2/ARLVWIHTMFF54RGBUXU2ILA6B4.jpg?auth=52b5ba9dd561c345b8b1836583f7e743eface3f4e15e90b673734555986dfcb8&width=1440).
- `images/opening-wpr-crowd.jpg` (850×478): Via World Politics Review · Photographer credit pending. [Source](https://www.worldpoliticsreview.com/wp-content/uploads/2026/02/trump-ice-immigration-deportations-minneapolis-02102026-1-850x478.jpg).
- `images/newspaper-ice-badge.jpg` (748×390): Via Latino USA · Photographer credit pending. [Source](https://www.latinousa.org/wp-content/uploads/2017/03/ICE.jpg).
- `images/newspaper-arrest.jpg` (678×452): User-supplied reference · Photographer credit pending. [Source](https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRYBzhmR0hdljS_dRzZjuMkaS3TrkZodN5l3ZhY5oqVnnpDpD48Qn9s48Kq&s=10).
- `images/newspaper-la-times.jpg` (1200×800): Genaro Molina / Los Angeles Times. [Source](https://www.latimes.com/california/story/2025-08-10/california-was-center-stage-in-ice-raids-but-texas-and-florida-each-saw-more-immigration-arrests).

The three paper mastheads and question headlines are original editorial previews. The main masthead is **The Enforcement Record**. Body copy and chart explanations remain marked placeholders. The introductory credits are now in the front-page footer.

The newspaper scene is 500svh: three viewport lengths of travel assemble the collage; the fourth brings the actual front page up over it. Its normal-flow wrapper overlaps the final pinned viewport by 100svh. The main paper straightens from 1.5 degrees and scales from 0.94 to 1 while the collage recedes to 0.94 and fades out. There is one `#top`, no duplicate front-page content, no scroll interception, and no timed playback. Static/no-script and reduced-motion layouts have no overlap or animated transforms. Hidden photos and sheets are removed from keyboard navigation.

Browser verification covered desktop 1440×1000 and mobile 390×844, eight loaded photos, three arrivals plus the fourth-stage takeover, reversal, keyboard skipping, no horizontal overflow, map synchronization, Sankey pinning, independent detention filters, 47 table rows, and existing direct fades. A temporary controller harness checks photo hold/dissolve boundaries, static/reduced-motion behavior, live preference changes, image failure messages, and navigation suppression.

## Verification

The rendered timeline matched the CSV exactly: 23 years, 17 historical summaries, and 21 source links. Desktop and mobile checks verified gutters, no page-wide horizontal overflow, original stable chart typography, question placement, Sankey hover slowdown, traced-path selection/clearing, independent state filters, monthly keyboard readouts, and the 47-row detention outcome table. All showcase JavaScript parses and every function/callback has a purpose comment. Original-file and backup checksums remain unchanged.

## Outstanding course work

The implemented chart families are choropleth, Sankey, stacked area, calendar heatmap, and ranked stacked bars with sparklines. The team should assess these against the professor’s five-technique requirement; this is not a claim of professor approval. The episode-path overlay remains a candidate innovative view requiring the team’s written justification. Complete the editorial narrative and the arrest dataset’s original public-source attribution before final submission.

## Direct-fade verification

Browser checks verified that entry opacity is already nonzero when the boundary is at 90% of viewport height, becomes black near 45%, and the question appears before the boundary reaches the top. During exit, the actual next chart is visible underneath the overlay. Desktop and mobile checks covered reverse scrolling, rapid chapter navigation, keyboard-visible skip links, direct hash navigation, pointer transparency, and no page-wide horizontal overflow. Sankey pinned paths and area-chart keyboard readouts remained functional.

A temporary controller harness checked phase boundaries, reverse scrolling, skip/hash suppression, keyboard-focus clearing, live reduced-motion switching, and successive chapter boundaries. Syntax and function-purpose comments were checked. Original team files, datasets, and backups remain unchanged; subsequent map-reading changes are described below.


## Continuous map walkthrough

The choropleth's event-screen mode, black overlay, first-page handoff fade, extra map stages, and mode switch have been removed. The original continuous year-by-year timeline and map are restored, with the larger historical text retained. The full explanation now lives in the overview, while a compact photograph appears below TRAC.

The main newspaper opening and black transitions between chapters remain unchanged. White-figure artwork remains removed. Original team files, datasets, and backups remain unchanged.


## Chart exploration controls and newspaper returns

State and Color by share a rose exploration panel beside the calendar, matching the citizenship chart: a 260px right-hand panel when the main article is at least 960px wide, and controls above the chart at narrower sizes. The heat-map chart itself is capped at 960px. Citizenship filters occupy a 260px right panel when the main article itself is at least 960px wide; narrower articles stack the controls above the chart. The related-story rail remains separate. Labels are bold 18px, select text is 16px, and controls have at least 48px targets. Data, chart colors, and rendering calculations are unchanged.

All five Return to newspaper links point to `#newspaper-overview`. Returning clears presentation layers, focuses the overview heading, preserves filters and the map year, and suppresses its first automatic transition until the reader chooses Continue. Native chapter exit and Next story transitions remain unchanged.

Citizenship playback starts its 2.2-second cadence before rendering the initial year, keeping synchronous rendering work from adding an extra wait to that first year. Each year retains the same chart transition duration and full playback interval.


## Resume after exploring the overview

Opening a story from the newspaper saves that reading position for the current visit. Return restores that position and keyboard focus to the source link, keeps all chart selections, and queues the following story in the current chapter order. Continue opens that next question. Scrolling to the overview handoff fades into the same next question and skips the earlier live articles under fully black coverage, instead of restarting at the map. Returning does not restart the automatic first fade. Direct chapter/year navigation and explicit Explore links still open their requested stories. Reduced motion skips earlier articles at the end of the returned overview without animated overlays.


## File organization

The project root has one HTML entry point (`global-toleen-design.html`) and one main stylesheet (`website-design.css`). The stylesheet imports the three component styles from this folder before applying the newspaper rules. All images, including paper textures, are in `images/`. Dataset and vendor paths remain relative to the root HTML page.

The obsolete root `index.html` and its `story.js` controller were removed. Original individual pages retain the former global styles in `individual/shared.css`; only their stylesheet references changed. Datasets, vendor libraries, and existing backups are retained.
