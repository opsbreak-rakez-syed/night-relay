// The page is a view of vacancy.mjs. It holds no rules of its own.
// createPlan, Astronomy and topojson come from the classic scripts in watch.html.
import {readVacancy, testVacancy, describeLimit, subtract, duration, clock, span} from './vacancy.mjs'
import {runs} from './campaign.mjs'

const $ = id => document.getElementById(id)
const night = $('night'), say = document.querySelector('.say'), form = $('site')
const bands = Object.fromEntries(['before', 'gap', 'after'].map(k => [k, night.querySelector('.' + k)]))
const still = matchMedia('(prefers-reduced-motion: reduce)')
const places = {
  Halifax: {name: 'Halifax', latitude: 45, longitude: -64},
  Newfoundland: {name: 'Newfoundland', latitude: 48, longitude: -53}
}

let year = '2021'
let info            // the vacancy as published by readVacancy
let site = null     // the place being tested
let result = null   // its answer from testVacancy
let held = []       // earlier partial answers the visitor chose to keep
let shift = null    // the smaller shift left by those answers
let later = []      // further shifts waiting
let full = false    // 2027 only: every hour has a hypothetical site
let timer
const nights = {}   // each night's unfinished plan, so switching nights loses nothing

const fields = ['name', 'lat', 'lon', 'from', 'to', 'alt', 'handoff']
const readForm = () => fields.map(id => $(id).value)
const writeForm = values => fields.forEach((id, i) => { $(id).value = values[i] })

function make(tag, text = '', className = '') {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  return node
}
function button(text, action, className = '') {
  const node = make('button', text, className)
  node.type = 'button'
  node.onclick = action
  return node
}
const minute = iso => (Date.parse(iso) - Date.parse(info.window.start)) / 60000
const wanted = () => shift || info.request
const list = names => names.length < 3 ? names.join(' and ') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1)
const siteName = () => year === '2027' ? $('name').value.trim() || 'Your site' : 'Your site'

/* ---------- The night ---------- */

function ranges() {
  if (year === '2027') return {gap: [0, 840]}
  const a = minute(info.gap.start), b = minute(info.gap.end)
  return {before: [0, a], gap: [a, b], after: [b, 840]}
}

function drawNight() {
  const parts = ranges()
  for (const [name, band] of Object.entries(bands)) {
    band.querySelectorAll('.run').forEach(n => n.remove())
    const ruler = band.querySelector('.ruler')
    ruler.replaceChildren()
    if (!parts[name]) continue
    const [lo, hi] = parts[name]
    const tick = (m, text, className = '') => {
      const node = make('span', text, 'tick ' + className)
      node.style.top = (m - lo) / (hi - lo) * 100 + '%'
      ruler.append(node)
    }
    for (let m = 0; m <= 840; m += name === 'gap' && year === '2021' ? 60 : 120) {
      if (m < lo || m > hi) continue
      const time = new Date(Date.parse(info.window.start) + m * 60000).toISOString().slice(11, 16)
      tick(m, m === 0 ? time + ' UTC' : time, m === 840 ? 'low' : name === 'gap' && year === '2021' ? 'inner' : '')
    }
    if (name === 'gap' && year === '2021') {
      tick(lo, clock(info.gap.start), 'edge')
      tick(hi, clock(info.gap.end), 'edge low')
    }
    if (name === 'gap') continue
    runs.forEach((r, i) => {
      const a = Math.max(lo, minute(r.start)), b = Math.min(hi, minute(r.end))
      if (a >= b) return
      const run = make('div', '', 'run' + (b - a < 30 ? ' thin' : ''))
      // Published order leaves the vacant column between runs 5 and 6.
      run.style.setProperty('--c', i < 5 ? i + 2 : i + 3)
      run.style.setProperty('--m', i + 3)
      run.title = r.label + ', ' + clock(r.start) + '–' + clock(r.end) + ' UTC'
      const bar = make('i')
      bar.style.top = (a - lo) / (hi - lo) * 100 + '%'
      bar.style.height = (b - a) / (hi - lo) * 100 + '%'
      bar.append(make('b', r.id))
      run.append(bar)
      band.append(run)
    })
  }
}

