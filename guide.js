import { Engine } from './runtime/engine.js';
import { attachReplay } from './site-actions.js';

const plannerOnly = 'Use the planner above to review and approve a club request. Chat never contacts a club.';
const localMode = 'Local rules · No key needed';
const reply = content => ({ content, toolCalls: [] });
const call = (name, args) => ({
  content: '',
  toolCalls: [{
    id: crypto.randomUUID(), type: 'function',
    function: { name, arguments: JSON.stringify(args) }
  }]
});
const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '');

// This small deterministic adapter requests tools through the same agent loop as BYOK.
// It has no access to planner state. Club names for a contingency come from a first read.
async function localChat({ messages, tools, signal }) {
  signal?.throwIfAborted();
  const i = messages.findLastIndex(m => m.role === 'user');
  const text = normalize(messages[i].content);
  const results = messages.slice(i + 1).filter(m => m.role === 'tool');
  const loss = /\b(lose|lost|losing|withdraw\w*|remove|without|drops? out|offline|unavailable|omit|exclude|knock(?:ed|s)? out|rains?|rainy|rained out|storms?|fog|snow|cloud\w*)\b/.test(text);
  const args = {};
  if (/\b(compare|comparison|versus|vs|thresholds|overlaps)\b/.test(text)) args.compare = true;
  const amount = text.match(/\b(\d{1,3})[ -]*(?:min|overlap)|\boverlap (?:of |to )?(\d{1,3})\b/);
  if (amount) args.overlap = Number(amount[1] ?? amount[2]);
  if (!results.length) {
    if (/\b(ask|contact|load|fetch|import|message|book|email|request)\b/.test(text)) return reply(plannerOnly);
    if (/\b(sky|dark|altitude|sun|star|horizon|bright|twilight)\b/.test(text)) {
      if (tools.some(t => t.function.name === 'sky_reader')) return call('sky_reader', { request: text });
      const time = text.match(/\b(\d{1,2}:\d{2})\b/);
      return call('website_check_sky', time ? { utc: time[1].padStart(5, '0') } : {});
    }
    if (args.overlap > 120) return reply('Choose an overlap of 0 to 120 minutes.');
    return call('website_read_relay', args);
  }
  const receipt = JSON.parse(results.at(-1).content);
  if (results.at(-1).name === 'sky_reader') return reply(receipt.text);
  if (receipt.status !== 'succeeded') return reply('I couldn’t read the replay. Try checking the plan again.');
  const data = receipt.result;
  if (!data.names) return reply(data.explanation);
  const named = data.names.filter(name => text.includes(normalize(name)));
  if (loss && results.length === 1) {
    if (named.length !== 1) return reply('Name one club to leave out of the simulation. Choose from ' + data.names.join(', ') + '.');
    return call('website_read_relay', { ...args, omit: named[0] });
  }
  if (/\b(windows?|hours?|times?|best(?:site|minutes)?|longest|single|eligible|schedule|offers?)\b/.test(text)) {
    const best = data.bestSite ? data.bestSite + ' covers the most time (' + data.bestMinutes + ' minutes).' : 'No eligible windows.';
    return reply([best, ...data.windowsUTC.map(s => s + ' UTC'), data.explanation].join('\n'));
  }
  return reply(data.explanation);
}

class GuideEngine extends Engine {
  async _compile(...args) {
    // Apply only the explicitly selected endpoint. Skip provider discovery and probes.
    this.routerOverride = this.endpoint || '';
    const compiled = await super._compile(...args);
    const { llm } = compiled;
    if (!this.endpoint) {
      llm.chat = this.publicChat || localChat;
      llm.baseUrl = this.userRouter.baseUrl = 'browser://night-relay';
    } else if (!this.byokKey) {
      llm.publisherFunded = this.userRouter.publisherFunded = true; // Keyless loopback.
    }
    return compiled;
  }
  async resolveLink(name, network) {
    return network.getLink(name);
  }
  async resolveRemote() {
    // Even a same-origin binding may only run from the planner.
    await this.onConsent();
    throw Error(plannerOnly);
  }
}

