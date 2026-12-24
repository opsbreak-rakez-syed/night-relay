# Night Relay

**[Run the replay](https://opsbreak-rakez-syed.github.io/night-relay/)** · [Publish a club](https://opsbreak-rakez-syed.github.io/night-relay/club.html) · [Agent manifest](agent-manifest.json)

Three telescope schedules cover every minute of a 14-hour observing window. The first two observers share five minutes. Their plan calls for twenty. Can a club begin a little earlier, and what happens if it drops out?

Night Relay is an open-source browser rehearsal for coordinators and astronomy clubs. It combines actual sky calculations with fictional offers. An observer publishes their own rules. A coordinator can evaluate them without booking time or collecting calendars.

## Use a real night

- [Explore the reported campaign](https://opsbreak-rakez-syed.github.io/night-relay/campaign.html). The final [Pearson et al. Table 2](https://discovery.ucl.ac.uk/id/eprint/10167610/1/Pearson_2022_AJ_164_178.pdf#page=4) gives 13 start and stop pairs that intersect this window. From 01:41:27 to 03:37:37 UTC no listed run spans the interval. Compare two hypothetical reserve locations or exclude one run. The first and last timestamps cannot establish continuous exposures, total light-curve completeness, actual club availability or lost science.
- [Check a schedule privately](https://opsbreak-rakez-syed.github.io/night-relay/audit.html). Paste up to 20 site replies, one per site, and enter a fixed star’s J2000 direction in degrees and a dated UTC window up to 24 hours. Copy the [sample format](sample.csv). The checker accepts simple unquoted CSV or tab-separated rows with case-sensitive filter codes. It clips replies to the window, measures gaps and tests single-site losses. A correction searches up to 90 minutes of extra time on either end of one offer. Its proposed reserve assumes suitable sky throughout and must be checked against a real offer. The page runs locally with network connections disabled after loading its scripts. No spreadsheet data goes to a model, public action or other site. Keep downloaded summaries private.
- [Run a ten-minute club trial](https://opsbreak-rakez-syed.github.io/night-relay/pilot.html). A facilitator can record a volunteer’s first prediction before showing the solution. The report includes elapsed time, assistance and sharing permission. A solo rehearsal is marked separately. Reports stay on the device until someone shares them.

## Try it in a minute

1. Open the replay. The longest single slot covers 380 of 840 minutes. Together the three cover 100%, but the handoff fails.
2. Choose **Ask Halifax for 15 min**. Read the address. Cancel to leave the schedule untouched, or allow one load. The browser runs the published observer agent locally. An allowed start at 04:00 UTC produces 20 and 35 minutes of overlap.
3. Withdraw Halifax. A 220-minute gap appears from 04:20 to 08:00 UTC. Import the suggested Québec network to restore coverage. Change the minimum overlap under **Planning rules** to see which handoffs remain possible.
4. Drag the time slider and ask the guide “Explain the sky at 04:15 UTC”. Ask “What if we lose Boise?” to explore a loss without changing the plan.
5. Export a tentative calendar from a connected plan. Calendar dates are in December 2021. Each event is marked as a simulation. A calendar represents the displayed versions, including any original sheet values. Check offers again to replace proposals with published hours.

## Lead a club meeting

Select **Print club exercise & answer key** below the observation windows. Give the observer sheet to the group and keep the answers with the coordinator. Print after each change for a different exercise.

In the publisher, set a 30-minute minimum and compare 03:51 with 03:50 using **Can I replace Halifax?**. The kit calls the public `test_replacement` action through the bridge with six numbers. Both cover the window. The earlier start secures one extra minute of shared time. The test uses the original replay without Halifax and leaves other tabs untouched.

## Why this campaign?

[AAVSO Alert 755](https://archive.aavso.org/aavso-alert-notice-755/) describes an almost 12-hour transit of HD 80606 b and requests monitoring beyond ingress or egress. [Pearson and colleagues](https://arxiv.org/abs/2208.14520) combine observations from multiple sites. [NASA JPL](https://www.jpl.nasa.gov/news/nasa-wants-you-to-help-study-planets-around-other-stars/) explains why telescopes in different places can cover the same long event.

The demo uses the target's J2000 coordinates and a rounded window from 22:00 UTC on 7 December to 12:00 UTC on 8 December 2021. The start, duration of the planning window, minimum overlap, locations and clubs' offers are illustrative. None of the examples represents an observatory's actual availability.

The [solver](plan.js) samples each minute at both ends. Each usable minute requires the star at or above the club's altitude threshold, Sun at or below −18°, a V-band offer and an active site. A breadth-first search finds a connected chain of extending intervals. Handoffs require the strictest of three minima, those of both clubs and the coordinator. An earlier start is suggested only when the adjusted relay passes. The club's own policy may still decline. This addresses schedule feasibility. Weather, exposure cadence, calibration, field of view and data quality require separate assessment.

## Publish your own observer

Open the [club kit](https://opsbreak-rakez-syed.github.io/night-relay/club.html). Choose approximate public coordinates, a time window, filter, altitude, minimum overlap and an allowed earlier start. Keep personal and operational details out of the public policy. The JSON file can be imported locally. The ZIP contains a public manifest, a single observer graph and a link map.

Extract the files together on a static HTTPS host allowing public cross-origin GETs. Paste the folder URL followed by `/club` into **Import club**. The name identifies a network, so there is no file called club. To change a published offer, keep the name and coordinates, increment its version and republish. Set withdrawn to revoke the slot. A reader sees a revision when they check offers. Browser and CDN caching can delay propagation.

## Agent interfaces

- The coordinator [network](night_relay.network.json) uses a guide, a sky reader and read-only [site actions](site-actions.js). The default is a deterministic tool selector. Model settings allow a compatible streaming router and visitor key for chat. Only connect a trusted endpoint. The connected model receives the question and relevant tool results. The browser keeps the key in memory. For a successful read the guide displays the calculator result directly. If the provider skips a calculation on a recognized question, local rules try to answer it. Other text from a model is labeled unverified.
- The planner uses a separate deterministic session for club requests. Its [club loader](network.js) binds the named link for one approved operation. It loads the manifest and observer graph with credentials omitted and redirects disabled. It permits one tool-free observer, validates the policy and runs the graph in the caller's browser. It never sends a model key, proposed time or chat history to a club. The observer's public flexibility rule determines whether an earlier start qualifies. Activity records show the resulting decisions. All four sample networks are published by this project.
- A caller from another site can use the [public action bridge](bridge/actions.js) to read a fresh sample or offer a replacement for Halifax. It has no access to the coordinator's open session. For example, call `read_relay` with `{"omit":"Halifax"}`, then `test_replacement` with `{"latitude":46,"longitude":-72,"startMinute":350,"endMinute":632,"minAltitude":30,"clubOverlap":27}`. Use public example coordinates only. Each unit of time is one minute after 22:00 UTC.

- `read_campaign` on the public action bridge returns the published span union in seconds, exact UTC gaps and source URL. An optional `omit` run ID tests a counterfactual. For example, excluding GDAI increases the gap by 2,955 seconds. This interface cannot read the private checker or pilot.

## Run locally

Serve the repository as static files. With Node 22 or later, run `npm start` and visit http://127.0.0.1:8080/. No build or API key is needed. The two cross-origin example clubs require internet access. The local file path works without fetching club files.

Run `npm ci`, `npm test` and `npm run browser` with Chrome installed. The [portability test](tests/portable.mjs) exports a new network, serves it from a fresh local origin, checks consent, and republishes a withdrawal. The [inbound test](tests/inbound.mjs) acts as a separate site. Set SITE to the published URL ending in a slash for the replay, guide and inbound tests. The [organizer's checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) can check the deployment.

## Credits

[Run times](runs.csv) and the [campaign analysis](campaign.mjs) adapt the relevant start and stop fields of Table 2 from Kyle A. Pearson et al. (2022), [Utilizing a Global Network of Telescopes to Update the Ephemeris for the Highly Eccentric Planet HD 80606 b and to Ensure the Efficient Scheduling of JWST](https://doi.org/10.3847/1538-3881/ac8dee), The Astronomical Journal 164, 178. © 2022 The Authors. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected rows intersect the exercise, sorted by time and given short labels.

The project code is [Apache 2.0](LICENSE). The [reference browser runtime](runtime/README.md) is distributed with its [license](runtime/LICENSE.txt) from [agentic-web](https://github.com/cognizant-ai-labs/agentic-web/tree/287d599e180256b79786e30e5a435ef6de88050e/skills/agentify-website/runtime). [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy) includes the MIT license in astro.js. See [license notices](licenses/) for D3 Array 3.2.4, D3 Geo 3.1.1, TopoJSON Client 3.1.0, World Atlas 2.0.2 land geometry from Natural Earth and DM Sans.