function drawSlot() {
  const open = full || night.classList.contains('closed') ? [] : [wanted(), ...later]
  const needs = open.map((n, i) => ({kind: i ? 'need wait' : 'need', a: minute(n.start), b: minute(n.end)}))
  const pieces = [...held.map(h => ['held', h.name, h.holds]), ...(result ? [['fit', site.name, result.holds]] : [])]
    .flatMap(([kind, name, parts]) => parts.map(p => ({kind, name, a: minute(p.start), b: minute(p.end), time: span(p)})))
  // Sites that share a handoff sit side by side, whatever order they were kept in.
  const ends = [-1, -1]
  for (const p of [...pieces].sort((x, y) => x.a - y.a)) {
    p.right = ends[0] > p.a && ends[1] <= ends[0]
    ends[+p.right] = Math.max(ends[+p.right], p.b)
  }
  if (pieces.some(p => p.right)) for (const p of pieces) p.kind += p.right ? ' two right' : ' two'
  const items = [...needs.slice(0, 1), ...pieces, ...needs.slice(1)]

  for (const [name, [lo, hi]] of Object.entries(ranges())) {
    const slot = bands[name].querySelector('.slot')
    while (slot.children.length > items.length) slot.lastChild.remove()
    items.forEach((x, i) => {
      const known = slot.children[i]
      const node = known || slot.appendChild(make('i'))
      const a = Math.max(lo, x.a), b = Math.min(hi, x.b)
      const fresh = !known || known.hidden
      node.hidden = a >= b
      if (node.hidden) return
      if (fresh && x.kind.startsWith('fit') && !dragging && !still.matches)
        node.animate([{clipPath: 'inset(0 0 100% 0)'}, {clipPath: 'inset(0)'}], {duration: 450, easing: 'ease-out'})
      node.className = x.kind + (a === x.a ? ' first' : '') + (b === x.b ? ' last' : '')
      node.style.top = (a - lo) / (hi - lo) * 100 + '%'
      node.style.height = (b - a) / (hi - lo) * 100 + '%'
      node.replaceChildren()
      if (name === 'gap' && x.name && (b - a) / (hi - lo) > .12) {
        const label = make('span', x.name)
        label.append(make('small', x.time))
        node.append(label)
      }
    })
  }
  const empty = $('empty')
  empty.replaceChildren()
  if (!held.length && !result?.holds.length)
    empty.append(make('b', duration(info.gap.seconds)), year === '2021' ? 'no listed run' : 'no offers in this exercise')
}

// Change the layout, then slide each band from its old height to its new one.
function morph(change) {
  const all = Object.values(bands)
  const old = all.map(b => b.offsetHeight)
  all.forEach(b => b.getAnimations().forEach(a => a.cancel())) // Measure the real layout next.
  change()
  if (still.matches) return
  all.forEach((band, i) => {
    const now = band.offsetHeight
    if (now !== old[i]) band.animate([
      {height: old[i] + 'px', minHeight: '0px'}, {height: now + 'px', minHeight: '0px'}
    ], {duration: 950, easing: 'cubic-bezier(.7,0,.15,1)'})
  })
}

/* ---------- What it says ---------- */

function ledger(rows) {
  const node = make('dl', '', 'ledger')
  for (const [term, amount, detail] of rows) {
    const row = make('div'), value = make('dd')
    value.append(make('b', amount), detail)
    row.append(make('dt', term), value)
    node.append(row)
  }
  return node
}

// The parts of the gap inside one shift that no kept or tested site holds.
// The action sees one shift at a time, so earlier kept sites are left out here.
function stillEmpty(within) {
  const taken = [...held.flatMap(h => h.holds), ...(result?.holds || [])]
    .map(p => [Date.parse(p.start), Date.parse(p.end)]).sort((a, b) => a[0] - b[0])
  const exact = t => new Date(t).toISOString().replace('.000Z', 'Z')
  return subtract([Math.max(Date.parse(info.gap.start), Date.parse(within.start)),
    Math.min(Date.parse(info.gap.end), Date.parse(within.end))], taken)
    .map(([a, b]) => ({start: exact(a), end: exact(b), seconds: (b - a) / 1000}))
}

// Show how a shift adds up: empty time in whole minutes, plus time beside each neighbor.
// Ink is a published run and blue is a tested site, as in the night itself.
function sum(need) {
  const empty = stillEmpty(need)
  if (!empty.length) return []
  const start = minute(need.start), end = minute(need.end)
  const a = Math.floor(minute(empty[0].start)), b = Math.ceil(minute(empty.at(-1).end))
  const beside = (from, to, edge, run) => {
    if (to <= from) return null
    if (edge && run) return {minutes: to - from, name: run === info.neighbors.before ? 'the previous run' : 'the following run', kind: 'ran'}
    const sites = [...held, ...(result ? [{name: site.name, holds: result.holds}] : [])]
    const by = sites.find(h => h.holds.some(p => minute(p.start) < to && minute(p.end) > from))
    return {minutes: to - from, name: by ? by.name === 'Your site' ? 'your site' : by.name : 'a neighbor', kind: 'tested'}
  }
  const before = beside(start, a, need.start === info.request.start, info.neighbors.before)
  const after = beside(b, end, need.end === info.request.end, info.neighbors.after)
  const all = [before, {minutes: b - a, kind: 'vacant'}, after].filter(Boolean)

  const bar = make('div', '', 'parts')
  bar.setAttribute('role', 'img')
  bar.setAttribute('aria-label', all.map(p => p.minutes).join(' + ') + ' = ' + (end - start) + ' minutes')
  for (const p of all) {
    const part = make('span', String(p.minutes), p.kind)
    part.style.setProperty('--n', p.minutes)
    bar.append(part)
  }
  bar.append(make('b', '= ' + (end - start) + ' min'))
  const seconds = (Date.parse(empty.at(-1).end) - Date.parse(empty[0].start)) / 1000
  const shared = [before, after].filter(Boolean).map(p => p.minutes + ' min with ' + p.name)
  const node = make('div', '', 'sum')
  node.append(bar, make('p', (seconds === (b - a) * 60 ? b - a + ' min to fill.' : duration(seconds) + ' rounds out to ' + (b - a) + ' min.') +
    (shared.length ? ' Add ' + shared.join(' and ') + ' to compare instruments.' : '')))
  return [node]
}

