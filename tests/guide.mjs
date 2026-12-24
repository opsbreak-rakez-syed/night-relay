import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const host = spawn(process.execPath, ['serve.mjs', '9431'], { windowsHide: true });
let browser;
try {
  await once(host.stdout, 'data');
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(7000);
  const errors = [], external = [];
  const url = process.env.SITE || 'http://127.0.0.1:9431/';
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', r => {
    if (r.url().includes('/clubs/') || !r.url().startsWith(url)) external.push(r.url());
  });
  await p.goto(url+'classic.html');
  const ask = async question => {
    const count = await p.locator('#guide-log p').count();
    await p.fill('[data-agent-check=input]', question);
    await p.click('[data-agent-check=send]');
    const answer = await p.locator('#guide-log p').nth(count).innerText();
    console.log(question, answer);
    return answer;
  };
  await p.waitForSelector('#guide-form');
  await p.click('#ask-guide');
  assert.ok(await p.locator('[data-agent-check=input]').evaluate(el => document.activeElement === el));
  assert.match(await ask('Why does 100% fail?'), /04:00 UTC, 15 minutes earlier/);
  assert.match(await ask('What if we lose Halifax?'), /220 minutes uncovered/);
  assert.match(await ask('Compare overlaps'), /45 min · short overlap/);
  assert.match(await ask('Explain the sky at 02:20 UTC'), /02:20 UTC .*Sun/);
  assert.match(await ask('Next fix'), /Halifax can start/);
  assert.match(await ask('Contact Halifax'), /never contacts/);
  await p.click('button[aria-label="Withdraw Halifax"]');
  assert.match(await ask('Why?'), /220 minutes uncovered/);
  await ask('<img src=x onerror=alert(1)>');
  assert.equal(await p.locator('#guide-log img').count(), 0);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(external, []);

  const secret = crypto.randomUUID();
  const target = 'https://api.openai.com/v1/chat/completions';
  const requests = [];
  await p.route(target, async route => {
    const req = route.request();
    requests.push(req);
    const chunk = { choices: [{ index: 0, delta: {content:'<svg onload=alert(1)> ' + secret}, finish_reason: 'stop' }] };
    await route.fulfill({contentType:'text/event-stream',body:'data: '+JSON.stringify(chunk)+'\n\ndata: [DONE]\n\n'});
  });
  await p.click('#guide-settings');
  await p.fill('[data-agent-check=key]', secret);
  await p.click('[data-agent-check=key-save]');
  assert.equal(await p.inputValue('[data-agent-check=key]'), '');
  assert.match(await ask('Hello'), /\[redacted\]/);
  assert.equal(await p.locator('#guide-log svg').count(), 0);
  assert.deepEqual(external, [target]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].headers().authorization, 'Bearer ' + secret);
  assert.ok(!requests[0].postData().includes(secret));
  assert.equal(requests[0].postDataJSON().stream, true);
  assert.ok(!await p.evaluate(s => JSON.stringify([localStorage, sessionStorage, document.body.innerText]).includes(s), secret));
  assert.match(await p.innerText('#guide-status'), /Unverified/);
  assert.match(await ask('Give bestSite and bestMinutes'), /Prague covers the most time \(380 minutes\)/);
  assert.match(await ask('What if we lose Halifax?'), /220 minutes uncovered/);
  assert.match(await p.innerText('#guide-status'), /Local fallback/);
  await p.reload();
  await p.waitForSelector('#guide-form');
  assert.match(await p.innerText('#guide-mode'), /Local rules/i);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  host.kill();
}
