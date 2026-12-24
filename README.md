# Night Relay

**[Find the missing telescope](https://opsbreak-rakez-syed.github.io/night-relay/)** · [Plan 14 February 2027](https://opsbreak-rakez-syed.github.io/night-relay/#2027) · [Try the club website](https://opsbreak-rakez-syed.github.io/night-relay/observer/) · [Action contract](HANDOFF.md)

Thirteen reported observing runs intersect a long transit watch for HD 80606 b. Between two groups of timestamps there are **1 hour, 56 minutes and 10 seconds** with no listed run. Could a telescope near you have covered the gap?

The page opens inside this space. Black bars mark reported runs. The yellow band expands for inspection. Blue hatching shows what a hypothetical telescope could cover. It leaves the published record intact.

1. Choose **Try Halifax**. The star clears 30° at 02:09 UTC. Halifax could cover 109 of the 157 requested minutes. Try varying the altitude limit.
2. Keep Halifax at the default settings. The remaining gap lasts 27 minutes and 33 seconds. Round out to 28 minutes and add 20 minutes on each end to compare instruments. Test Newfoundland against that **01:21–02:29 UTC** request.
3. From the [club website](observer/), approve one consultation. The example club discovers the gap, tests Halifax and passes the returned shift to Newfoundland. Closing at 02:28 covers every minute, yet the two sites share only 19. Stay one more minute to meet the rule. Changing the club hours makes no further web requests.
4. On **14 Feb 2027**, enter a public alias, approximate coordinates and available hours. Save a suitable offer as JSON. The club publisher can load and revise the file. It contains the coordinates and hours you entered. Nobody is booked. Confirm availability separately.

The 20-minute overlap is a teaching choice. [AAVSO Alert 755](https://archive.aavso.org/aavso-alert-notice-755/) separately requested baseline measurements outside the transit. The published timestamps cannot establish whether anyone else observed.

## Connect another site

See the [action contract](HANDOFF.md). Start with `read_vacancy`. Call `test_vacancy` with `{"latitude":45,"longitude":-64}` to learn which minutes fit and why others fail. Pass the returned `nextShifts` bounds to the next telescope with the same handoff setting. Public actions never read a visitor's open plan.

Serve the [observer](observer/) and [runtime](runtime/) folders side by side with the licenses on HTTPS or loopback HTTP. The [client](observer/visit.mjs) supplies two example locations. Its own hours stay local. This project publishes both examples. The [integration test](tests/observer.mjs) uses a separate origin. Set ALL_ENGINES=1 for the [main page tests](tests/watch.mjs) with Playwright Firefox and WebKit installed.

## Classic planning exercises

**[Rehearse with fictional clubs](https://opsbreak-rakez-syed.github.io/night-relay/?event=2027)** · [Replay 2021](https://opsbreak-rakez-syed.github.io/night-relay/classic.html) · [Publish a club](https://opsbreak-rakez-syed.github.io/night-relay/club.html) · [Agent manifest](agent-manifest.json)

Three telescope schedules cover every minute of a 14-hour observing window. The first two observers share five minutes. Their plan calls for twenty. Can a club begin a little earlier, and what happens if it drops out?

Night Relay is an open-source browser rehearsal for coordinators and astronomy clubs. It combines actual sky calculations with fictional offers. An observer publishes their own rules. A coordinator can evaluate them without booking time or collecting calendars.

## Shift the watch or extend it?

Open the [February rehearsal](https://opsbreak-rakez-syed.github.io/night-relay/?event=2027). Alaska, Tokyo and Ladakh cover the whole window. Tokyo has only five minutes alongside Alaska.

1. Ask Tokyo for 15 minutes. Approve one read of the example club network. Its rule allows a 14:00 UTC start. Both handoffs now pass, but the shift takes 275 minutes.
2. Select **Test Tokyo’s battery**. Review the two durations before allowing a read from [Svitlo Planner](https://kolesnichenko575-boop.github.io/svitlo-planner/), a separate public project. At 80 W the sample battery supplies 360 usable Wh. The long shift fails. Ending at 18:20 UTC keeps the shift at 260 minutes and gives each handoff 20 minutes. Inspect the activity log or export a tentative calendar.
3. Retest at 90 W. Neither shift fits. Tokyo drops out, leaving 220 minutes uncovered. Import the sample Seoul network to restore the relay. The calendar shows timing only for the backup.
4. A [visiting club](https://opsbreak-rakez-syed.github.io/night-relay/club.html?event=2027) can also test a slot and save a policy. Import a later version with the same name and coordinates to replace or withdraw a file offer. This exchange relies on trust in the sender. A version number cannot authenticate a club.

The browser checks the full approved middle shift and a shorter option derived from the adjacent legs and current overlap minimum. It recomputes the chain using the permitted interval. With consent it loads the other site's manifest and sandboxed action bridge, then invokes `estimate_outage` twice. The payload contains duration, constant load, 500 Wh capacity, 100% initial charge and a 20% reserve. The other site receives normal web requests. No calendar, site names, coordinates, chat or key are included in the calls. A failed lookup produces no new estimate. The timing calculation works independently. The model excludes setup, transient loads, cold weather and changing draw.

The [NASA Exoplanet Archive transit service](https://exoplanetarchive.ipac.caltech.edu/cgi-bin/TransitSearch/nph-transits-api?sname=HD80606b&begin=2461400&end=2461800&format=json) snapshot from 24 December 2026 uses the Pearson et al. 2022 solution 5830.1. For 14 February 2027 it reports 08:54 ingress, 14:53 midpoint and 20:53 egress. These are archive calendar values. [Check time systems](https://exoplanetarchive.ipac.caltech.edu/docs/transit/transit_tips_troubleshoot.html) and recheck the ephemeris before observing. Our illustrative 08:00–22:00 UTC window includes time outside the transit. The star's J2000 direction is 140.6569501°, +50.6037764°. The overlap rule is a teaching choice, separate from any scientific baseline requirement.

## Use a real night

- [Explore the reported campaign](https://opsbreak-rakez-syed.github.io/night-relay/campaign.html). The final [Pearson et al. Table 2](https://discovery.ucl.ac.uk/id/eprint/10167610/1/Pearson_2022_AJ_164_178.pdf#page=4) gives 13 start and stop pairs that intersect this window. From 01:41:27 to 03:37:37 UTC no listed run spans the interval. Compare two hypothetical reserve locations or exclude one run. The first and last timestamps cannot establish continuous exposures, total light-curve completeness, actual club availability or lost science.
- [Check a schedule privately](https://opsbreak-rakez-syed.github.io/night-relay/audit.html). Paste up to 20 site replies, one per site, and enter a fixed star’s J2000 direction in degrees and a dated UTC window up to 24 hours. Copy the [sample format](sample.csv). The checker accepts simple unquoted CSV or tab-separated rows with case-sensitive filter codes. It clips replies to the window, measures gaps and tests single-site losses. A correction searches up to 90 minutes of extra time on either end of one offer. Its proposed reserve assumes suitable sky throughout and must be checked against a real offer. The page runs locally with network connections disabled after loading its scripts. No spreadsheet data goes to a model, public action or other site. Keep downloaded summaries private.
- [Run a ten-minute club trial](https://opsbreak-rakez-syed.github.io/night-relay/pilot.html). A facilitator can record a volunteer’s first prediction before showing the solution. The report includes elapsed time, assistance and sharing permission. A solo rehearsal is marked separately. Reports stay on the device until someone shares them.

## Try the December 2021 replay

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
- The planner uses a separate deterministic session for club requests. Its [club loader](network.js) binds the named link for one approved operation. It loads the manifest and observer graph with credentials omitted and redirects disabled. It permits one tool-free observer, validates the policy and runs the graph in the caller's browser. It never sends a model key, proposed time or chat history to a club. The observer's public flexibility rule determines whether an earlier start qualifies. Activity records show the resulting decisions. This project publishes four example club networks for each date.
- A caller from another site can use the [public action bridge](bridge/actions.js) to read a fresh sample or offer a replacement for Halifax. It has no access to the coordinator's open session. For example, call `read_relay` with `{"omit":"Halifax"}`, then `test_replacement` with `{"latitude":46,"longitude":-72,"startMinute":350,"endMinute":632,"minAltitude":30,"clubOverlap":27}`. Use public example coordinates only. Minutes count from 22:00 UTC on 7 December 2021 by default. For 14 February 2027 add `"event":"2027"` to `read_relay`, `check_sky` or `test_replacement`. Minutes then count from 08:00 UTC and a replacement takes Tokyo's place. Try `{"event":"2027","omit":"Tokyo"}` to see the uncovered interval or `{"event":"2027","utc":"14:15"}` for the sky action.

- `read_campaign` on the public action bridge returns the published span union in seconds, exact UTC gaps and source URL. An optional `omit` run ID tests a counterfactual. For example, excluding GDAI increases the gap by 2,955 seconds. This interface cannot read the private checker or pilot.

## Run locally

Serve the repository as static files. With Node 22 or later, run `npm start` and visit http://127.0.0.1:8080/. No build or API key is needed. The remote example clubs and third-party battery estimates require internet access. The local file path works without fetching club files.

Run `npm ci`, `npm test` and `npm run browser` with Chrome installed. The [portability test](tests/portable.mjs) exports a new network, serves it from a fresh local origin, checks consent, and republishes a withdrawal. The [inbound test](tests/inbound.mjs) acts as a separate site. Set SITE to the published URL ending in a slash for the replay, guide and inbound tests. The [February tests](tests/future-club.mjs) use separate publisher and coordinator sessions. The [battery checks](tests/power.mjs) use fixtures by default. Set LIVE_POWER=1 to exercise the live peer with sample inputs. Set SITE to test the deployed page and live peer. The [organizer's checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) can check the deployment.

## Credits

The California Institute of Technology operates the [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html) under contract with NASA through the Exoplanet Exploration Program. [Svitlo Planner](https://github.com/kolesnichenko575-boop/svitlo-planner) provides the independent read-only battery estimates. No partnership or endorsement is implied.

[Run times](runs.csv) and the [campaign analysis](campaign.mjs) adapt the relevant start and stop fields of Table 2 from Kyle A. Pearson et al. (2022), [Utilizing a Global Network of Telescopes to Update the Ephemeris for the Highly Eccentric Planet HD 80606 b and to Ensure the Efficient Scheduling of JWST](https://doi.org/10.3847/1538-3881/ac8dee), The Astronomical Journal 164, 178. © 2022 The Authors. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected rows intersect the exercise, sorted by time and given short labels.

The project code is [Apache 2.0](LICENSE). The [reference browser runtime](runtime/README.md) is distributed with its [license](runtime/LICENSE.txt) from [agentic-web](https://github.com/cognizant-ai-labs/agentic-web/tree/287d599e180256b79786e30e5a435ef6de88050e/skills/agentify-website/runtime). [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy) includes the MIT license in astro.js. See [license notices](licenses/) for D3 Array 3.2.4, D3 Geo 3.1.1, TopoJSON Client 3.1.0, World Atlas 2.0.2 land geometry from Natural Earth and DM Sans.