function link(text, href) {
  const node = make('a', text)
  node.href = href
  node.target = '_blank' // The plan lives only in this tab.
  node.rel = 'noopener'
  return node
}

function opening() {
  if (full) return ['On paper, the night is full.', [
    make('p', list(held.map(h => h.name)) + ' could hold all 14 hours' + (held.length > 1 ? ' between them.' : '.')),
    make('p', 'Nobody has agreed to anything. This only shows that the sky allows it.', 'quiet')
  ]]
  if (shift) {
    const remaining = stillEmpty(info.request).reduce((total, gap) => total + gap.seconds, 0)
    const body = [make('p', 'Next shift · ' + shift.minutes + ' min, ' + span(shift) + ' UTC.'), ...sum(shift)]
    if (year === '2021') {
      const aside = make('p', 'Would a club say yes? ', 'quiet')
      aside.append(link('Answer as the observer', './observer/'), '.')
      body.push(aside)
    }
    // Keep each number with its unit when the large headline wraps.
    const timeLeft = duration(remaining).replace(/(\d) (?=h\b|min\b|s\b)/g, '$1\u00a0')
    return [remaining ? timeLeft + ' uncovered.' : 'One handoff to repair.', body]
  }
  if (year === '2027') return ['Fourteen hours to fill.', [
    make('p', 'HD 80606 b is predicted to cross its star on 14 February 2027. Which part of 08:00–22:00 UTC could you watch?'),
    make('p', 'This exercise starts with no offers. Observers may have plans we don’t know about.'),
    make('p', 'NASA’s archive lists the crossing at 08:54–20:53, archive clock. Recheck before observing.', 'quiet')
  ]]
  const lead = make('p', 'On 8 December 2021, telescopes followed the planet HD 80606 b across its star. ')
  const record = make('a', 'Thirteen published runs')
  record.href = '#record'
  lead.append(record, ' leave a gap of ' + duration(info.gap.seconds) + '.')
  return ['A telescope goes here.', [lead, ...sum(info.request),
    make('p', 'The gap is enlarged here. Other telescopes may have been observing outside the published list.', 'quiet')
  ]]
}

// A shift that hasn't shrunk is no progress. Never count time as filled without a next shift for it.
const smaller = () => result.nextShifts.filter(n => n.start !== result.shift.start || n.end !== result.shift.end)
const canKeep = () => !!result && (result.status === 'fits' || (result.holds.length > 0 &&
  result.uncovered.every(u => smaller().some(n => n.start <= u.start && n.end >= u.end))))

// Other open shifts, so sites can be tried in any order.
const others = () => later.map(n => button((result ? 'Test ' : 'Fill ') + span(n) + (result ? ' instead' : ' first'), () => {
  later = [shift, ...later.filter(x => x !== n)]
  shift = n
  refresh()
  announce()
  reveal()
}))

