import {registerVacancies} from './vacancy-actions.mjs'
// Actions only receive replay state and pure calculations. No credentials, URLs or peer access.
let replay;
export function attachReplay(api) {
  replay = api;
}

export function readRelay({ omit, compare, overlap }, api = replay) {
  const { clock, duration, solve, propose } = api;
  const limit = overlap ?? api.getLimit();
  const offers = api.getOffers();
  const names = offers.map(o => o.name);
  if (omit && !names.includes(omit)) return { names, explanation: 'Choose a club from this replay. ' + names.join(', ') };
  const sites = offers.filter(o => o.name !== omit);
  const plan = solve(sites, limit);
  const { covered, gaps, short, chain, best } = plan;
  const lines = [];
  for (const o of sites.filter(o => o.battery && !o.omit)) lines.push(chain && !chain.some(r=>r.o===o) ? o.name+' is outside the selected chain.' : o.battery);
  const span = (a, b) => clock(a) + '–' + clock(b);
  if (omit || overlap != null) {
    lines.push('Simulation only' + (omit ? ' · without ' + omit : '') + ' · ' + limit + ' min minimum.');
  }
  if (chain) {
    lines.push('All ' + duration + ' minutes connect through ' + chain.map(r => r.o.name).join(' → ') + '.');
    chain.slice(1).forEach((r, i) => {
      const prev = chain[i];
      lines.push(prev.o.name + ' → ' + r.o.name + ' shares ' + (prev.end - Math.max(r.start, prev.start)) +
        ' min. The minimum is ' + Math.max(limit, r.o.overlap, prev.o.overlap) + ' min.');
    });
    lines.push('The plan is tentative. No telescope is booked.');
  } else if (gaps.length) {
    lines.push((duration - covered) + ' minutes uncovered (' + gaps.map(g => span(...g)).join(', ') + ' UTC).');
    lines.push('Look for a V-band offer covering the gap with enough extra time for handoffs.');
  } else {
    lines.push('100% pooled coverage counts every minute once. A handoff needs simultaneous readings to compare the two sites.');
    const fix = propose(sites, limit);
    if (fix || short) {
      const { r, n, need, shared } = fix || short;
      const time = shared ? ' (' + span(Math.max(n.start, r.start), r.end) + ' UTC)' : '';
      lines.push(r.o.name + ' → ' + n.o.name + ' needs ' + need + ' minutes together. They share ' +
        shared + ' minutes' + time + '.');
    }
    if(!fix){
      for(const o of sites.filter(o=>o.earliest!=null&&!o.omit&&!o.withdrawn)){
        lines.push(o.name+' permits starts from '+clock(o.earliest)+' UTC.')
        const possible=[45,30,25,20,15,5].find(n=>n<limit&&propose(sites,n)?.n.o===o)
        if(possible)lines.push('If allowed, change the minimum to '+possible+' min and ask again.')
      }
    }
    lines.push(fix ? 'Use the planner to ask whether ' + fix.n.o.name + ' can start at ' + clock(fix.earlier) +
      ' UTC, ' + (fix.n.o.start - fix.earlier) + ' minutes earlier. The club can decline.' :
      'Try another V-band offer that bridges the handoff.');
  }
  if (compare) {
    const rows = [5, 15, 20, 25, 30, 45].map(min => {
      const test = solve(sites, min);
      const status = test.chain ? 'pass' : test.gaps.length ? 'gap' : 'short overlap';
      return min + ' min · ' + status;
    });
    lines.push('The strictest of the two club rules and the planner minimum applies.\n' + rows.join('\n'));
  }
  return {
    names, event: offers[0]?.event, limit, covered, duration, connected: !!chain,
    bestSite: best[0]?.name ?? null, bestMinutes: best[1],
    windowsUTC: plan.runs.map(r => r.o.name + ' ' + span(r.start, r.end)),
    explanation: lines.join('\n')
  };
}

export function checkSky({ utc }, api = replay) {
  const { sky, clock, duration } = api;
  let m = api.getMinute();
  if (utc != null) {
    const [hour, minute] = utc.split(':').map(Number);
    m = ((hour + 24 - Number(clock(0).slice(0,2))) % 24) * 60 + minute;
    if (!Number.isInteger(m) || m < 0 || m > duration || clock(m) !== utc) {
      return { explanation: 'Choose a UTC time from ' + clock(0) + ' to ' + clock(duration) + ', using HH:MM.' };
    }
  }
  const lines = api.getOffers().map(o => {
    const { star, sun } = sky(o)[m];
    const reason = sun > -18 ? 'too bright' : star < o.minAlt ? 'star too low' : 'sky limits met';
    return o.name + ' · star ' + star.toFixed(1) + '° (min ' + o.minAlt + '°), Sun ' + sun.toFixed(1) + '° · ' + reason;
  });
  return { explanation: clock(m) + ' UTC · The Sun must be at or below −18° and the star at or above each club’s minimum at both ends of a minute. Offers and filters still apply.\n' + lines.join('\n') };
}

function record(action, kind) {
  return args => {
    const data = action(args);
    replay.onResult?.(kind, data);
    return data;
  };
}

export function registerActions(registry) {
  registerVacancies(registry,{effect:'read'}, data=>replay?.onResult?.('vacancy', data));
  registry.register({
    name: 'read_relay', effect: 'read',
    description: 'Read the current plan, UTC windows and next step. Optionally simulate losing one club or changing the overlap floor. No changes or club contact.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      omit: { type: 'string', maxLength: 32, description: 'Exact club name to leave out in this scenario only.' },
      overlap: { type: 'integer', minimum: 0, maximum: 120, description: 'Hypothetical overlap floor in minutes.' },
      compare: { type: 'boolean', description: 'Compare all six planner overlap settings.' }
    } },
    execute: record(readRelay, 'replay')
  });
  registry.register({
    name: 'check_sky', effect: 'read',
    description: 'Calculate the star and Sun altitudes over each club at the globe time or a specified UTC time.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      utc: { type: 'string', maxLength: 5, description: 'Optional 24-hour HH:MM UTC timestamp.' }
    } },
    execute: record(checkSky, 'sky')
  });
}
