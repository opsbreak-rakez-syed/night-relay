/*
 * Adapted from Table 2 of Kyle A. Pearson et al. (2022), Utilizing a Global
 * Network of Telescopes to Update the Ephemeris for the Highly Eccentric Planet
 * HD 80606 b and to Ensure the Efficient Scheduling of JWST, The Astronomical
 * Journal 164, 178. https://doi.org/10.3847/1538-3881/ac8dee
 * © 2022 The Authors. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
 *
 * Retain all published UTC start/stop pairs intersecting the replay window.
 * Shorten facility labels, add local IDs and sort by start. The two Las Cumbres
 * runs are distinguished by aperture. Several runs can come from one site.
 */
export const source = 'https://discovery.ucl.ac.uk/id/eprint/10167610/1/Pearson_2022_AJ_164_178.pdf#page=4'

function run(id, label, start, end) {
  return Object.freeze({id, label, start, end})
}

export const runs = Object.freeze([
  run('GROWTH', 'GROWTH-India', '2021-12-07T19:52:49Z', '2021-12-08T00:40:41Z'),
  run('etx', 'Unistellar etx', '2021-12-07T20:48:29Z', '2021-12-08T01:37:27Z'),
  run('2rz', 'Unistellar 2rz', '2021-12-07T20:49:47Z', '2021-12-08T01:38:22Z'),
  run('257', 'Unistellar 257', '2021-12-07T21:41:31Z', '2021-12-08T00:17:56Z'),
  run('3mh', 'Unistellar 3mh', '2021-12-07T22:24:41Z', '2021-12-08T01:41:27Z'),
  run('GDAI', 'Exoplanet Watch GDAI', '2021-12-08T03:37:37Z', '2021-12-08T11:46:49Z'),
  run('rev', 'Unistellar rev', '2021-12-08T04:26:52Z', '2021-12-08T08:09:55Z'),
  run('sdp', 'Unistellar sdp', '2021-12-08T05:17:14Z', '2021-12-08T12:18:15Z'),
  run('RJBA', 'Exoplanet Watch RJBA', '2021-12-08T06:09:47Z', '2021-12-08T12:08:50Z'),
  run('CCHD', 'Exoplanet Watch CCHD', '2021-12-08T06:13:45Z', '2021-12-08T09:50:23Z'),
  run('LCO-1', 'Las Cumbres 1 m', '2021-12-08T06:41:20Z', '2021-12-08T12:17:36Z'),
  run('HJEB', 'Exoplanet Watch HJEB', '2021-12-08T06:46:01Z', '2021-12-08T07:36:43Z'),
  run('LCO-04', 'Las Cumbres 0.4 m', '2021-12-08T11:35:50Z', '2021-12-08T12:26:33Z')
])

const windowStart = Date.parse('2021-12-07T22:00:00Z')
const windowEnd = Date.parse('2021-12-08T12:00:00Z')
const iso = time => new Date(time).toISOString().replace('.000Z', 'Z')

// Measure the union of reported spans within the replay, counting overlaps once.
// A span does not establish continuous exposures, quality or telescope availability.
export function analyze(omit = '') {
  if (omit !== '' && !runs.some(r => r.id === omit)) throw new RangeError('Unknown observing run')
  const selected = runs.filter(r => r.id !== omit)
  const gaps = []
  let cursor = windowStart
  function recordGap(until) {
    if (cursor < until) gaps.push({start: iso(cursor), end: iso(until), seconds: (until - cursor) / 1000})
  }
  for (const r of selected) {
    recordGap(Date.parse(r.start))
    cursor = Math.max(cursor, Math.min(windowEnd, Date.parse(r.end)))
  }
  recordGap(windowEnd)
  const coveredSeconds = (windowEnd - windowStart) / 1000 - gaps.reduce((sum, gap) => sum + gap.seconds, 0)
  return {coveredSeconds, gaps, runCount: selected.length}
}