function verdict() {
  const {status, eligibleMinutes: got, shift: tested, uncovered} = result
  const gapLeft = stillEmpty(tested)
  const future = year === '2027'
  // Visitors know the hours they typed. Explain only what the sky rules out.
  const blocked = result.blocked.filter(l => l.reason !== 'not_available')
  const title = {
    fits: site.name + ' fits.',
    partial: future ? site.name + ' could hold ' + duration(got * 60) + '.' : site.name + ' fits in part.',
    short_handoff: site.name + ' could fill the gap, but the handoff is short.',
    none: site.name + ' can’t fill this.'
  }[status]
  const body = [make('p', got + ' of ' + tested.minutes + ' minutes fit' +
    (got ? ', ' + result.eligible.map(span).join(' and ') + ' UTC.' : '.'))]
  if (blocked.length) body.push(make('p', blocked.slice(0, 2).map(l =>
    l.reason === 'star_too_low' && result.eligible[0]?.start === l.end ?
      'At ' + clock(l.start) + ' the star is only ' + l.starAltitudeDeg[0].toFixed(1) + '° high. The first full minute above the ' + result.site.minAltitudeDeg + '° limit starts at ' + clock(l.end) + ' UTC.' :
      describeLimit(l, result.site.minAltitudeDeg)).join(' ') +
    (blocked.length > 2 ? ' Other times fail too.' : ''), future ? 'quiet' : ''))
  if (got && status === 'none') body.push(make('p', 'Those minutes miss the gap or are too short for a handoff.'))

  if (status === 'partial' || status === 'short_handoff') {
    body.push(ledger([gapLeft.length ?
      ['Still empty', duration(gapLeft.reduce((n, g) => n + g.seconds, 0)), gapLeft.map(span).join(' and ') + ' UTC'] :
      ['Handoff missing', duration(result.uncoveredMinutes * 60), uncovered.map(span).join(' and ') + ' UTC']]))
    if (canKeep()) smaller().forEach((n, i) => body.push(
      ledger([[i ? 'And' : 'Next shift to find', n.minutes < 120 ? n.minutes + ' min' : duration(n.minutes * 60), span(n) + ' UTC']]), ...sum(n)))
    else body.push(make('p', 'Once the handoff is counted, keeping it would not shorten the shift still needed.'))
  }
  if (status === 'fits') body.push(make('p', future ? 'Nothing is kept until you choose Keep.' :
    dragging ? 'Let go to close the gap.' : 'Every requested minute clears the sky limits.'))

  const moves = make('div', '', 'moves')
  const next = site.name === 'Halifax' && !held.length && !future && status === 'partial'
  if (next) moves.append(button('Try Newfoundland alone', () => choose(places.Newfoundland), 'go'))
  if (canKeep() && !dragging) moves.append(button(status === 'fits' && !future ? 'Close the gap' :
    'Keep ' + (site.name === 'Your site' ? 'your site' : site.name), keep, next ? '' : 'go'))
  if (result.offerDraft) {
    const draft = result.offerDraft
    moves.append(button('Save offer file', () => save(draft, $('answer'))))
  }
  if (status === 'none') moves.append(...others())
  if (future && result.holds.length && !result.offerDraft)
    body.push(make('p', 'To save an offer, add a site name and the hours you could really observe.', 'quiet'))
  if (moves.children.length) body.push(moves)
  return [title, body]
}

// Every kept site, with its file, for as long as the plan exists.
function drawPlan() {
  const box = $('plan')
  box.hidden = !held.length
  box.replaceChildren()
  if (!held.length) return
  const rows = make('ul')
  for (const h of [...held].sort((a, b) => a.holds[0].start < b.holds[0].start ? -1 : 1)) {
    const row = make('li'), what = make('div')
    what.append(make('b', h.name), h.holds.map(span).join(' and ') + ' UTC')
    row.append(what)
    if (h.draft) {
      const {start, end} = h.draft.offer
      const at = m => new Date(Date.parse(info.window.start) + m * 60000).toISOString().slice(11, 16)
      if (h.holds.length > 1) what.append(make('small', 'File covers ' + at(start) + '–' + at(end)))
      const file = button('Save file', () => save(h.draft, box))
      file.setAttribute('aria-label', 'Save file, ' + h.name)
      row.append(file)
    } else if (year === '2027') what.append(make('small', 'No file. It needs a name and hours.'))
    rows.append(row)
  }
  const last = held.at(-1).name
  box.append(make('h2', year === '2027' ? 'Kept in this tab' : 'Kept'), rows,
    button('Undo ' + (last === 'Your site' ? 'your site' : last), undo, 'text'))
}

function render() {
  const [title, body] = result ? verdict() : opening()
  if (!result && later.length) {
    const moves = make('div', '', 'moves')
    moves.append(...others())
    body.push(moves)
  }
  $('head').textContent = title
  $('answer').replaceChildren(...body)
  drawPlan()
  say.classList.toggle('told', !!result || !!held.length)
  night.classList.toggle('full', full)
  night.classList.toggle('comparing', site?.name === 'Halifax' && !held.length && year === '2021' && result?.status === 'partial')
  // Leaving the page would lose the plan, so its links open beside it while one exists.
  const planned = held.length || Object.entries(nights).some(([id, n]) => id !== year && n?.held.length)
  for (const a of document.querySelectorAll('.brand, .top nav a, .below a[href^="./"]:not([download])'))
    a.target = planned ? '_blank' : ''
  // A new handoff length would undo every kept piece, so it waits until none are kept.
  $('handoff').disabled = !!held.length
  $('locked').hidden = !held.length
  $('question').textContent = full ? 'Hand to hand' : year === '2027' ? 'Which part could you hold?' : shift ? 'Who could take the rest?' : 'Could it have been yours?'
  $('key').textContent = year === '2027' && !shift ?
    'Deeper blue: more dark hours with the star high. Tap or drag to choose a place.' :
    'Blue: the sky allows all ' + wanted().minutes + ' min. Pale: only some. Tap or drag to choose a place.'
  for (const chip of night.querySelectorAll('[data-place]')) {
    chip.disabled = held.some(h => h.name === chip.dataset.place)
    chip.classList.toggle('go', !result && !held.length && chip.dataset.place === 'Halifax')
  }
  drawSlot()
  drawMap()
}

