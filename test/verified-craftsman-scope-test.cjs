// تأكيد الطلب القديم مربوط بصنايعيه: ملف صنايعي تاني يفتح نموذج عادي — معزول تماماً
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
  years:10, rating:5, reviews_count:1, done_count:1, price_from:150, bio:'', suspended:false, phone:'01011111111' };
const B = { id:'cB', name:'محمود الكهربائي', trade:'كهرباء', city:'الدقهلية', district:'المنصورة',
  years:8, rating:5, reviews_count:1, done_count:1, price_from:200, bio:'', suspended:false, phone:'01022222222' };
const byId = { cA:A, cB:B };
const jobs = [{ order_no:7, attempt:'attempt-A-1', craftsman_id:'cA', description:'حنفية بتنقط', status:'new' }];
let createCalls = 0;
function rpc(fn, a) {
  if (fn==='cr_search') return [A, B];
  if (fn==='cr_profile') return { craftsman: byId[a.p_id], reviews: [] };
  if (fn==='cr_attempt_status') { const j = jobs.find(x=>x.attempt===a.p_attempt_id);
    return j ? {ok:true, order_no:j.order_no, status:j.status, craftsman_id:j.craftsman_id,
                craftsman_name:byId[j.craftsman_id].name, craftsman_phone:byId[j.craftsman_id].phone}
             : {error:'not_found'}; }
  if (fn==='cr_create_job') { createCalls++;
    const ex = jobs.find(j=>j.attempt===a.p_attempt_id);
    const c = byId[a.p_craftsman_id];
    if (ex) return {ok:true, order_no:ex.order_no, duplicate:true, craftsman_name:c.name, craftsman_phone:c.phone};
    const j = { order_no: jobs.length+7, attempt:a.p_attempt_id, craftsman_id:a.p_craftsman_id,
      description:a.p_description, status:'new' };
    jobs.push(j);
    return {ok:true, order_no:j.order_no, craftsman_name:c.name, craftsman_phone:c.phone};
  }
  return {error:'unknown'};
}
(async()=>{
  await new Promise(r=>server.listen(0,r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args:['--no-sandbox'] });
  const check=(n,c)=>{ console.log((c?'PASS':'FAIL')+' '+n); if(!c) process.exitCode=1; };
  const ctx = await browser.newContext({ viewport:{width:390,height:844} });
  const page = await ctx.newPage();
  await page.route('**/rest/v1/rpc/**', async route=>{
    const fn = route.request().url().split('/rpc/')[1];
    const args = JSON.parse(route.request().postData()||'{}');
    await route.fulfill({contentType:'application/json', body: JSON.stringify(rpc(fn,args))});
  });
  await page.goto('http://localhost:'+port+'/'); await page.waitForTimeout(500);
  await page.evaluate(()=>localStorage.setItem('cr_pending_attempt','attempt-A-1'));
  await page.reload(); await page.waitForTimeout(700);
  // تحقق من طلب (أ)
  await page.click('#pending-check-btn'); await page.waitForTimeout(600);
  check('verify A: confirmation with order 7 shown',
    (await page.textContent('#pending-check-done')).includes('مسجّل بالفعل برقم') &&
    (await page.textContent('#pending-check-done')).includes('7'));
  // افتح ملف (أ): القفل والرسالة موجودين (حماية التكرار)
  await page.click('#s-btn'); await page.waitForTimeout(500);
  await page.click('.craftsman[data-id="cA"]'); await page.waitForTimeout(500);
  await page.click('#req-open'); await page.waitForTimeout(200);
  check('profile A: submit locked, old order shown',
    await page.isDisabled('#req-send') && (await page.textContent('#req-done')).includes('7'));
  await page.evaluate(()=>{ const b=document.getElementById('req-send'); b.disabled=false; b.click(); });
  await page.waitForTimeout(400);
  check('profile A: forced send makes no duplicate', jobs.length===1 && createCalls===0 && await page.isDisabled('#req-send'));
  // افتح ملف (ب): نموذج عادي
  await page.click('.craftsman[data-id="cB"]'); await page.waitForTimeout(500);
  await page.click('#req-open'); await page.waitForTimeout(200);
  const profileText = await page.textContent('#profile');
  check('profile B: submit enabled', !(await page.isDisabled('#req-send')));
  check('profile B: no already-registered message or old order in form',
    !profileText.includes('مسجّل بالفعل') && (await page.textContent('#req-done')).trim()==='');
  check('profile B: no old craftsman contact in form', !profileText.includes(A.phone));
  check('profile B: pending confirmation box hidden',
    !(await page.isVisible('#pending-check')));
  // ابعت طلب جديد لـ(ب): رقم مختلف
  await page.fill('#req-name','محمود العميل'); await page.fill('#req-phone','01112345678');
  await page.fill('#req-desc','لمبة الصالة مش شغالة');
  await page.click('#req-send'); await page.waitForTimeout(700);
  check('profile B: new job saved for B with different number',
    jobs.length===2 && jobs[1].craftsman_id==='cB' && jobs[1].order_no!==7 &&
    (await page.textContent('#req-done')).includes(String(jobs[1].order_no)) &&
    (await page.textContent('#req-done')).includes(B.phone));
  // ارجع لـ(أ): حماية الطلب الأصلي لسه شغالة
  await page.click('.craftsman[data-id="cA"]'); await page.waitForTimeout(500);
  await page.click('#req-open'); await page.waitForTimeout(200);
  check('back to A: original lock still on', await page.isDisabled('#req-send') &&
    (await page.textContent('#req-done')).includes('7'));
  await ctx.close(); await browser.close(); server.close();
  console.log(process.exitCode ? 'RESULT: FAIL' : 'RESULT: ALL PASS');
})().catch(e=>{ console.error(e); process.exit(1); });
