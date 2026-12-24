// The missing telescope, as data. watch.html and the public action bridge share
// this file, so a visitor and another website always get the same answer.
// Pure calculation: no network, storage, page state or messages.
import {analyze, runs, source} from './campaign.mjs'
import {checkPolicy} from './publisher.mjs'

export const contract = 'night-relay-vacancy/1'
export const defaults = Object.freeze({minAltitude: 30, handoffMinutes: 20})
const MIN = 60000
const SUN_LIMIT = -18
const notChecked = ['weather', 'equipment', 'calibration and data quality', 'whether anyone is available']
const plans = new Map()

const exact = time => new Date(time).toISOString().replace('.000Z', 'Z')
const tenth = n => Math.round(n * 10) / 10
export const clock = iso => iso.slice(11, -1)
export const span = part => clock(part.start) + '–' + clock(part.end)
export function duration(seconds) {
  const parts = [[Math.floor(seconds / 3600), 'h'], [Math.floor(seconds % 3600 / 60), 'min'], [seconds % 60, 's']]
  return parts.filter(([n]) => n).map(([n, unit]) => n + ' ' + unit).join(' ') || '0 min'
}

function whole(value, low, high, name) {
  if (!Number.isSafeInteger(value) || value < low || value > high)
    throw RangeError(name + ' must be a whole number from ' + low + ' to ' + high + '.')
  return value
}

// Remove sorted, possibly touching parts from one interval.
export function subtract([a, b], parts) {
  const left = []
  let at = a
  for (const [start, end] of parts) {
    if (start > at) left.push([at, Math.min(start, b)])
    at = Math.max(at, end)
  }
  if (at < b) left.push([at, b])
  return left.filter(([x, y]) => y > x)
}

// makePlan is createPlan from plan.js, injected so Node tests can pass it too.
function setup(q, makePlan) {
  const id = q.vacancy ?? '2021'
  if (id !== '2021' && id !== '2027') throw RangeError('vacancy must be 2021 or 2027.')
  if (!plans.has(id)) plans.set(id, makePlan(id === '2027'))
  const plan = plans.get(id)
  const zero = plan.date(0).getTime()
  const handoff = whole(q.handoffMinutes ?? defaults.handoffMinutes, 0, 60, 'Handoff minutes')
  const listed = id === '2021' ? analyze().gaps[0] : null
  // 2021: the exact gap between run boundaries, rounded outward, plus a handoff
  // at each end. 2027: nobody to hand over to yet, so the request is the window.
  const gap = listed ? [Date.parse(listed.start), Date.parse(listed.end)] : [zero, zero + plan.duration * MIN]
  const from = listed ? Math.floor((gap[0] - zero) / MIN) - handoff : 0
  const to = listed ? Math.ceil((gap[1] - zero) / MIN) + handoff : plan.duration
  const iso = m => new Date(zero + m * MIN).toISOString().slice(0, 16) + 'Z'
  const part = ([a, b]) => ({start: iso(a), end: iso(b), minutes: b - a})
  return {id, plan, zero, handoff, listed, gap, from, to, iso, part}
}

function minuteOf(value, name, s) {
  const time = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:00)?Z$/.test(value) ? Date.parse(value) : NaN
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 16) !== value.slice(0, 16))
    throw RangeError(name + ' must be a whole UTC minute, for example ' + s.iso(s.from) + '.')
  return (time - s.zero) / MIN
}