/* ---------- Asking ---------- */

function fieldMinute(id) {
  const text = $(id).value.trim()
  if (!text) return null
  const match = text.match(/^(\d{1,2}):([0-5]\d)$/)
  const zero = new Date(info.window.start)
  const m = match && Number(match[1]) < 24 ? (Number(match[1]) * 60 + Number(match[2]) - zero.getUTCHours() * 60 + 1440) % 1440 : NaN
  if (!(m <= 840)) throw RangeError('Enter hours as HH:MM between ' + clock(info.window.start) + ' and ' + clock(info.window.end) + ' UTC.')
  return new Date(zero.getTime() + m * 60000).toISOString().slice(0, 16) + 'Z'
}

function refresh() {
  clearTimeout(timer)
  result = null
  $('error').textContent = ''
  try {
    if (site) {
      const args = {vacancy: year, latitude: site.latitude, longitude: site.longitude,
        minAltitude: $('alt').valueAsNumber, handoffMinutes: $('handoff').valueAsNumber}
      const from = fieldMinute('from'), to = fieldMinute('to')
      if (from) args.availableFrom = from
      if (to) args.availableTo = to
      if (shift) Object.assign(args, {shiftFrom: shift.start, shiftTo: shift.end})
      if (year === '2027' && $('name').value.trim()) args.name = $('name').value
      result = testVacancy(args, createPlan)
    }
  } catch (error) {
    $('error').textContent = error.message
  }
  render()
}

function announce() {
  $('live').textContent = result ? site.name + '. ' + result.explanation : $('head').textContent
  document.dispatchEvent(new CustomEvent('vacancychange', {detail: {vacancy: year, site, result}}))
}

// On a phone the answer sits above the map and form. Bring it back into view.
function reveal(focus = true) {
  const head = $('head')
  if (focus) head.focus({preventScroll: true})
  const box = head.getBoundingClientRect()
  if (box.top < 0 || box.bottom > innerHeight)
    head.scrollIntoView({block: 'start', behavior: still.matches ? 'auto' : 'smooth'})
}

// A deliberate answer. In 2021 a full fit closes the gap once the column has filled.
// In 2027 the visitor is making a plan, so only Keep moves on.
function settle(focus = true) {
  announce()
  if (!result) return
  reveal(focus)
  if (result.status === 'fits' && year === '2021') timer = setTimeout(keep, 1000)
}

function choose(place) {
  site = {...place}
  $('lat').value = place.latitude
  $('lon').value = place.longitude
  refresh()
  settle()
}

function keep() {
  clearTimeout(timer)
  if (!canKeep()) return
  const name = year === '2027' && site.name === 'Your site' ? 'Site ' + (held.length + 1) : site.name
  held.push({...site, name, holds: result.holds, draft: result.offerDraft, back: {site, shift, later, form: readForm()}})
  const waiting = [...(result.status === 'fits' ? [] : smaller()), ...later]
  shift = waiting.shift() || null
  later = waiting
  site = result = null
  for (const id of ['name', 'lat', 'lon', 'from', 'to']) $(id).value = ''
  $('error').textContent = ''
  if (shift || year === '2027') {
    full = !shift
    render()
    announce()
    reveal()
    return
  }
  const names = held.map(h => h.name === 'Your site' && held.length > 1 ? 'your site' : h.name)
  const title = list(names) + (names.length > 1 ? ' fit together.' : ' fits.')
  $('doneHead').textContent = title[0].toUpperCase() + title.slice(1)
  $('doneBody').replaceChildren(...reasons())
  morph(() => {
    night.classList.add('closed')
    $('done').hidden = false
    drawSlot()
  })
  // Wait for the bands to settle, so the words never cross the blue column.
  if (!still.matches) $('done').animate([{opacity: 0}, {opacity: 0, offset: .76}, {opacity: 1}], {duration: 1250})
  $('live').textContent = $('doneHead').textContent + ' ' + $('doneBody').firstChild.textContent
  $('doneHead').focus({preventScroll: true})
  scrollTo({top: 0, behavior: still.matches ? 'auto' : 'smooth'})
}

