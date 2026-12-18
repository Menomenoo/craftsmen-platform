// اختبار نقطتين أمين: طلب معلّق بعد قفل الصفحة + حارس حلقة من غير تخزين
const { chromium } = require('/home/hatch/workspace/tools/js-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const V1 = (indexHtml.match(/CR_VERSION="([^"]+)"/) || [])[1];
const V2 = '299901010000';
let servedVersion = V1, versionJson = V1;
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json' };
const server = http.createServer((req,res)=>{
  let f = req.url.split('?')[0]; if (f === '/') f = '/index.html';
  if (f === '/version.json') { res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    return res.end(JSON.stringify({version: versionJson})); }
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(p);
  if (f === '/index.html') body = Buffer.from(body.toString().split(V1).join(servedVersion));
  res.writeHead(200, {'Content-Type': types[path.extname(p)]||'text/plain'});
  res.end(body);
});
// قاعدة اختبار: صنايعي واحد، طلبات بتتسجل بمعرّف المحاولة
const craftsman = { id:'c1', name:'أحمد السباك', trade:'سباكة', city:'الدقهلية', district:'المنصورة',
  years:10, rating:5, reviews_count:1, done_count:1, price_from:150, bio:'', suspended:false, phone:'01012345678' };
const jobs = []; let createCalls = 0, closeCalls = 0, hangCreate = true;
function rpc(fn, a) {
  if (fn==='cr_search') return [craftsman];
  if (fn==='cr_profile') return { craftsman, reviews: [] };
  if (fn==='cr_create_job') { createCalls++;
    const ex = jobs.find(j=>j.attempt===a.p_attempt_id);
    if (ex) {
      if (ex.client_phone!==a.p_client_phone) return {error:'attempt_mismatch'};
      return {ok:true, order_no:ex.order_no, duplicate:true, craftsman_name:craftsman.name, craftsman_phone:craftsman.phone};
    }
    const j = { order_no: jobs.length+1, attempt:a.p_attempt_id, client_name:a.p_client_name,
      client_phone:a.p_client_phone, description:a.p_description, status:'new', amount:null, fee:0 };
    jobs.push(j);
    return {ok:true, order_no:j.order_no, craftsman_name:craftsman.name, craftsman_phone:craftsman.phone};
  }
  if (fn==='cr_attempt_status') {
    const j = jobs.find(x=>x.attempt===a.p_attempt_id);
    if (!j) return {error:'not_found'};
    return {ok:true, order_no:j.order_no, status:j.status, craftsman_name:craftsman.name, craftsman_phone:craftsman.phone};
  }
  if (fn==='cr_my_job') { const j = jobs.find(x=>x.order_no===a.p_order_no);
    return {...j, craftsman_name:craftsman.name, craftsman_trade:'سباكة', craftsman_phone:craftsman.phone,
      created_at:new Date().toISOString(), stale:false, has_review:false, complaint_status:null}; }
  if (fn==='cr_close_job') { closeCalls++; const j = jobs.find(x=>x.order_no===a.p_order_no);
    if (j.status==='new') { j.status=a.p_outcome; j.amount=a.p_amount; j.fee=30; }
    return {ok:true, order_no:j.order_no, status:j.status, amount:j.amount, fee:j.fee}; }
  return {error:'unknown'};
}
(async()=>{
  await new Promise(r=>server.listen(0,r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args:['--no-sandbox'] });
  const check=(n,c)=>{ console.log((c?'PASS':'FAIL')+' '+n); if(!c) process.exitCode=1; };
  async function routeRpc(page) {
    await page.route('**/rest/v1/rpc/**', async route=>{
      const fn = route.request().url().split('/rpc/')[1];
      const args = JSON.parse(route.request().postData()||'{}');
      const out = rpc(fn,args); // الحفظ بيتم على السيرفر
      if (fn==='cr_create_job' && hangCreate) return; // الرد ما يوصلش أبداً (الصفحة هتتقفل)
      await route.fulfill({contentType:'application/json', body: JSON.stringify(out)});
    });
  }

  // ===== 1) قفل الصفحة بعد الإرسال وقبل التأكيد =====
  const ctx = await browser.newContext({ viewport:{width:390,height:844} });
  let page = await ctx.newPage(); await routeRpc(page);
  await page.goto('http://localhost:'+port+'/'); await page.waitForTimeout(700);
  await page.click('#s-btn'); await page.waitForTimeout(500);
  await page.click('.craftsman'); await page.waitForTimeout(500);
  await page.click('#req-open');
  await page.fill('#req-name','محمود العميل'); await page.fill('#req-phone','01112345678');
  await page.fill('#req-desc','حنفية المطبخ بتنقط');
  await page.click('#req-send'); await page.waitForTimeout(800);
  const stored = await page.evaluate(()=>localStorage.getItem('cr_pending_attempt'));
  check('attempt id persisted before confirmation', !!stored && stored.length>=32);
  check('stored value has no name/phone/description',
    stored.indexOf('محمود')<0 && stored.indexOf('01112345678')<0 && stored.indexOf('حنفية')<0);
  check('job saved once on server', jobs.length===1);
  await page.close(); // العميل قفل الصفحة قبل ما يعرف النتيجة

  hangCreate = false;
  page = await ctx.newPage(); await routeRpc(page);
  await page.goto('http://localhost:'+port+'/'); await page.waitForTimeout(700);
  check('pending check shown on return', await page.isVisible('#pending-check-btn'));
  const callsBefore = createCalls;
  await page.click('#pending-check-btn'); await page.waitForTimeout(600);
  const done = await page.textContent('#pending-check-done');
  check('same order number shown', done.includes('طلبك اتسجل برقم') && done.includes('1'));
  check('no new job sent during check', createCalls===callsBefore && jobs.length===1);
  check('pending cleared after confirmation',
    await page.evaluate(()=>localStorage.getItem('cr_pending_attempt'))===null);

  // إعادة إغلاق نفس الطلب: الرسم مرة واحدة
  await page.click('nav button[data-tab="my"]');
  await page.fill('#m-order','1'); await page.fill('#m-phone','01112345678');
  await page.click('#m-btn'); await page.waitForTimeout(500);
  await page.fill('#m-amount','500'); await page.click('#m-done'); await page.waitForTimeout(700);
  const again = rpc('cr_close_job', {p_order_no:1, p_phone:'01112345678', p_outcome:'done', p_amount:999});
  check('re-close: amount+fee once', jobs[0].amount===500 && jobs[0].fee===30 && again.amount===500);
  await ctx.close();

  // ===== 1ب) محاولة ما اتسجلتش: لا إرسال تلقائي =====
  const ctxB = await browser.newContext({ viewport:{width:390,height:844} });
  const pB = await ctxB.newPage(); await routeRpc(pB);
  await pB.goto('http://localhost:'+port+'/'); await pB.waitForTimeout(500);
  await pB.evaluate(()=>localStorage.setItem('cr_pending_attempt','00000000-0000-4000-8000-000000000099'));
  await pB.reload(); await pB.waitForTimeout(700);
  const callsB = createCalls;
  await pB.click('#pending-check-btn'); await pB.waitForTimeout(600);
  const msgB = await pB.textContent('#pending-check-msg');
  check('not saved: told plainly, nothing auto-sent',
    msgB.includes('ما اتسجلش') && createCalls===callsB && jobs.length===1);
  await ctxB.close();

  // ===== 2) تخزين مقفول + صفحة قديمة من الكاش: لا حلقة =====
  const ctx2 = await browser.newContext({ viewport:{width:390,height:844} });
  await ctx2.addInitScript(()=>{
    const boom = ()=>{ throw new Error('storage blocked'); };
    try { Object.defineProperty(window,'localStorage',{get:boom}); } catch(e){}
    try { Object.defineProperty(window,'sessionStorage',{get:boom}); } catch(e){}
  });
  const p2 = await ctx2.newPage();
  let navs2 = 0; p2.on('framenavigated', f=>{ if(f===p2.mainFrame()) navs2++; });
  await p2.route('**/rest/v1/rpc/**', route=>route.fulfill({contentType:'application/json', body:'[]'}));
  servedVersion = V1; versionJson = V1;
  await p2.goto('http://localhost:'+port+'/'); await p2.waitForTimeout(700);
  const n0 = navs2;
  versionJson = V2; // فيه نسخة جديدة بس السيرفر/الكاش بيرجع القديمة
  await p2.evaluate(()=>window.CR_CHECK_UPDATE());
  await p2.waitForTimeout(2500);
  check('storage blocked: one update attempt', navs2===n0+1);
  check('stuck message + manual button shown',
    await p2.isVisible('#update-reload-btn') &&
    (await p2.textContent('#update-banner')).includes('حدّث الصفحة'));
  await p2.evaluate(()=>window.CR_CHECK_UPDATE());
  await p2.waitForTimeout(2500);
  check('storage blocked: no repeated reload', navs2===n0+1);
  // الشريط ما يغطيش خانة الموبايل ولا زر الإرسال
  await p2.click('nav button[data-tab="my"]'); await p2.waitForTimeout(300);
  const overlap = await p2.evaluate(()=>{
    const b=document.getElementById('update-banner').getBoundingClientRect();
    const ph=document.getElementById('m-phone').getBoundingClientRect();
    const btn=document.getElementById('m-btn').getBoundingClientRect();
    const hit=(x)=>!(b.bottom<=x.top||b.top>=x.bottom||b.right<=x.left||b.left>=x.right);
    return hit(ph)||hit(btn);
  });
  check('banner covers neither phone field nor submit', overlap===false);
  await ctx2.close();
  await browser.close(); server.close();
  console.log(process.exitCode ? 'RESULT: FAIL' : 'RESULT: ALL PASS');
})().catch(e=>{ console.error(e); process.exit(1); });
