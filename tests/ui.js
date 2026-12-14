/*
 * 介面測試：用真的 Chrome 操作開發版和單檔版。
 *   npm ci && npm run build && npm run test:ui
 * 找不到 Chrome 時，用環境變數 CHROME 指定執行檔。
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer-core');

const root = path.join(__dirname, '..');
const chrome = [
  process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(p => p && fs.existsSync(p));
if (!chrome) throw new Error('找不到 Chrome，請用環境變數 CHROME 指定執行檔');

async function run(browser, file) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(`對外連線 ${r.url()}`); });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(pathToFileURL(path.join(root, file)).href);

  const model = () => page.evaluate(() => JSON.parse(JSON.stringify(FSM.store.m)));
  const text = s => page.$eval(s, e => e.textContent);
  const mid = s => page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, s);
  const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 5 }); await page.mouse.up(); };
  const load = async id => { await page.click('#open-examples'); await page.click(`[data-ex=${id}]`); };
  const simState = s => page.waitForFunction(x => document.querySelector('#sim-state').textContent.startsWith(x), { timeout: 5000 }, s);
  const step = async (name, fn) => { try { await fn(); } catch (e) { e.message = `${file}｜${name}：${e.message}`; throw e; } };

  await step('拖曳連線、跳到自己、只點圓點不新增', async () => {
    await load('led_toggle');
    await drag(await mid('[data-hd="0"] .knob'), await mid('[data-node="1"] .box'));
    assert.equal((await model()).states[0].trans.length, 2);
    await drag(await mid('[data-hd="0"] .knob'), await mid('[data-node="0"] .box'));
    assert.equal((await model()).states[0].trans[2].to, 0);
    await page.mouse.click(...await mid('[data-hd="0"] .knob'));
    assert.equal((await model()).states[0].trans.length, 3);
  });
  await step('移動方塊、改名、復原與重做', async () => {
    const x = (await model()).states[1].x, c = await mid('[data-node="1"] .box');
    await drag(c, [c[0] + 60, c[1] + 40]);
    assert.ok((await model()).states[1].x > x);
    await page.click('[data-name]', { count: 3 });
    await page.keyboard.type('hello');
    assert.equal((await model()).states[1].name, 'hello');
    await page.click('#undo');
    assert.equal((await model()).states[1].name, '開燈');
    await page.click('#redo');
    assert.equal((await model()).states[1].name, 'hello');
  });
  await step('點標籤選跳轉、改成停留秒數', async () => {
    await page.mouse.click(...await mid('[data-edge="0:1"]'));
    assert.equal(await page.$eval('.card.hit', e => e.dataset.card), '1');
    await page.select('[data-sc="t:1"][data-f=k]', 't');
    await page.click('[data-sc="t:1"][data-f=sec]', { count: 3 });
    await page.keyboard.type('2.5');
    assert.match(await text('#code'), /t >= 250/);
  });
  await step('新增、刪除狀態', async () => {
    await page.click('#addst');
    assert.equal((await model()).states.length, 3);
    await page.click('[data-delst]');
    assert.equal((await model()).states.length, 2);
    await page.evaluate(() => document.querySelector('[data-node="1"]').focus());
    await page.keyboard.press('Delete');
    assert.equal((await model()).states.length, 1);
  });
  await step('模擬：滑鼠、鍵盤、快速點擊、離開再回來', async () => {
    await load('led_toggle');
    await page.click('#itab-sim');
    await simState('S0');
    const pb = await mid('[data-pb="0"]');
    await page.mouse.move(...pb); await page.mouse.down();
    await simState('S1');
    await page.waitForSelector('[data-bulb="0"].on');
    assert.equal(await page.$eval('.node.live', e => e.dataset.node), '1');
    await page.mouse.up();
    await page.evaluate(() => {                       // 同一個畫面內按下又放開，也要算一次
      const b = document.querySelector('[data-pb="0"]'), o = { key: ' ', bubbles: true, cancelable: true };
      b.dispatchEvent(new KeyboardEvent('keydown', o)); b.dispatchEvent(new KeyboardEvent('keyup', o));
    });
    await simState('S0');
    await page.keyboard.press('1');
    await simState('S1');
    await page.click('#itab-global');
    assert.equal(await page.$('.node.live'), null);
    await page.click('#itab-sim');
    await simState('S1');
    assert.equal((await page.$$('#sim-log li')).length, 3);
    await page.keyboard.press('4');                   // PB3 = reset
    await simState('S0');
  });
  await step('模擬：開關、時間、暫停與單步、設計改變時重新上電', async () => {
    await load('two_way_traffic');
    await page.click('#itab-sim');
    await simState('S0');
    await page.click('[data-sw="0"]');
    await simState('S1');
    await page.select('#sim-speed', '5');
    await page.keyboard.press('1');
    await simState('S2');
    await simState('S1');                             // 停留 1 秒後自己回來
    await page.click('#sim-run');
    const t = await text('#sim-t');
    await page.click('#sim-step');
    assert.notEqual(await text('#sim-t'), t);
    await page.click('#sim-run');
    await page.click('#undo');
    await simState('S0');
  });
  await step('波形與 testbench', async () => {
    await load('stopwatch');
    await page.click('[data-out=wave]');
    assert.ok(await page.$('#wave-empty:not([hidden])'));
    await page.click('#wave-start');
    await page.waitForSelector('#wave:not([hidden])');
    await page.keyboard.press('1');
    await simState('S1');
    await page.click('#sim-run');
    const painted = await page.$eval('#wave', c => new Set(new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer)).size);
    assert.ok(painted > 10, '波形是空白的');
    const r = await page.$eval('#wave', e => { const b = e.getBoundingClientRect(); return [b.x, b.y]; });
    await page.click('#wave-fit');
    await page.mouse.click(r[0] + 85, r[1] + 40);
    await page.mouse.move(r[0] + 100, r[1] + 40);
    assert.match(await text('#wave-info'), /游標.*和基準線相差/);
    await page.click('[data-out=tb]');
    assert.match(await text('#code'), /pb\[0\] = 1;[\s\S]*check\(4'd1/);
    await page.click('[data-out=top]');
    await page.click('#sim-run');
  });
  await step('模擬：停不下來的設計會提醒', async () => {
    await page.evaluate(() => { FSM.store.replace({ states: [{ trans: [{ cond: [], to: 1 }] }, { trans: [{ cond: [], to: 0 }] }] }); });
    await page.waitForSelector('#sim-busy:not([hidden])', { timeout: 5000 });
  });
  await step('匯入：壞掉的 JSON 與帶有 HTML 的 JSON', async () => {
    await page.click('#open-file');
    await page.$eval('#json', e => { e.value = '{bad'; });
    await page.click('#jload');
    assert.match(await text('#jmsg'), /不是正確的 JSON/);
    await page.evaluate(() => {
      const x = '<img src=x onerror=window.pwned=1>';
      document.querySelector('#json').value = JSON.stringify({ title: x, note: x, states: [{ name: x, x: `"/>${x}`, trans: [] }] });
    });
    await page.click('#jload');
    assert.equal((await page.$$('img, image')).length, 0);
    assert.equal(await page.evaluate(() => window.pwned), undefined);
  });
  await step('全域設定、重新整理後還在', async () => {
    await page.click('#itab-global');
    await page.click('[data-addp]');
    await page.type('[data-pnote="0"]', '緊急');
    const before = await model();
    assert.equal(before.priority[0].note, '緊急');
    await page.reload();
    assert.deepEqual(await model(), before);
  });
  await step('手機寬度不會左右捲動', async () => {
    await page.setViewport({ width: 375, height: 800, isMobile: true, hasTouch: true });
    await page.click('#itab-sim');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  });
  assert.deepEqual(errors, []);
  console.log(`ok   ${file}`);
  await ctx.close();
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: process.env.CI ? ['--no-sandbox'] : [] });
  try { for (const f of ['index.html', 'dist/fsm_editor.html']) await run(browser, f); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