export async function initGuide(api) {
  const root = document.getElementById('guide');
  const watch = !!api.publicChat;
  const receipts = [];
  let calculation;
  attachReplay({ ...api, onResult: (kind, data) => { calculation = {kind, data}; receipts.push(data); }, getMinute: api.getMinute ?? (() => Number(document.getElementById('minute').value)) });
  root.setAttribute('aria-labelledby', 'guide-heading');
  root.innerHTML = '<div class="guide-line"><h2 id="guide-heading">Ask the guide</h2>' +
    '<small id="guide-mode"></small><button id="guide-settings" aria-controls="guide-dialog">Model settings</button></div>' +
    '<div id="guide-log" role="log" aria-label="Guide messages" tabindex="0"></div>' +
    '<div class="guide-line" id="guide-samples"><button>Why does 100% fail?</button><button>What if we lose ' + (future ? 'Tokyo' : 'Halifax') + '?</button>' +
    '<button>Compare overlaps</button><button>Explain the sky</button><button>Next fix</button></div>' +
    '<form id="guide-form" class="guide-line"><input aria-label="Ask about this replay" data-agent-check="input" maxlength="800" ' +
    'placeholder="Ask about this replay…" autocomplete="off" required><button class="primary" data-agent-check="send">Send</button></form>' +
    '<div class="guide-line" id="guide-status"><span role="status"></span><button hidden>Clear chat</button></div>' +
    '<dialog id="guide-dialog" aria-labelledby="settings-heading"><form autocomplete="off">' +
    '<div class="guide-line"><h2 id="settings-heading">Model settings</h2><button type="button" aria-label="Close">Close</button></div>' +
    '<p>Local rules use the replay in your browser. For open-ended questions, choose a trusted Chat Completions endpoint with streaming and tool support.</p>' +
    '<label>Router base URL<input id="guide-url" type="url" value="https://api.openai.com/v1" required></label>' +
    '<label>Model<input id="guide-model" value="gpt-4.1-mini" maxlength="120" required></label>' +
    '<label>API key<input type="password" data-agent-check="key" autocomplete="off" spellcheck="false"></label>' +
    '<p>Your messages, replay results and key go to the selected provider. Charges may apply. The key stays in tab memory until you switch modes or reload. Only loopback servers can omit the key. Switching clears chat.</p>' +
    '<p role="alert"></p><div class="guide-line"><button type="button" id="guide-local">Use local rules</button>' +
    '<button class="primary" data-agent-check="key-save">Save settings</button></div></form></dialog>';

  const find = selector => root.querySelector(selector);
  if (watch) {
    find('#guide-heading').textContent='Ask about the gap';
    find('#guide-samples').replaceChildren(...api.questions.map(label=>{
      const b=document.createElement('button'); b.textContent=label;return b;
    }));
    const field=find('#guide-form input');
    field.placeholder='Ask about the published runs or a site…';
    field.setAttribute('aria-label',field.placeholder);
    find('#guide-dialog p').textContent='Local rules use the published observing runs and example sites. For other questions, use a trusted streaming Chat Completions endpoint with tools.';
    find('#guide-dialog p:nth-of-type(2)').textContent='Your question, public calculations and key go to the provider you choose. Keep private locations out of chat. Charges may apply. The key stays in this tab until you switch modes or reload. Only loopback servers can omit the key.';
  }
  const log = find('#guide-log'), mode = find('#guide-mode'), status = find('[role=status]');
  const form = find('#guide-form'), input = find('#guide-form input'), clear = find('#guide-status button');
  const dialog = find('dialog'), secret = find('input[type=password]'), error = find('[role=alert]');
  const url = find('#guide-url'), model = find('#guide-model');
  let engine, busy = false, declined = false;
  function reset() {
    engine?.resetHistory();
    log.replaceChildren();
    clear.hidden = true;
    status.textContent = '';
  }
  function connect(endpoint, key = '', modelOverride = '') {
    reset();
    engine = new GuideEngine({ originUrl: new URL('./', import.meta.url).href, byokKey: key, modelOverride });
    engine.publicChat = api.publicChat;
    engine.endpoint = endpoint;
    engine.onConsent = async () => {
      declined = true;
      status.textContent = plannerOnly;
      return 'decline';
    };
    mode.textContent = endpoint ? new URL(endpoint).host + ' · ' + modelOverride : localMode;
    dialog.close();
    secret.value = '';
  }
  function focus() {
    root.scrollIntoView({ block: 'center' });
    input.focus({ preventScroll: true });
  }
  document.getElementById('ask-guide')?.addEventListener('click', focus);
  find('#guide-settings').onclick = () => {
    error.textContent = '';
    dialog.showModal();
  };
  dialog.onclose = () => { secret.value = ''; };
  find('[aria-label=Close]').onclick = () => dialog.close();
  find('#guide-local').onclick = () => {
    find('dialog form').reset();
    connect();
  };
  find('dialog form').onsubmit = event => {
    event.preventDefault();
    try {
      const router = new URL(url.value.trim());
      const local = ['127.0.0.1', 'localhost', '[::1]'].includes(router.hostname);
      const key = secret.value.trim(), name = model.value.trim();
      if (router.protocol !== 'https:' && !(local && router.protocol === 'http:') ||
          router.username || router.password || /[?#]/.test(router.href) || !name || key === 'demo' ||
          (!key && !local) || (key && (router.href.includes(key) || name.includes(key)))) throw Error();
      connect(router.href.replace(/\/+$/, ''), key, name);
    } catch {
      error.textContent = 'Check the model, key and HTTPS address. Omit credentials, queries and fragments from the URL.';
    }
  };
  clear.onclick = reset;
  function append(tag, text) {
    const line = document.createElement(tag);
    line.textContent = text;
    log.append(line);
    log.scrollTop = log.scrollHeight;
  }
  async function ask(prompt) {
    if (busy || !prompt) return;
    const key = engine.byokKey;
    if (key && prompt.includes(key)) {
      input.value = '';
      status.textContent = 'Remove the API key from your question.';
      return;
    }
    calculation = null;
    receipts.length = 0;
    busy = true;
    declined = false;
    input.value = '';
    clear.hidden = false;
    append('b', prompt);
    status.textContent = 'Checking…';
    const controls = root.querySelectorAll('button');
    controls.forEach(el => { el.disabled = true; });
    try {
      let answer = await engine.run(prompt);
      const intent = /\b(sky|star|sun|dark|horizon|altitude|relay|gap|minutes?|coverage|fail|best\w*|lose|without|tokyo|ladakh|alaska|seoul|halifax|prague|boise|rain|storm|clouds|compare|overlaps?|fix|handoffs?)\b/i;
      const fallback = engine.endpoint && !declined && (
        (!calculation && (intent.test(prompt) || (watch && api.recognizes(prompt)))) ||
        (watch && !api.verify(prompt,receipts))
      );
      if (fallback) {
        calculation = null;
        const local = new GuideEngine({originUrl: new URL('./', import.meta.url).href});
        local.publicChat = api.publicChat;
        answer = await local.run(prompt);
      }
      if (declined) answer = plannerOnly;
      else if (calculation) {
        const {kind, data} = calculation;
        if (engine.endpoint && !fallback) {
          // Render the calculator's exact result, never a model's rewritten times.
          const best = data.bestSite ? 'Longest slot · ' + data.bestSite + ' · ' + data.bestMinutes + ' min.\n' : '';
          answer = best + data.explanation;
        }
        status.textContent = (fallback ? 'Local fallback · ' : '') +
          (kind === 'vacancy' ? 'Checked against published runs' : kind === 'sky' ? 'Sky reader · Checked sky' : 'Checked replay') + ' · Read only';
      } else {
        status.textContent = engine.endpoint ? 'No calculation · Unverified' : '';
        if (engine.endpoint) answer = 'Unverified model response · ' + answer;
      }
      append('p', key ? answer.replaceAll(key, '[redacted]') : answer);
    } catch {
      status.textContent = 'Guide unavailable';
      append('p', engine.endpoint ? 'Check model settings and confirm your provider supports browser requests, streaming and tools.' :
        'The guide couldn’t load this page. Reload the page and try again.');
    } finally {
      engine.trace.events.length = 0;
      engine.trace.spans.clear();
      controls.forEach(el => { el.disabled = false; });
      busy = false;
      focus();
    }
  }
  form.onsubmit = event => { event.preventDefault(); ask(input.value.trim()); };
  find('#guide-samples').onclick = event => {
    if (event.target.matches('button')) ask(event.target.textContent);
  };
  connect();
}