export function readVacancy(q, makePlan) {
  const s = setup(q, makePlan)
  const past = s.id === '2021'
  const before = past && runs.find(r => r.end === s.listed.start)
  const after = past && runs.find(r => r.start === s.listed.end)
  return {
    contract, vacancy: s.id,
    status: past ? 'historical_gap' : 'no_confirmed_offers',
    confirmedOffers: past ? null : 0,
    target: past ?
      {name: 'HD 80606 b', rightAscensionDeg: 140.656542, declinationDeg: 50.603722, epoch: 'J2000'} :
      {name: 'HD 80606 b', rightAscensionDeg: 140.6569501, declinationDeg: 50.6037764, epoch: 'J2000'},
    window: s.part([0, s.plan.duration]),
    gap: {start: exact(s.gap[0]), end: exact(s.gap[1]), seconds: (s.gap[1] - s.gap[0]) / 1000},
    request: {...s.part([s.from, s.to]), handoffMinutes: s.handoff},
    neighbors: {
      before: before ? {run: before.id, end: before.end} : null,
      after: after ? {run: after.id, start: after.start} : null
    },
    rules: {defaultMinAltitudeDeg: defaults.minAltitude, sunAtOrBelowDeg: SUN_LIMIT, filter: 'V',
      note: 'The altitude and handoff defaults are planning choices. You can change both.'},
    evidence: past ?
      {listedRuns: runs.length, source, scope: 'No run in Table 2 spans this gap. That does not show that nobody observed.'} :
      {listedRuns: 0, source: 'https://exoplanetarchive.ipac.caltech.edu/cgi-bin/TransitSearch/nph-transits-api?sname=HD80606b&begin=2461400&end=2461800&format=json',
        scope: 'Archive prediction read on 24 December 2026. Recheck the ephemeris and time system before observing.'},
    canReceiveOffers: false,
    explanation: past ?
      'No listed run spans ' + clock(exact(s.gap[0])) + '–' + clock(exact(s.gap[1])) + ' UTC on 8 December 2021. A telescope filling it would be needed ' +
        s.iso(s.from).slice(11, 16) + '–' + s.iso(s.to).slice(11, 16) + ' UTC, including ' + s.handoff + ' min with a listed run at each end. This is a planning exercise about the past.' :
      'This public exercise starts with zero confirmed offers for 08:00–22:00 UTC on 14 February 2027. Test the hours a site could really observe. This site cannot receive or book an offer.'
  }
}

export function describeLimit(limit, minAltitude) {
  const [star, starEnd] = limit.starAltitudeDeg, [sun, sunEnd] = limit.sunAltitudeDeg
  const height = n => Math.abs(n).toFixed(1) + '° ' + (n < 0 ? 'below' : 'above')
  const low = 'the star is too low. It goes from ' + star.toFixed(1) + '° to ' + starEnd.toFixed(1) + '° and needs ' + minAltitude + '°.'
  const bright = 'the sky is too bright. The Sun goes from ' + height(sun) + ' the horizon to ' + height(sunEnd) + ' and must be 18° below.'
  return span(limit) + ': ' + ({
    star_too_low: low,
    sky_too_bright: bright,
    star_low_and_sky_bright: low + ' Also, ' + bright,
    not_available: 'outside the hours given.'
  })[limit.reason]
}

