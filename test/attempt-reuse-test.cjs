// اختبار معزول: الفرق بين إعادة نفس الطلب وطلب جديد مختلف
// قاعدة وهمية بتحاكي sql/07 (مقارنة كل البيانات) — مفيش أي كتابة على المنصة المنشورة
const { chromium } = require('/home/hatch/workspace/tools/js-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json' };
const server = http.createServer((req,res)=>{
  let f = req.url.split('?')[0]; if (f === '/') f = '/index.html';
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type': types[path.extname(p)]||'text/plain'});
  res.end(fs.readFileSync(p));
});
const craftsman = { id:'c1', name:'أحمد السباك', trade:'سباكة', city:'الدقهلية', district:'المنصورة',
  years:10, rating:5, reviews_count:1, done_count:1, price_from:150, bio:'', suspended:false, phone:'01012345678' };
const jobs = []; let createCalls = 0, hangCreate = true;
function rpc(fn, a) {
  if (fn==='cr_search') return [craftsman];
  if (fn==='cr_profile') return { craftsman, reviews: [] };
  if (fn==='cr_create_job') { createCalls++;
    const ex = jobs.find(j=>j.attempt===a.p_attempt_id);
    if (ex) { // sql/07: نفس المعرّف يرجع الأصلي بس لو كل البيانات زي ما هي
      if (ex.craftsman_id!==a.p_craftsman_id || ex.client_phone!==a.p_client_phone ||
          ex.client_name!==(a.p_client_name||'').trim() || ex.description!==(a.p_description||'').trim())
        return {error:'attempt_mismatch'};
      return {ok:true, order_no:ex.order_no, duplicate:true, craftsman_name:craftsman.name, craftsman_phone:craftsman.phone};
    }
    const j = { order_no: jobs.length+1, attempt:a.p_attempt_id, craftsman_id:a.p_craftsman_id,
      client_name:a.p_client_name, client_phone:a.p_client_phone, description:a.p_description,
      status:'new', amount:null, fee:0 };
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
  if (fn==='cr_close_job') { const j = jobs.find(x=>x.order_no===a.p_order_no);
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
      const out = rpc(fn,args);
      if (fn==='cr_create_job' && hangCreate) return; // الحفظ تم والرد ما وصلش
      await route.fulfill({contentType:'application/json', body: JSON.stringify(out)});
    });
  }
  async function openProfile(page) {
    await page.click('#s-btn'); await page.waitForTimeout(500);
    await page.click('.craftsman'); await page.waitForTimeout(500);
    await page.click('#req-open');
  }

  // ===== طلب أول، قفل الصفحة قبل التأكيد =====
  const ctx = await browser.newContext({ viewport:{width:390,height:844} });
  let page = await ctx.newPage(); await routeRpc(page);
  await page.goto('http://localhost:'+port+'/'); await page.waitForTimeout(700);
  await openProfile(page);
  await page.fill('#req-name','محمود العميل'); await page.fill('#req-phone','01112345678');
  await page.fill('#req-desc','حنفية المطبخ بتنقط');
  await page.click('#req-send'); await page.waitForTimeout(800);
  check('first job saved once', jobs.length===1 && jobs[0].order_no===1);
  await page.close();
  hangCreate = false;

  // ===== الرجوع وكتابة شغلانة مختلفة لنفس الصنايعي وبنفس الموبايل =====
  page = await ctx.newPage(); await routeRpc(page);
  await page.goto('http://localhost:'+port+'/'); await page.waitForTimeout(700);
  check('pending check shown on return', await page.isVisible('#pending-check-btn'));
  await openProfile(page);
  await page.fill('#req-name','محمود العميل'); await page.fill('#req-phone','01112345678');
  await page.fill('#req-desc','سخان الحمام عطلان وعاوز تصليح');
  const callsBefore = createCalls;
  await page.click('#req-send'); await page.waitForTimeout(600);
  const msg = await page.textContent('#req-msg');
  const doneHtml = await page.innerHTML('#req-done');
  check('different job NOT sent before pending check', createCalls===callsBefore && jobs.length===1);
  check('old order number NOT shown as confirmation', doneHtml.indexOf('طلبك اتسجل')<0);
  check('told to check pending first', msg.includes('تحقق من الطلب المعلّق'));

  // التحقق من المعلّق: نفس الرقم الأصلي، من غير طلب جديد
  await page.click('#pending-check-btn'); await page.waitForTimeout(600);
  const done = await page.textContent('#pending-check-done');
  check('pending check returns original order 1', done.includes('طلبك اتسجل برقم') && done.includes('1'));
  check('still one job after check', jobs.length===1);

  // الإرسال الصريح للشغلانة الجديدة: معرّف جديد ورقم جديد
  await page.click('#req-send'); await page.waitForTimeout(800);
  const done2 = await page.textContent('#req-done');
  check('new job saved with new order number 2', jobs.length===2 && jobs[1].order_no===2 &&
    jobs[1].description.includes('سخان') && done2.includes('2'));
  check('new attempt id differs from old', jobs[0].attempt !== jobs[1].attempt);

  // ===== إعادة نفس الطلب بنفس البيانات: نفس الرقم من غير تكرار (مستوى السيرفر) =====
  const retry = rpc('cr_create_job', { p_craftsman_id:'c1', p_client_name:'محمود العميل',
    p_client_phone:'01112345678', p_description:'سخان الحمام عطلان وعاوز تصليح', p_attempt_id:jobs[1].attempt });
  check('same attempt+same data returns same order', retry.order_no===2 && retry.duplicate===true && jobs.length===2);
  const diff = rpc('cr_create_job', { p_craftsman_id:'c1', p_client_name:'محمود العميل',
    p_client_phone:'01112345678', p_description:'شغلانة تالتة مختلفة', p_attempt_id:jobs[1].attempt });
  check('same attempt+different data = mismatch, no save', diff.error==='attempt_mismatch' && jobs.length===2);

  // ===== إعادة الإغلاق: الرسم مرة واحدة =====
  await page.click('nav button[data-tab="my"]');
  await page.fill('#m-order','2'); await page.fill('#m-phone','01112345678');
  await page.click('#m-btn'); await page.waitForTimeout(500);
  await page.fill('#m-amount','500'); await page.click('#m-done'); await page.waitForTimeout(700);
  const again = rpc('cr_close_job', {p_order_no:2, p_phone:'01112345678', p_outcome:'done', p_amount:999});
  check('re-close: amount+fee once', jobs[1].amount===500 && jobs[1].fee===30 && again.amount===500);

  await ctx.close(); await browser.close(); server.close();
  console.log(process.exitCode ? 'RESULT: FAIL' : 'RESULT: ALL PASS');
})().catch(e=>{ console.error(e); process.exit(1); });