// Why this place works. Halifax is the comparison, when the star's height is what stops it.
function reasons() {
  const all = 'all ' + info.request.minutes + ' minutes, handoffs included.'
  if (held.length > 1) return [make('p', held.map(h => h.name + ' takes ' + h.holds.map(span).join(' and ')).join('. ') +
    ' UTC. Together the sky allows ' + all)]
  const [h] = held, limit = $('alt').valueAsNumber
  const body = [make('p', 'The star stayed at least ' + limit + '° up in a dark sky for ' + all)]
  const {start} = info.request
  const low = testVacancy({vacancy: year, latitude: places.Halifax.latitude, longitude: places.Halifax.longitude,
    minAltitude: limit, handoffMinutes: info.request.handoffMinutes}, createPlan).blocked[0]
  if (h.name !== 'Halifax' && low?.reason === 'star_too_low' && low.start === start) {
    const height = createPlan(false).sky({lat: h.latitude, lon: h.longitude})[minute(start)].star
    body.push(ledger([
      [h.name, height.toFixed(1) + '°', 'Star height at ' + clock(start) + ' UTC' +
        (h.name === 'Newfoundland' ? '. Farther east, it had already climbed high enough.' : '. High enough.')],
      ['Halifax', low.starAltitudeDeg[0].toFixed(1) + '°', 'At the same minute. Too low until ' + clock(low.end) + ' UTC.']
    ]))
  }
  return body
}

// Take back the last kept site and show its test again.
function undo() {
  const {back} = held.pop()
  ;({site, shift, later} = back)
  full = false
  writeForm(back.form)
  refresh()
  announce()
  reveal()
}

function clear() {
  clearTimeout(timer)
  site = result = shift = null
  held = []; later = []; full = false
  for (const id of ['name', 'lat', 'lon', 'from', 'to']) $(id).value = ''
  $('error').textContent = ''
  $('done').hidden = true
  night.classList.remove('closed')
}

function reset() {
  morph(() => { clear(); render() })
  announce()
  reveal()
}

function show(next) {
  morph(() => {
    clear()
    year = next
    night.dataset.year = year
    const saved = nights[year]
    if (saved) ({site, held, shift, later, full} = saved)
    writeForm(saved?.form || ['', '', '', '', '', '30', '20'])
    info = readVacancy({vacancy: year, handoffMinutes: validHandoff()}, createPlan)
    for (const b of document.querySelectorAll('[data-night]')) b.setAttribute('aria-pressed', b.dataset.night === year)
    drawNight()
    refresh()
  })
}

function validHandoff() {
  const n = $('handoff').valueAsNumber
  return Number.isInteger(n) && n >= 0 && n <= 60 ? n : 20
}

function save(draft, place) {
  const file = make('a')
  const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2) + '\n'], {type: 'application/json'}))
  file.href = url
  file.download = 'night-relay-2027-02-14-' + draft.offer.name.toLowerCase().replaceAll(' ', '-') + '-v1.json'
  file.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  say.querySelector('.saved')?.remove()
  const note = make('p', draft.offer.name + ' file made on your device. Nothing was sent. Give it to whoever organizes your watch. They decide whether to use it. ', 'quiet saved')
  note.append(link('Try it in the example plan', './?event=2027'), ' or ', link('edit or publish it', './club.html?event=2027'), ' in a new tab.')
  place.append(note)
  $('live').textContent = note.textContent
}

/* ---------- The map ---------- */

const canvas = $('map')
let land = null, shade = null, shadeKey = '', view = null, dragging = false

// Where the star and the Sun stand overhead at one minute, as unit vectors.
// The dot product with a site's own vector gives the sine of the altitude.
function overhead(body, m) {
  const time = new Date(Date.parse(info.window.start) + m * 60000)
  const at = Astronomy.Equator(body, time, new Astronomy.Observer(0, 0, 0), true, true)
  const lon = (at.ra - Astronomy.SiderealTime(time)) * Math.PI / 12, lat = at.dec * Math.PI / 180
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]
}

