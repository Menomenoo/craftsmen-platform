// اختبار التحديث التلقائي: نشر نسخة جديدة أثناء كتابة المبلغ + قطع الرد بعد الحفظ
const { chromium } = require('/home/hatch/workspace/tools/js-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const V1 = (fs.readFileSync(path.join(root,'index.html'),'utf8').match(/CR_VERSION="([^"]+)"/)||[])[1];
const V2 = '299901010000', V3 = '299901020000';
let servedVersion = V1, versionJson = V1; // ما يخدمه السيرفر فعلاً / ما يقوله version.json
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
// قاعدة اختبار: صنايعي + طلب واحد
const job = { order_no:1, cid:'c1', client_name:'محمود', client_phone:'01112345678',
  description:'حنفية بتنقط', status:'new', amount:null, fee:0, fee_paid:false,
  created_at:new Date().toISOString(), stale:false };
let closeCalls = 0, cutFirstClose = true;
function rpc(fn, a) {
  if (fn==='cr_search') return [];
  if (fn==='cr_my_job') return {...job, craftsman_name:'أحمد السباك', craftsman_trade:'سباكة',
    craftsman_phone:'01012345678', has_review:false, complaint_status:null};
  if (fn==='cr_close_job') { closeCalls++;
    if (job.status==='new') { job.status=a.p_outcome; job.amount=a.p_amount; job.fee=30; }
    return {ok:true, order_no:job.order_no, status:job.status, amount:job.amount}; }
  if (fn==='cr_admin_overview') return { craftsmen_count:1, jobs_count:1, jobs_new:0, jobs_done:1,
    jobs_cancelled:0, jobs_stale:0, fees_unpaid_total:job.fee, complaints_pending:0,
    jobs:[{...job, craftsman_name:'أحمد السباك', craftsman_trade:'سباكة'}],
    craftsmen:[{id:'c1',name:'أحمد السباك',phone:'01012345678',trade:'سباكة',city:'الدقهلية',
      district:'المنصورة',suspended:false,unpaid_fees:1,confirmed_complaints:0}],
    complaints:[], reviews:[] };
  return {error:'unknown'};
}
(async()=>{
  await new Promise(r=>server.listen(0,r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args:['--no-sandbox'] });
  const check=(n,c)=>{ console.log((c?'PASS':'FAIL')+' '+n); if(!c) process.exitCode=1; };

  // ===== السيناريو الرئيسي: كتابة مبلغ + نشر + قطع الرد بعد الحفظ =====
  const ctx = await browser.newContext({ viewport:{width:390,height:844} });
  const page = await ctx.newPage();
  let navs = 0; page.on('request', r=>{ try{ if(new URL(r.url()).pathname==='/') navs++; }catch(e){} }); // طلبات صفحة فعلية بس، replaceState مش إعادة تحميل
  await page.route('**/rest/v1/rpc/**', async route=>{
    const fn = route.request().url().split('/rpc/')[1];
    const args = JSON.parse(route.request().postData()||'{}');
    const out = rpc(fn,args);
    if (fn==='cr_close_job' && cutFirstClose) { cutFirstClose=false; return route.abort(); } // الحفظ تم والرد اتقطع
    await route.fulfill({contentType:'application/json', body: JSON.stringify(out)});
  });
  await page.route('**/auth/v1/token**', route=>route.fulfill({contentType:'application/json',
    body: JSON.stringify({access_token:'test-token'})}));
  await page.goto('http://localhost:'+port+'/');
  await page.waitForTimeout(600);
  check('loaded V1', await page.evaluate(()=>window.CR_VERSION)===V1);
  await page.click('nav button[data-tab="my"]');
  await page.fill('#m-order','1'); await page.fill('#m-phone','01112345678');
  await page.click('#m-btn'); await page.waitForTimeout(500);
  await page.fill('#m-amount','500'); // العميل بيكتب المبلغ
  const navsBefore = navs;
  servedVersion = V2; versionJson = V2; // نشر نسخة جديدة وهو بيكتب
  await page.evaluate(()=>window.CR_CHECK_UPDATE());
  await page.waitForTimeout(3000);
  check('no early update while typing', navs===navsBefore && await page.evaluate(()=>window.CR_VERSION)===V1);
  check('amount preserved', await page.inputValue('#m-amount')==='500');
  check('update banner shown', await page.isVisible('#update-banner'));
  await page.click('#m-done'); // تمت، والرد الأول هيتقطع بعد الحفظ
  await page.waitForTimeout(1500);
  const msg = await page.textContent('#m-action-msg').catch(()=> '');
  check('confirmation shows order+saved amount', msg.includes('طلب رقم 1') && msg.includes('500'));
  check('still V1 during confirmation hold', await page.evaluate(()=>window.CR_VERSION)===V1 && navs===navsBefore);
  check('amount saved once, fee once', job.amount===500 && job.fee===30 && closeCalls===2);
  // بعد انتهاء مهلة التأكيد: تحديث واحد فقط للنسخة الجديدة
  await page.waitForFunction(v=>window.CR_VERSION===v, V2, {timeout:15000});
  await page.waitForTimeout(3000);
  check('updated to V2 exactly once', navs===navsBefore+1);
  // المبلغ ظاهر في الإدارة
  await page.click('nav button[data-tab="admin"]');
  await page.fill('#a-email','admin@test.com'); await page.fill('#a-pass','x');
  await page.click('#a-btn'); await page.waitForTimeout(800);
  const adm = await page.textContent('#admin-panel');
  check('admin shows amount 500 + refresh btn', adm.includes('500') && adm.includes('تحديث الطلبات'));
  await ctx.close();

  // ===== تحديث خامل + حارس الحلقة =====
  const ctx2 = await browser.newContext({ viewport:{width:390,height:844} });
  const p2 = await ctx2.newPage();
  let navs2 = 0; p2.on('request', r=>{ try{ if(new URL(r.url()).pathname==='/') navs2++; }catch(e){} });
  await p2.route('**/rest/v1/rpc/**', route=>route.fulfill({contentType:'application/json', body:'[]'}));
  servedVersion = V2; versionJson = V2;
  await p2.goto('http://localhost:'+port+'/'); await p2.waitForTimeout(600);
  const n0 = navs2;
  versionJson = V3; // version.json يقول V3 لكن السيرفر لسه بيرجع V2 (كاش قديم)
  await p2.evaluate(()=>window.CR_CHECK_UPDATE());
  await p2.waitForTimeout(2500);
  check('loop guard: one attempt only', navs2===n0+1 && await p2.evaluate(()=>window.CR_VERSION)===V2);
  await p2.evaluate(()=>window.CR_CHECK_UPDATE());
  await p2.waitForTimeout(2500);
  check('loop guard: no second reload', navs2===n0+1);
  check('stuck banner shown while truly stuck', await p2.isVisible('#update-banner'));
  // الكاش اتفك والسيرفر بقى يخدم V3: الزر اليدوي يوصل والشريط يختفي والعلامة تتمسح
  servedVersion = V3;
  await p2.click('#update-reload-btn'); await p2.waitForTimeout(1500);
  check('manual reload reaches V3', await p2.evaluate(()=>window.CR_VERSION)===V3);
  check('banner gone after successful update', !(await p2.isVisible('#update-banner').catch(()=>false)));
  check('url marker cleaned after update', !/[?&]v=/.test(p2.url()));
  await ctx2.close();

  // ===== علامة أقدم من المحملة (حالة مينا): لا شريط أبداً =====
  const ctx3 = await browser.newContext({ viewport:{width:390,height:844} });
  const p3 = await ctx3.newPage();
  await p3.route('**/rest/v1/rpc/**', route=>route.fulfill({contentType:'application/json', body:'[]'}));
  servedVersion = V3; versionJson = V3;
  await p3.goto('http://localhost:'+port+'/?v='+V2+'&t=123'); await p3.waitForTimeout(1200);
  check('stale older marker: no banner', !(await p3.isVisible('#update-banner').catch(()=>false)));
  check('stale older marker: cleaned from url', !/[?&](v|t)=/.test(p3.url()));
  await p3.evaluate(()=>window.CR_CHECK_UPDATE()); await p3.waitForTimeout(800);
  check('stale older marker: still no banner after check', !(await p3.isVisible('#update-banner').catch(()=>false)));
  // علامة أحدث لكن version.json بيقول المحملة هي الأحدث: الشريط يختفي بعد الفحص
  await p3.goto('http://localhost:'+port+'/?v=299901030000'); await p3.waitForTimeout(1500);
  check('obsolete newer marker: banner dismissed by check', !(await p3.isVisible('#update-banner').catch(()=>false)));
  check('obsolete newer marker: cleaned from url', !/[?&]v=/.test(p3.url()));
  await ctx3.close();
  await browser.close(); server.close();
  console.log(process.exitCode ? 'RESULT: FAIL' : 'RESULT: ALL PASS');
})();
