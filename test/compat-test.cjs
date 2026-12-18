// فحص توافق: تخزين محظور، أرقام عربية، شبكة بطيئة وضغط مكرر، صيغة ES5
const { chromium } = require('/home/hatch/workspace/tools/js-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const acorn = require('/home/hatch/workspace/tools/js-tools/node_modules/acorn');
acorn.parse(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), { ecmaVersion: 5 });
console.log('PASS app.js parses as ES5');
const server = http.createServer((req, res) => {
  let f = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' });
  res.end(fs.readFileSync(p));
});
(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    try { Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('blocked'); } }); } catch (e) {}
    try { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); } catch (e) {}
    delete window.fetch; // محاكاة متصفح من غير fetch
  });
  const calls = [];
  await page.route('**/rest/v1/rpc/**', async route => {
    const fn = route.request().url().split('/rpc/')[1];
    const args = JSON.parse(route.request().postData() || '{}');
    calls.push({ fn, args });
    await new Promise(r => setTimeout(r, 1200)); // شبكة بطيئة
    let body = [];
    if (fn === 'cr_register') body = { ok: true };
    if (fn === 'cr_craftsman_home') body = { craftsman: { name: 'اختبار', trade: 'سباكة', city: 'الدقهلية', district: 'المنصورة', phone: args.p_phone, rating: 0, reviews_count: 0, done_count: 0 }, unpaid_fees: 0, unpaid_fees_total: 0, jobs: [] };
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) process.exitCode = 1; };
  await page.goto('http://localhost:' + port + '/');
  await page.waitForTimeout(1800);
  check('app ready without fetch/storage', await page.evaluate(() => window.CR_APP_READY === true));
  // تسجيل بأرقام عربية وبادئة +20 ومسافات، وضغط مكرر أثناء البطء
  await page.click('nav button[data-tab="register"]');
  await page.fill('#r-name', 'صنايعي اختبار');
  await page.fill('#r-phone', '+٢٠ ١٠١ ٢٣٤ ٥٦٧٨');
  await page.fill('#r-pin', '١٢٣٤'); await page.fill('#r-pin2', '1234');
  await page.selectOption('#r-trade', 'سباكة');
  await page.selectOption('#r-city', 'الدقهلية'); await page.waitForTimeout(200);
  await page.selectOption('#r-district', 'المنصورة');
  await page.click('#r-btn');
  await page.evaluate(() => { document.getElementById('r-btn').click(); document.getElementById('r-btn').click(); });
  await page.waitForTimeout(2000);
  const reg = calls.filter(c => c.fn === 'cr_register');
  check('arabic/+20 phone normalized', reg.length >= 1 && reg[0].args.p_phone === '01012345678' && reg[0].args.p_pin === '1234');
  check('double-click register sent once', reg.length === 1);
  check('register success shown', (await page.textContent('#r-msg')).includes('تم تسجيلك'));
  // دخول طلبات واردة بأرقام عربية
  await page.click('nav button[data-tab="inbox"]');
  await page.fill('#i-phone', '٠١٠١٢٣٤٥٦٧٨'); await page.fill('#i-pin', '١٢٣٤');
  await page.click('#i-btn'); await page.waitForTimeout(2000);
  const home = calls.filter(c => c.fn === 'cr_craftsman_home');
  check('inbox arabic digits normalized', home.length === 1 && home[0].args.p_phone === '01012345678');
  check('inbox opens + refresh button', (await page.textContent('#i-result')).includes('تحديث الطلبات'));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('no overflow 360', overflow <= 0);
  check('no page errors', errors.length === 0);
  if (errors.length) console.log(errors);
  await browser.close(); server.close();
  console.log('DONE');
})().catch(e => { console.error(e); process.exit(1); });