function shadeMap(w, h) {
  const need = wanted(), a = minute(need.start), b = minute(need.end)
  const alt = $('alt').valueAsNumber, minAlt = Number.isFinite(alt) ? alt : 30
  const key = [year, a, b, minAlt, w, h].join()
  if (key === shadeKey) return
  shadeKey = key
  const steps = Math.min(84, Math.max(12, Math.ceil((b - a) / 10)))
  const times = Array.from({length: steps + 1}, (_, i) => a + (b - a) * i / steps)
  const star = times.map(m => overhead(year === '2027' ? 'Star3' : 'Star1', m)) // Defined in plan.js.
  const sun = times.map(m => overhead('Sun', m))
  const high = Math.sin(minAlt * Math.PI / 180), dark = Math.sin(-18 * Math.PI / 180)
  const cols = Math.max(1, Math.ceil(w / 3)), rows = Math.max(1, Math.ceil(h / 3))
  shade = document.createElement('canvas')
  shade.width = cols; shade.height = rows
  const g = shade.getContext('2d'), image = g.createImageData(cols, rows)
  for (let y = 0; y < rows; y++) {
    const lat = (view.top - (y + .5) / rows * view.tall) * Math.PI / 180
    for (let x = 0; x < cols; x++) {
      const lon = (view.left + (x + .5) / cols * view.wide) * Math.PI / 180
      const p = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]
      let good = 0
      for (let i = 0; i <= steps; i++) {
        const s = star[i], d = sun[i]
        if (s[0] * p[0] + s[1] * p[1] + s[2] * p[2] >= high && d[0] * p[0] + d[1] * p[1] + d[2] * p[2] <= dark) good++
      }
      const share = good / (steps + 1)
      const i = (y * cols + x) * 4
      image.data[i] = 34; image.data[i + 1] = 54; image.data[i + 2] = 245
      image.data[i + 3] = 255 * (year === '2027' && !shift ? Math.min(.72, share * 1.3) : share === 1 ? .66 : share * .24)
    }
  }
  g.putImageData(image, 0, 0)
}

function drawMap() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h || !info) return
  const ratio = devicePixelRatio || 1
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(h * ratio)
  // 2021 fits longitude to the box, so land keeps its shape near 45°. 2027 needs
  // the whole northern sky, in a box whose shape is fixed in watch.css.
  const [top, bottom, center] = year === '2027' ? [78, -28, 150] : [73, 17, -25]
  const wide = year === '2027' ? 360 : Math.min(360, (top - bottom) * w / h * 1.35)
  view = {top, tall: top - bottom, wide, left: center - wide / 2, w, h}
  shadeMap(w, h)
  const g = canvas.getContext('2d')
  const sx = w / wide * ratio, sy = h / view.tall * ratio
  if (land) {
    g.fillStyle = getComputedStyle(night).getPropertyValue('--land')
    for (const turn of [-360, 0, 360]) {
      g.setTransform(sx, 0, 0, -sy, (turn - view.left) * sx, top * sy)
      g.fill(land)
    }
  }
  g.setTransform(ratio, 0, 0, ratio, 0, 0)
  g.drawImage(shade, 0, 0, w, h)
  if (land) {
    g.strokeStyle = '#12161d'
    g.lineWidth = .8
    for (const turn of [-360, 0, 360]) {
      const outline = new Path2D()
      outline.addPath(land, new DOMMatrix([w / wide, 0, 0, -h / view.tall, (turn - view.left) * w / wide, top * h / view.tall]))
      g.stroke(outline)
    }
  }
  // Most important first: that name gets its place before the others.
  const pins = []
  const pin = (place, fill, radius) => {
    const x = (((place.longitude - view.left) % 360 + 360) % 360) / wide * w
    const y = Math.min(h - 7, Math.max(7, (top - place.latitude) / view.tall * h))
    if (x <= w) pins.push({name: place.name, x, y, fill, radius, box: [x - radius - 2, y - radius - 2, x + radius + 2, y + radius + 2]})
  }
  if (site) pin(site, '#2236f5', 7)
  held.forEach(place => pin(place, '#101c9c', 5.5))
  if (year === '2021') for (const place of Object.values(places))
    if (place.name !== site?.name && !held.some(h => h.name === place.name)) pin(place, '#12161d', 3.5)
  for (const p of [...pins].reverse()) {
    g.beginPath(); g.arc(p.x, p.y, p.radius + 2.5, 0, 7); g.fillStyle = '#fff'; g.fill()
    g.beginPath(); g.arc(p.x, p.y, p.radius, 0, 7); g.fillStyle = p.fill; g.fill()
  }
  g.font = '700 13px DM, sans-serif'
  g.textAlign = 'left'
  g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#fff'
  const labels = []
  for (const p of pins) {
    if (!p.name || p.name === 'Your site') continue
    const size = g.measureText(p.name).width, away = p.radius + 6
    const middle = Math.min(w - size - 4, Math.max(4, p.x - size / 2))
    const right = [p.x + away, p.y], left = [p.x - away - size, p.y]
    const spots = [...(p.name === 'Halifax' ? [left, right] : [right, left]), [middle, p.y + away + 8], [middle, p.y - away - 8]]
    // Use the first spot that stays on the map and clears every dot and name. Otherwise leave the name out.
    for (const [x, y] of spots) {
      const box = [x - 2, y - 8, x + size + 2, y + 8]
      if (box[0] < 0 || box[1] < 0 || box[2] > w || box[3] > h) continue
      if ([...labels, ...pins.filter(q => q !== p).map(q => q.box)]
        .some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue
      labels.push(box)
      g.strokeText(p.name, x, y + 4)
      g.fillStyle = '#12161d'
      g.fillText(p.name, x, y + 4)
      break
    }
  }
}

