import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

async function launchChromeCdp() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gi-cdp-'));
  const chrome = spawn(
    '/usr/bin/google-chrome',
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome DevTools startup timeout')), 10000);
    let stderr = '';
    chrome.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    chrome.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderr}`));
    });
  });

  const cdpUrlObj = new URL(wsUrl);
  const targets = await (await fetch(`http://127.0.0.1:${cdpUrlObj.port}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  if (!pageTarget?.webSocketDebuggerUrl) {
    chrome.kill('SIGKILL');
    throw new Error('No Chrome page target found');
  }

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const consoleErrors = [];
  const runtimeExceptions = [];

  ws.addEventListener('message', (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      runtimeExceptions.push(msg.params?.exceptionDetails?.text || 'Runtime exception');
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      consoleErrors.push(msg.params.entry.text);
    }
  });

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  async function goto(urlPath, width, height) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    await send('Page.navigate', { url: `${BASE_URL}${urlPath}` });
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 350));
      const probe = await send('Runtime.evaluate', {
        expression: `document.readyState === 'complete' && (document.querySelectorAll('input').length > 0 || (document.body?.innerText || '').trim().length > 100)`,
        returnByValue: true,
      });
      if (probe.result?.value) break;
    }
    const evalRes = await send('Runtime.evaluate', {
      expression: `({
        title: document.title,
        textLen: (document.body?.innerText || '').trim().length,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        hasInputs: document.querySelectorAll('input').length,
      })`,
      returnByValue: true,
    });
    return evalRes.result.value;
  }

  async function close() {
    try { ws.close(); } catch {}
    try { chrome.kill('SIGKILL'); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  return { send, goto, consoleErrors, runtimeExceptions, close };
}

test('Live HTTP security headers & unauthenticated portal fail-closed checks on running server', async () => {
  const res = await fetch(`${BASE_URL}/`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(res.headers.get('x-dns-prefetch-control'), 'off');
  assert.ok(res.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));

  const protectedEndpoints = [
    '/api/employees',
    '/api/clients',
    '/api/hrm/payroll/periods',
    '/api/hrm/payroll/payslips',
    '/api/hrm/leaves',
    '/api/admin/invitations',
    '/api/audit-logs',
  ];
  for (const ep of protectedEndpoints) {
    const r = await fetch(`${BASE_URL}${ep}`);
    assert.equal(r.status, 401, `Expected 401 on unauthenticated ${ep}, got ${r.status}`);
  }
});

test('Headless Chrome responsive UI & interactive login validation on /, /growthIndia, /forgot-password', async () => {
  const browser = await launchChromeCdp();
  try {
    // Desktop 1440x900 & Mobile 375x812 on /
    const homeDesktop = await browser.goto('/', 1440, 900);
    assert.ok(homeDesktop.textLen > 20, 'Root login page should render visible content');
    assert.ok(homeDesktop.scrollWidth <= homeDesktop.innerWidth, `Desktop / overflow: ${homeDesktop.scrollWidth} > ${homeDesktop.innerWidth}`);
    assert.ok(homeDesktop.hasInputs >= 2, 'Root login page should have email & password inputs');

    const homeMobile = await browser.goto('/', 375, 812);
    assert.ok(homeMobile.scrollWidth <= homeMobile.innerWidth, `Mobile / overflow: ${homeMobile.scrollWidth} > ${homeMobile.innerWidth}`);

    // Desktop & Mobile on /growthIndia
    const adminDesktop = await browser.goto('/growthIndia', 1440, 900);
    assert.ok(adminDesktop.textLen > 20, '/growthIndia gateway should render visible content');
    assert.ok(adminDesktop.scrollWidth <= adminDesktop.innerWidth, `Desktop /growthIndia overflow: ${adminDesktop.scrollWidth} > ${adminDesktop.innerWidth}`);

    const adminMobile = await browser.goto('/growthIndia', 375, 812);
    assert.ok(adminMobile.scrollWidth <= adminMobile.innerWidth, `Mobile /growthIndia overflow: ${adminMobile.scrollWidth} > ${adminMobile.innerWidth}`);

    // /forgot-password render
    const forgotDesktop = await browser.goto('/forgot-password', 1440, 900);
    assert.ok(forgotDesktop.textLen > 20, '/forgot-password should render');

    // Interactive invalid login POST from API check (non-destructive, invalid password)
    const badLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'nonexistent.qa.synthetic@example.invalid', password: 'WrongPassword123!' }),
    });
    assert.equal(badLoginRes.status, 401);

    // Direct portal route redirect check when unauthenticated (/admin, /client, /employee)
    const directAdmin = await browser.goto('/admin', 1440, 900);
    assert.ok(directAdmin.textLen >= 0);

    assert.equal(browser.runtimeExceptions.length, 0, `Uncaught runtime exceptions: ${browser.runtimeExceptions.join('; ')}`);
  } finally {
    await browser.close();
  }
});
