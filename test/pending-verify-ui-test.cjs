// بعد نجاح التحقق: لا إعادة إرسال لنفس الطلب، و«ابدأ طلب جديد» برقم مختلف — معزول تماماً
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
const jobs = [{ order_no:1, attempt:'attempt-pending-1', client_name:'محمود العميل',
  client_phone:'01112345678', description:'حنفية المطبخ بتنقط', status:'new' }];
let createCalls = 0, failStatus = false;
function rpc(fn, a) {
  if (fn==='cr_search') return [craftsman];
  if (fn==='cr_profile') return { craftsman, reviews: [] };
  if (fn==='cr_attempt_status') { const j = jobs.find(x=>x.attempt===a.p_attempt_id);
    return j ? {ok:true, order_no:j.order_no, status:j.status, craftsman_name:craftsman.name, craftsman_phone:craftsman.phone}
             : {error:'not_found'}; }
  if (fn==='cr_create_job') { createCalls++;
    const ex = jobs.find(j=>j.attempt===a.p_attempt_id);
    if (ex) return {ok:true, order_no:ex.order_no, duplicate:true, craftsman_name:craftsman.name, craftsman_phone:craftsman.phone};
    const j = { order_no: jobs.length+1, attempt:a.p_attempt_id, client_name:a.p_client_name,
      client_phone:a.p_client_phone, description:a.p_description, status:'new' };
    jobs.push(j);
    return {ok:true, order_no:j.order_no, craftsman_name:craftsman.name, craftsman_phone:craftsman.phone};
  }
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
      if (fn==='cr_attempt_status' && failStatus) return route.abort();
      const args = JSON.parse(route.request().postData()||'{}');
      await route.fulfill({contentType:'application/json', body: JSON.stringify(rpc(fn,args))});
    });
  }

  // ===== تحقق ناجح والشغلانة مكتوبة في النموذج =====
  const ctx = await browser.newContext({ viewport:{width:390,height:844} });
  const page = await ctx.newPage(); await routeRpc(page);
  await page.goto('http://localhost:'+port+'/'); await page.waitForTimeout(500);
  await page.evaluate(()=>localStorage.setItem('cr_pending_attempt','attempt-pending-1'));
  await page.reload(); await page.waitForTimeout(700);
  await page.click('#s-btn'); await page.waitForTimeout(500);
  await page.click('.craftsman'); await page.waitForTimeout(500);
  await page.click('#req-open');
  await page.fill('#req-name','محمود العميل'); await page.fill('#req-phone','01112345678');
  await page.fill('#req-desc','حنفية المطبخ بتنقط');
  await page.click('#req-send'); await page.waitForTimeout(400);
  check('before verify: send blocked, resend message shown',
    createCalls===0 && (await page.textContent('#req-msg')).includes('ابعت الشغلانة دي'));
  await page.click('#pending-check-btn'); await page.waitForTimeout(600);
  const done = await page.textContent('#pending-check-done');
  check('exact already-registered text with order number',
    done.includes('طلبك مسجّل بالفعل برقم') && done.includes('1') && done.includes('مش محتاج تبعته تاني'));
  check('resend message removed', (await page.textContent('#req-msg')).trim()==='');
  check('submit disabled for verified attempt', await page.isDisabled('#req-send'));
  check('new-request button shown', await page.isVisible('#pending-new-btn'));
  // ضغط إرسال تاني بنفس البيانات (حتى بالقوة) ما يعملش مكرر
  await page.evaluate(()=>{ const b=document.getElementById('req-send'); b.disabled=false; b.click(); });
  await page.waitForTimeout(500);
  check('pressing send again: still one job, same number, no create call',
    jobs.length===1 && createCalls===0);
  check('submit re-locked after forced click', await page.isDisabled('#req-send'));

  // ===== ابدأ طلب جديد: شغلانة تانية برقم مختلف =====
  await page.click('#req-new'); await page.waitForTimeout(300);
  check('new request: submit enabled, description cleared',
    !(await page.isDisabled('#req-send')) && (await page.inputValue('#req-desc'))==='');
  await page.fill('#req-desc','سخان الحمام مش بيشتغل');
  await page.click('#req-send'); await page.waitForTimeout(700);
  check('second job saved with different order number',
    jobs.length===2 && jobs[1].order_no===2 && jobs[1].attempt!=='attempt-pending-1' &&
    (await page.textContent('#req-done')).includes('2'));
  await ctx.close();

  // ===== تحقق غير مؤكد: لا نجاح ولا إرسال تلقائي =====
  failStatus = true;
  const ctx2 = await browser.newContext({ viewport:{width:390,height:844} });
  const p2 = await ctx2.newPage(); await routeRpc(p2);
  await p2.goto('http://localhost:'+port+'/'); await p2.waitForTimeout(500);
  await p2.evaluate(()=>localStorage.setItem('cr_pending_attempt','attempt-pending-1'));
  await p2.reload(); await p2.waitForTimeout(700);
  const callsBefore = createCalls;
  await p2.click('#pending-check-btn'); await p2.waitForTimeout(1500);
  const msg2 = await p2.textContent('#pending-check-msg');
  const done2 = await p2.textContent('#pending-check-done');
  check('uncertain verify: no success shown, nothing auto-sent',
    msg2.includes('مش متأكدين') && !done2.includes('مسجّل بالفعل') &&
    createCalls===callsBefore && jobs.length===2);
  check('uncertain verify: pending kept for retry',
    await p2.evaluate(()=>localStorage.getItem('cr_pending_attempt'))==='attempt-pending-1');
  await ctx2.close();
  await browser.close(); server.close();
  console.log(process.exitCode ? 'RESULT: FAIL' : 'RESULT: ALL PASS');
})().catch(e=>{ console.error(e); process.exit(1); });
