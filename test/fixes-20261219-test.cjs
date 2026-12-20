// إصلاحات 2026-12-19: بحث الإدارة، رسالة التقييم/الشكوى، إشعار التأكيد، ترتيب الملف — معزول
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
const A = { id:'cA', name:'أحمد السباك', trade:'سباكة', city:'الدقهلية', district:'المنصورة',
  years:10, rating:5, reviews_count:1, done_count:1, price_from:150, bio:'', suspended:false };
const B = { id:'cB', name:'محمود الكهربائي', trade:'كهرباء', city:'الدقهلية', district:'المنصورة',
  years:8, rating:5, reviews_count:1, done_count:1, price_from:200, bio:'', suspended:false };
let reviewed = false, complained = false;
function rpc(fn, a) {
  if (fn==='cr_search') return [A, B];
  if (fn==='cr_profile') return { craftsman: a.p_id==='cA'?A:B, reviews: [] };
  if (fn==='cr_attempt_status') return { ok:true, order_no:7, status:'new', craftsman_id:'cA',
    craftsman_name:A.name, craftsman_phone:'01011111111' };
  if (fn==='cr_my_job') return { order_no:7, status:'done', stale:false, description:'حنفية',
    amount:300, created_at:'2026-12-19T10:00:00Z', craftsman_name:A.name, craftsman_trade:A.trade,
    craftsman_phone:'01011111111', has_review:reviewed,
    complaint_status: complained ? 'pending' : null };
  if (fn==='cr_review') { reviewed = true; return { ok:true }; }
  if (fn==='cr_complaint') { complained = true; return { ok:true }; }
  if (fn==='cr_admin_overview') return {
    craftsmen_count:2, jobs_count:2, jobs_new:2, jobs_done:0, jobs_cancelled:0, jobs_stale:0,
    fees_unpaid_total:0, complaints_pending:0, complaints:[], reviews:[], craftsmen:[],
    jobs:[
      { order_no:7, status:'new', stale:false, client_name:'سارة العميلة', client_phone:'01111111111',
        craftsman_name:A.name, craftsman_trade:A.trade, description:'حنفية', amount:null,
        fee_paid:false, created_at:'2026-12-19T10:00:00Z' },
      { order_no:8, status:'new', stale:false, client_name:'عمر العميل', client_phone:'01222222222',
        craftsman_name:B.name, craftsman_trade:B.trade, description:'لمبة', amount:null,
        fee_paid:false, created_at:'2026-12-19T11:00:00Z' } ] };
  return { error:'unknown' };
}
(async()=>{
  await new Promise(r=>server.listen(0,r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath:'/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args:['--no-sandbox'] });
  const check=(n,c)=>{ console.log((c?'PASS':'FAIL')+' '+n); if(!c) process.exitCode=1; };
  const ctx = await browser.newContext({ viewport:{width:390,height:844} });
  const page = await ctx.newPage();
  await page.route('**/rest/v1/rpc/**', async route=>{
    const fn = route.request().url().split('/rpc/')[1];
    const args = JSON.parse(route.request().postData()||'{}');
    await route.fulfill({ contentType:'application/json', body:JSON.stringify(rpc(fn,args)) });
  });
  await page.goto('http://localhost:'+port+'/'); await page.waitForTimeout(500);
  await page.evaluate(()=>localStorage.setItem('cr_pending_attempt','attempt-A-1'));
  await page.reload(); await page.waitForTimeout(700);
  await page.click('#pending-check-btn'); await page.waitForTimeout(500);
  // 3+4: افتح ملف (أ) من غير فتح الفورم — الإشعار والزر المقفول باينين، والملف فوق النتائج
  await page.click('#s-btn'); await page.waitForTimeout(500);
  await page.click('.craftsman[data-id="cA"]'); await page.waitForTimeout(500);
  check('verified notice visible without opening form',
    await page.isVisible('#req-done') && (await page.textContent('#req-done')).includes('مسجّل بالفعل برقم'));
  check('locked send button visible without opening form',
    await page.isVisible('#req-send') && await page.isDisabled('#req-send'));
  const pos = await page.evaluate(()=>({
    profile: document.getElementById('profile').getBoundingClientRect().top + window.scrollY,
    results: document.getElementById('s-results').getBoundingClientRect().top + window.scrollY }));
  check('profile above results on mobile', pos.profile < pos.results);
  // 2: رسالة التقييم تفضل بعد إعادة البناء
  await page.evaluate(()=>goTab('my'));
  await page.fill('#m-order','7'); await page.fill('#m-phone','01111111111');
  await page.click('#m-btn'); await page.waitForTimeout(600);
  await page.click('#m-stars .starbtn[data-n="5"]');
  await page.click('#m-review'); await page.waitForTimeout(800);
  check('rating confirmation survives rebuild',
    (await page.textContent('#m-action-msg')).includes('تقييمك اتسجل'));
  // 2: رسالة الشكوى تفضل بعد إعادة البناء
  await page.fill('#m-complaint','الشغل اتأخر يومين');
  await page.click('#m-complain'); await page.waitForTimeout(800);
  check('complaint confirmation survives rebuild',
    (await page.textContent('#m-action-msg')).includes('شكواك وصلت'));
  // 1: بحث الإدارة بالاسم يرجع طلب واحد بس، وبالموبايل يشتغل
  await page.evaluate(()=>{ goTab('admin'); loadAdmin(); }); await page.waitForTimeout(600);
  await page.fill('#adm-search','سارة'); await page.waitForTimeout(300);
  let jobsText = await page.textContent('#adm-jobs');
  check('admin search by name returns only matching job',
    jobsText.includes('سارة') && !jobsText.includes('عمر'));
  await page.fill('#adm-search','0122222'); await page.waitForTimeout(300);
  jobsText = await page.textContent('#adm-jobs');
  check('admin search by phone still works',
    jobsText.includes('عمر') && !jobsText.includes('سارة'));
  await browser.close(); server.close();
})().catch(e=>{ console.error(e); process.exit(1); });
