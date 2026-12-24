# Vacancy contract `night-relay-vacancy/1`

The planner, the local guide and the public bridge at `bridge/action-bridge.html` use the same calculations in `vacancy.mjs`. Each call starts fresh and has no access to an open tab.

## `read_vacancy`

Input, all optional: `vacancy` (`"2021"` default, or `"2027"`) and `handoffMinutes` (0–60, default 20).

Returns `status`, `confirmedOffers`, `target` (J2000 degrees), `window`, `gap`, `request`, `neighbors`, `rules`, `evidence`, `canReceiveOffers: false` and `explanation`.

- `gap` is the exact interval, in seconds.
- `request` is that gap rounded outward to whole minutes, plus one handoff at each end. In 2027 there are no neighbors yet, so it equals the 14-hour window.

## `test_vacancy`

| Input | Type | Notes |
|---|---|---|
| `latitude`, `longitude` | number, required | Approximate public values. West is negative. |
| `vacancy` | `"2021"` or `"2027"` | Default `"2021"` |
| `minAltitude` | integer 0–90 | Default 30 |
| `handoffMinutes` | integer 0–60 | Default 20 |
| `availableFrom`, `availableTo` | `YYYY-MM-DDTHH:MMZ` | Optional. Either side may be open. Time outside the window is ignored. |
| `shiftFrom`, `shiftTo` | same format | Give both or neither. Use an earlier `nextShifts` entry. |
| `name` | 1–32 characters | Letters, spaces, periods, hyphens |

Invalid or extra fields fail the call.

| Output | Meaning |
|---|---|
| `status` | `fits`, `partial`, `short_handoff` (gap closed, handoff too short) or `none` |
| `basis` | `sky_only` or `sky_and_given_hours` |
| `shift` | The shift tested, with `minutes` |
| `eligible`, `eligibleMinutes` | Every minute that meets the sky limits and given hours |
| `holds` | Eligible pieces that advance the request beyond one handoff, or an entire fit |
| `blocked[]` | `reason`, times, and `starAltitudeDeg` and `sunAltitudeDeg` as `[at start, at end]` |
| `uncovered`, `uncoveredMinutes` | Part of the shift not in `holds`. This is **not** the gap. |
| `gapLeft`, `gapLeftSeconds` | Part of the exact gap still empty |
| `nextShifts[]` | What another telescope would need to hold, including a handoff with this site |
| `offerDraft` | 2027 only. A policy accepted by `checkPolicy`, or `null`. Needs `name` and both available times. Uses the longest held piece. |
| `notChecked`, `booked: false`, `explanation` | Limits, and plain text safe to show |

`blocked[].reason` is `star_too_low`, `sky_too_bright`, `star_low_and_sky_bright` or `not_available`.

Pass back both bounds from a previous `nextShifts` entry and use the same `handoffMinutes`. Each interior edge includes time shared with a previous site. The returned `gapLeft` excludes that padding and covers only this shift. A handoff-only request can have zero gap seconds. If no hold shortens the request, try another site on the original bounds.

### Expected answers (defaults, 2021)

| Site | Status | Eligible | Uncovered | Gap left | Next shift |
|---|---|---|---|---|---|
| 45, -64 | `partial` | 109 of 157 | 48 min, 01:21–02:09 | 1,653 s, 01:41:27–02:09:00 | 68 min, 01:21–02:29 |
| 48, -53 | `fits` | 157 of 157 | 0 | 0 | none |

Then test 48, -53 with `shiftFrom: "2021-12-08T01:21Z"` and `shiftTo: "2021-12-08T02:29Z"`. It should return `fits`, 68 of 68.

## Calling it

```js
const client = new ActionBridgeClient(new URL('bridge/action-bridge.html', nightRelayUrl).href, 'Night Relay')
await client.connect()
const answer = await client.request('execute', {
  name: 'test_vacancy', args: {latitude: 45, longitude: -64},
  requestId: crypto.randomUUID(), slyData: {}
})
client.dispose()
```

Branch on `status`, not on `explanation`.

## Try it from a club site

The [observer kit](observer/) reads the current vacancy, checks Halifax, then passes its returned bounds to Newfoundland. The visitor's private hours stay on the calling site. To host it separately, serve the `observer/` and `runtime/` folders side by side under HTTPS and visit `/observer/`. Keep the included license files. The bridge requires an HTTP or HTTPS origin.

The kit checks the manifest, bridge address, action catalog and expected result before using the reply. It makes one approved group of three reads. A failed lookup clears the previous result. Each new combination of private opening and closing times is evaluated locally. See the [call sequence](observer/visit.mjs), [handoff calculation](observer/handoff.mjs) and [browser test](tests/observer.mjs).
