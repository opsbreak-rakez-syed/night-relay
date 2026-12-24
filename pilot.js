'use strict'
const byId = id => document.getElementById(id)
const mode = byId('mode')
const choice = byId('choice')
const change = byId('change')
const allow = byId('allow')
const report = byId('report')
const feedback = byId('feedback')
const selected = control => control.selectedOptions[0].text
let started, timer, result

// Keep one attempt in memory. A new document starts with a blank form.
mode.selectedIndex = 0
byId('question').reset()
allow.checked = false
byId('begin').disabled = false

function elapsed() {
  const seconds = Math.floor((performance.now() - started) / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

byId('begin').onclick = () => {
  if (!mode.reportValidity()) return
  byId('ready').hidden = true
  byId('question').hidden = false
  started = performance.now()
  timer = setInterval(() => { byId('elapsed').textContent = elapsed() }, 500)
  byId('prompt').focus()
}

choice.onchange = () => {
  const needsTime = ['start', 'end'].includes(choice.value)
  byId('time-label').hidden = !needsTime
  change.disabled = !needsTime
  change.required = needsTime
  change.value = ''
}

byId('question').onsubmit = event => {
  event.preventDefault()
  if (result) return
  clearInterval(timer)
  const outcome = choice.value === 'stop' ? 'Unfinished' :
    choice.value === 'end' && change.value === '08:30' ? 'Correct change' : 'Correct change not identified'
  result = [
    'Night Relay · Self-report · ' + new Date().toISOString().slice(0, 10) + ' UTC',
    selected(mode),
    'Simulation · 03:50–08:29 UTC · 30 min overlap',
    'First prediction · ' + selected(choice) + (change.disabled ? '' : ' to ' + change.value + ' UTC'),
    'Outcome · ' + outcome,
    'Help · ' + selected(byId('help')),
    'Time to record · ' + elapsed() + ' (min:sec)'
  ].join('\n')
  byId('exercise').hidden = true
  byId('debrief').hidden = false
  byId('permission').hidden = mode.value !== 'pair'
  render()
  byId('answer').focus()
}

function render() {
  const permission = mode.value === 'solo' ? 'Private rehearsal · no observer' :
    allow.checked ? 'Public use of anonymous result approved by observer (self-reported)' :
      'Private · no permission recorded for public use'
  report.textContent = result + '\n' + permission
  feedback.textContent = ''
}
allow.onchange = render

byId('copy').onclick = async () => {
  const content = report.textContent
  try {
    await navigator.clipboard.writeText(content)
    if (content === report.textContent) feedback.textContent = 'Report copied.'
  } catch {
    feedback.textContent = 'Clipboard unavailable. Select the report to copy it or download the text.'
  }
}
byId('download').onclick = () => {
  const url = URL.createObjectURL(new Blob([report.textContent], {type:'text/plain;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'Night-Relay-pilot.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  feedback.textContent = 'Text download requested.'
}