export function testVacancy(q, makePlan) {
  const s = setup(q, makePlan)
  const {latitude: lat, longitude: lon} = q
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180)
    throw RangeError('Latitude must be within ±90° and longitude within ±180°.')
  const minAlt = whole(q.minAltitude ?? defaults.minAltitude, 0, 90, 'Star altitude')

  // A partial answer returns smaller shifts. Pass one back to test another site.
  let [from, to] = [s.from, s.to]
  if ((q.shiftFrom == null) !== (q.shiftTo == null)) throw RangeError('Give both shiftFrom and shiftTo, or neither.')
  if (q.shiftFrom != null) {
    const a = minuteOf(q.shiftFrom, 'shiftFrom', s), b = minuteOf(q.shiftTo, 'shiftTo', s)
    if (a < from || b > to || a >= b) throw RangeError('The shift must lie within ' + s.iso(from) + ' to ' + s.iso(to) + '.')
    from = a; to = b
  }
  // Each inner edge of a returned shift includes time held by an adjoining
  // telescope. A request to repair a short handoff can have zero gap seconds.
  if ((from !== s.from || to !== s.to) && to - from < s.handoff)
    throw RangeError('A follow-up shift must allow time for the handoff.')
  const interiorStart = from === s.from ? s.gap[0] : s.zero + (from + s.handoff) * MIN
  const interiorEnd = to === s.to ? s.gap[1] : s.zero + (to - s.handoff) * MIN
  const gapEnd = Math.max(s.gap[0], Math.min(s.gap[1], interiorEnd))
  const gap = [Math.min(gapEnd, Math.max(s.gap[0], interiorStart)), gapEnd]

  const openAt = q.availableFrom == null ? -Infinity : minuteOf(q.availableFrom, 'availableFrom', s)
  const closeAt = q.availableTo == null ? Infinity : minuteOf(q.availableTo, 'availableTo', s)
  if (openAt >= closeAt) throw RangeError('The available hours must start before they end.')
  const start = Math.max(from, openAt), end = Math.min(to, closeAt)

  const sky = s.plan.sky({lat, lon})
  const eligible = start < end ?
    s.plan.windows({lat, lon, start, end, minAlt, filter: 'V', overlap: s.handoff}).map(r => [r.start, r.end]) : []
  // Keeping only the overlapping time would return the same request forever.
  // A handoff-only repair needs a telescope covering the whole bridge.
  const useful = ([a, b]) => (a === from && b === to) ||
    (gap[0] < gap[1] && b - a > s.handoff && s.zero + b * MIN > gap[0] && s.zero + a * MIN < gap[1])
  const holds = eligible.filter(useful)
  const uncovered = subtract([from, to], holds)
  const gapLeft = subtract(gap, holds.map(([a, b]) => [s.zero + a * MIN, s.zero + b * MIN]))
  const nextShifts = !holds.length ? [] : uncovered.map(([a, b]) => [a === from ? a : a - s.handoff, b === to ? b : b + s.handoff])
  const status = !uncovered.length ? 'fits' : !holds.length ? 'none' : !gapLeft.length ? 'short_handoff' : 'partial'

  const limits = []
  for (let m = from; m < to; m++) {
    const low = Math.min(sky[m].star, sky[m + 1].star) < minAlt
    const bright = Math.max(sky[m].sun, sky[m + 1].sun) > SUN_LIMIT
    const reason = m < start || m >= end ? 'not_available' :
      low && bright ? 'star_low_and_sky_bright' : low ? 'star_too_low' : bright ? 'sky_too_bright' : null
    if (!reason) continue
    const last = limits.at(-1)
    if (last?.reason === reason && last.to === m) last.to++
    else limits.push({reason, from: m, to: m + 1})
  }
  const blocked = limits.map(l => ({reason: l.reason, ...s.part([l.from, l.to]),
    starAltitudeDeg: [tenth(sky[l.from].star), tenth(sky[l.to].star)],
    sunAltitudeDeg: [tenth(sky[l.from].sun), tenth(sky[l.to].sun)]}))

  const sum = parts => parts.reduce((n, [a, b]) => n + b - a, 0)
  const total = sum(eligible)
  const hoursGiven = q.availableFrom != null || q.availableTo != null
  const left = gapLeft.map(([a, b]) => ({start: exact(a), end: exact(b), seconds: (b - a) / 1000}))
  const next = nextShifts.map(s.part)

  // A draft uses the longest useful piece. It needs real hours and a public name.
  let offerDraft = null
  if (s.id === '2027' && holds.length && q.availableFrom != null && q.availableTo != null && q.name) {
    const [a, b] = holds.reduce((best, x) => x[1] - x[0] > best[1] - best[0] ? x : best)
    offerDraft = checkPolicy({offer: {name: q.name.trim(), lat, lon, start: a, end: b, minAlt, overlap: s.handoff,
      filter: 'V', version: 1, withdrawn: false, event: s.plan.eventKey}, flex: 0})
  }

  const lines = [total + ' of ' + (to - from) + ' requested minutes meet the ' + (hoursGiven ? 'sky limits and given hours' : 'sky limits') +
    (total ? ', ' + eligible.map(s.part).map(span).join(' and ') + ' UTC.' : '.')]
  lines.push(...blocked.slice(0, 4).map(l => describeLimit(l, minAlt)))
  if (status === 'fits') lines.push('Every requested minute fits, including handoffs.')
  if (status === 'short_handoff') lines.push('No gap is left, but a handoff is shorter than ' + s.handoff + ' min.')
  if (status === 'partial') lines.push('Still empty: ' + left.map(g => duration(g.seconds) + ', ' + span(g)).join(' and ') + ' UTC.')
  if (status === 'partial' || status === 'short_handoff')
    lines.push('Next shift to find: ' + next.map(n => n.minutes + ' min, ' + span(n)).join(' and ') + ' UTC, including ' + s.handoff + ' min with this site.')
  if (status === 'none') lines.push('The vacancy is unchanged.')
  lines.push('Not checked: ' + notChecked.join(', ') + '. Nothing is booked.')

  return {
    contract, vacancy: s.id, status,
    basis: hoursGiven ? 'sky_and_given_hours' : 'sky_only',
    site: {latitude: lat, longitude: lon, minAltitudeDeg: minAlt},
    shift: {...s.part([from, to]), handoffMinutes: s.handoff},
    gap: {start: exact(gap[0]), end: exact(gap[1]), seconds: (gap[1] - gap[0]) / 1000},
    eligibleMinutes: total, eligible: eligible.map(s.part), holds: holds.map(s.part), blocked,
    uncoveredMinutes: sum(uncovered), uncovered: uncovered.map(s.part),
    gapLeftSeconds: left.reduce((n, g) => n + g.seconds, 0), gapLeft: left,
    nextShifts: next, offerDraft, notChecked, booked: false,
    explanation: lines.join('\n')
  }
}