function pick(event, box) {
  const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
  const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height))
  const lon = Math.round(view.left + x * view.wide)
  const latitude = Math.round(view.top - y * view.tall)
  const longitude = ((lon + 180) % 360 + 360) % 360 - 180
  if (site?.latitude === latitude && site.longitude === longitude) return
  site = {name: siteName(), latitude, longitude}
  $('lat').value = latitude
  $('lon').value = longitude
  refresh()
}

canvas.onpointerdown = event => {
  if (event.button || full || dragging) return
  clearTimeout(timer)
  const before = {site, form: readForm()}
  const box = canvas.getBoundingClientRect()
  // Hold the text still while dragging, or the map would move under the pointer.
  say.style.height = say.offsetHeight + 'px'
  night.classList.add('dragging')
  dragging = true
  canvas.setPointerCapture(event.pointerId)
  pick(event, box)
  let frame = 0
  canvas.onpointermove = move => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => { if (dragging) pick(move, box) })
  }
  canvas.onpointerup = canvas.onpointercancel = end => {
    cancelAnimationFrame(frame)
    canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null
    dragging = false
    night.classList.remove('dragging')
    say.style.height = ''
    if (end.type === 'pointercancel') {
      // The touch became a page scroll. It chose nothing.
      site = before.site
      writeForm(before.form)
      refresh()
      return
    }
    render()
    settle(false)
  }
}

/* ---------- Controls ---------- */

function readFields() {
  const latitude = $('lat').valueAsNumber, longitude = $('lon').valueAsNumber
  const same = site && site.latitude === latitude && site.longitude === longitude
  site = Number.isFinite(latitude) && Number.isFinite(longitude) ?
    {name: same && year === '2021' ? site.name : siteName(), latitude, longitude} : null
}
form.oninput = event => {
  // Handoff is only editable while nothing is kept. See render.
  if (event.target.id === 'handoff') info = readVacancy({vacancy: year, handoffMinutes: validHandoff()}, createPlan)
  readFields()
  refresh()
}
form.onsubmit = event => {
  event.preventDefault()
  readFields()
  refresh()
  if (!site) {
    $('error').textContent = 'Enter a latitude and longitude, or tap the map.'
    $(Number.isFinite($('lat').valueAsNumber) ? 'lon' : 'lat').focus()
  }
  settle()
  if (!result) $('error').scrollIntoView({block: 'nearest'})
}
$('more').onclick = () => $('more').setAttribute('aria-expanded', form.classList.toggle('open'))
for (const chip of night.querySelectorAll('[data-place]')) chip.onclick = () => choose(places[chip.dataset.place])
function go(next) {
  history.replaceState(null, '', next === '2027' ? '#2027' : location.pathname + location.search)
  if (next !== year) {
    nights[year] = $('done').hidden ? {site, held, shift, later, full, form: readForm()} : null
    show(next)
    announce()
  } else if (!$('done').hidden) reset()
  scrollTo({top: 0, behavior: still.matches ? 'auto' : 'smooth'})
}
for (const b of document.querySelectorAll('[data-night]')) b.onclick = () => go(b.dataset.night)
$('ahead').onclick = () => { go('2027'); $('head').focus({preventScroll: true}) }
$('again').onclick = reset

for (const r of runs) {
  const row = $('runs').insertRow()
  for (const text of [r.label, r.start.slice(5, 19).replace('T', ' '), r.end.slice(5, 19).replace('T', ' ')])
    row.insertCell().textContent = text
}

/* ---------- Start ---------- */

const first = location.hash === '#2027' ? '2027' : '2021'
night.dataset.ready = '1'
if (first === '2021' && night.classList.contains('closed')) {
  // watch.html starts at true scale. Show the runs for a moment, then open the gap.
  info = readVacancy({vacancy: '2021'}, createPlan)
  drawNight()
  setTimeout(() => { if (night.classList.contains('closed') && $('done').hidden) show('2021') }, 550)
} else show(first)

new ResizeObserver(drawMap).observe(canvas.parentElement)
document.fonts?.ready.then(drawMap)
fetch('./earth.json').then(r => r.json()).then(earth => {
  const shapes = topojson.feature(earth, earth.objects.land)
  land = new Path2D()
  for (const {geometry} of shapes.features || [shapes])
    for (const polygon of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
      for (const ring of polygon) {
        // Follow coasts across the date line instead of drawing back around the world.
        let last = ring[0][0]
        ring.forEach(([x, y], i) => {
          while (x - last > 180) x -= 360
          while (last - x > 180) x += 360
          last = x
          if (i) land.lineTo(x, y)
          else land.moveTo(x, y)
        })
        land.closePath()
      }
  drawMap()
}).catch(() => {}) // The shading, fields and tests work without the coastline.
