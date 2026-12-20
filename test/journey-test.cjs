// فحص رحلات كاملة بمتصفح حقيقي مع محاكاة RPC في طبقة الشبكة (بيانات الاختبار لا تصل للإنتاج)
const { chromium } = require('/home/hatch/workspace/tools/js-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html':'text/html', '.js':'text/javascript' };
const server = http.createServer((req,res)=>{
  let f = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type': types[path.extname(p)]||'text/plain'});
  res.end(fs.readFileSync(p));
});

// محاكاة منطق السيرفر
let craftsmen = [], jobs = [], reviews = [], complaints = [], orderSeq = 0;
const card = c => ({ id:c.id, name:c.name, trade:c.trade, city:c.city, district:c.district,
  years:c.years, bio:c.bio, price_from:c.price_from, suspended:c.suspended,
  rating: reviews.filter(r=>r.cid===c.id).length ? (reviews.filter(r=>r.cid===c.id).reduce((a,r)=>a+r.stars,0)/reviews.filter(r=>r.cid===c.id).length).toFixed(1) : 0,
  reviews_count: reviews.filter(r=>r.cid===c.id).length,
  done_count: jobs.filter(j=>j.cid===c.id && j.status==='done').length });
function rpc(fn, a) {
  if (fn==='cr_search') return craftsmen.filter(c=>!c.suspended &&
    (!a.p_city||c.city===a.p_city)&&(!a.p_district||c.district===a.p_district)&&(!a.p_trade||c.trade===a.p_trade)).map(card);
  if (fn==='cr_profile') { const c=craftsmen.find(x=>x.id===a.p_id);
    return c?{craftsman:card(c),reviews:reviews.filter(r=>r.cid===c.id)}:{error:'not_found'}; }
  if (fn==='cr_register') {
    if (craftsmen.some(c=>c.phone===a.p_phone)) return {error:'duplicate_phone'};
    const c={id:'c'+(craftsmen.length+1),name:a.p_name,phone:a.p_phone,trade:a.p_trade,city:a.p_city,
      district:a.p_district,years:a.p_years,bio:a.p_bio,price_from:a.p_price_from,suspended:false};
    craftsmen.push(c); return {ok:true,id:c.id}; }
  if (fn==='cr_create_job') { const c=craftsmen.find(x=>x.id===a.p_craftsman_id);
    if (a.p_client_phone===c.phone) return {error:'self_request'};
    const j={order_no:++orderSeq,cid:c.id,client_name:a.p_client_name,client_phone:a.p_client_phone,
      description:a.p_description,status:'new',amount:null,fee:0,fee_paid:false,created_at:new Date().toISOString(),stale:false};
    jobs.push(j); return {ok:true,order_no:j.order_no,craftsman_name:c.name,craftsman_phone:c.phone}; }
  if (fn==='cr_my_job') { const j=jobs.find(x=>x.order_no===a.p_order_no&&x.client_phone===a.p_phone);
    if(!j) return {error:'not_found'}; const c=craftsmen.find(x=>x.id===j.cid);
    return {...j,craftsman_name:c.name,craftsman_trade:c.trade,craftsman_phone:c.phone,
      has_review:reviews.some(r=>r.order_no===j.order_no),
      complaint_status:(complaints.find(x=>x.order_no===j.order_no)||{}).status||null}; }
  if (fn==='cr_close_job') { const j=jobs.find(x=>x.order_no===a.p_order_no&&x.client_phone===a.p_phone);
    if(j.status!=='new') return {error:'already_closed'};
    j.status=a.p_outcome; j.amount=a.p_amount; j.fee=a.p_outcome==='done'?30:0; return {ok:true}; }
  if (fn==='cr_review') { const j=jobs.find(x=>x.order_no===a.p_order_no);
    reviews.push({cid:j.cid,order_no:j.order_no,stars:a.p_stars,comment:a.p_comment,created_at:new Date().toISOString()});
    return {ok:true}; }
  if (fn==='cr_complaint') { const j=jobs.find(x=>x.order_no===a.p_order_no);
    complaints.push({id:'x'+complaints.length,cid:j.cid,order_no:j.order_no,client_phone:a.p_phone,text:a.p_text,status:'pending',created_at:new Date().toISOString()});
    return {ok:true}; }
  if (fn==='cr_craftsman_home') { const c=craftsmen.find(x=>x.phone===a.p_phone);
    if(!c) return {error:'not_found'};
    const unpaid=jobs.filter(j=>j.cid===c.id&&j.status==='done'&&j.fee>0&&!j.fee_paid);
    return {craftsman:{...card(c),phone:c.phone},unpaid_fees:unpaid.length,
      unpaid_fees_total:unpaid.reduce((s,j)=>s+j.fee,0),
      jobs:jobs.filter(j=>j.cid===c.id)}; }
  if (fn==='cr_update_profile') { const c=craftsmen.find(x=>x.phone===a.p_phone);
    if (a.p_new_phone!==a.p_phone && craftsmen.some(x=>x.phone===a.p_new_phone)) return {error:'duplicate_phone'};
    Object.assign(c,{name:a.p_name,phone:a.p_new_phone,trade:a.p_trade,city:a.p_city,district:a.p_district,
      years:a.p_years,bio:a.p_bio,price_from:a.p_price_from}); return {ok:true,phone:a.p_new_phone}; }
  if (fn==='cr_admin_overview') return { craftsmen_count:craftsmen.length, jobs_count:jobs.length,
    jobs_new:jobs.filter(j=>j.status==='new').length, jobs_done:jobs.filter(j=>j.status==='done').length,
    jobs_cancelled:0, jobs_stale:0,
    fees_unpaid_total:jobs.filter(j=>j.status==='done'&&!j.fee_paid).reduce((s,j)=>s+j.fee,0),
    complaints_pending:complaints.filter(x=>x.status==='pending').length,
    jobs:jobs.map(j=>({...j,craftsman_name:craftsmen.find(c=>c.id===j.cid).name,craftsman_trade:'سباكة'})),
    craftsmen:craftsmen.map(c=>({id:c.id,name:c.name,phone:c.phone,trade:c.trade,city:c.city,district:c.district,
      suspended:c.suspended,unpaid_fees:jobs.filter(j=>j.cid===c.id&&j.status==='done'&&!j.fee_paid).length,
      confirmed_complaints:0})),
    complaints:complaints.map(x=>({...x,craftsman_name:craftsmen.find(c=>c.id===x.cid).name})) };
  if (fn==='cr_admin_mark_fee_paid') { jobs.find(j=>j.order_no===a.p_order_no).fee_paid=true; return {ok:true}; }
  if (fn==='cr_admin_decide_complaint') { complaints.find(x=>x.id===a.p_id).status=a.p_confirm?'confirmed':'rejected'; return {ok:true}; }
  if (fn==='cr_admin_set_suspended') return {ok:true};
  return {error:'unknown'};
}

(async()=>{
  await new Promise(r=>server.listen(0,r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args:['--no-sandbox'] });
  const page = await browser.newPage({ viewport:{width:390,height:844} });
  const errors=[]; page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/rest/v1/rpc/**', async route=>{
    const fn = route.request().url().split('/rpc/')[1];
    const args = JSON.parse(route.request().postData()||'{}');
    await route.fulfill({contentType:'application/json', body: JSON.stringify(rpc(fn,args))});
  });
  await page.route('**/auth/v1/token**', route=>route.fulfill({contentType:'application/json',
    body: JSON.stringify({access_token:'test-token'})}));
  const check=(name,cond)=>{ console.log((cond?'PASS':'FAIL')+' '+name); if(!cond) process.exitCode=1; };
  await page.goto('http://localhost:'+port+'/');
  await page.waitForTimeout(600);
  check('empty search message', (await page.textContent('#s-results')).includes('لسه مفيش صنايعية'));
  // تسجيل صنايعي
  await page.click('nav button[data-tab="register"]');
  check('agreement first', (await page.textContent('#tab-register')).includes('30 جنيه'));
  await page.fill('#r-name','أحمد السباك'); await page.fill('#r-phone','01012345678');
  await page.fill('#r-pin','1234'); await page.fill('#r-pin2','1234'); await page.selectOption('#r-trade','سباكة');
  await page.selectOption('#r-city','الدقهلية'); await page.waitForTimeout(200);
  await page.selectOption('#r-district','المنصورة'); await page.fill('#r-price','150');
  await page.click('#r-btn'); await page.waitForTimeout(400);
  check('register ok', (await page.textContent('#r-msg')).includes('تم تسجيلك'));
  // رقم مكرر
  await page.click('#r-btn'); await page.waitForTimeout(400);
  const dup = await page.textContent('#r-msg');
  check('duplicate arabic + login btn', dup.includes('الرقم ده متسجل عندنا قبل كده') && dup.includes('تسجيل الدخول'));
  // بحث وملف
  await page.click('nav button[data-tab="search"]');
  await page.selectOption('#s-city','الدقهلية'); await page.waitForTimeout(200);
  await page.click('#s-btn'); await page.waitForTimeout(400);
  check('search finds craftsman, no phone leaked', (await page.textContent('#s-results')).includes('أحمد السباك') &&
    !(await page.textContent('body')).includes('01012345678'));
  await page.click('.craftsman h3'); await page.waitForTimeout(400);
  check('profile view-only, form hidden, no contact', await page.isHidden('#req-form') &&
    !(await page.textContent('#profile')).includes('01012345678'));
  await page.click('#req-open');
  await page.fill('#req-name','محمود العميل'); await page.fill('#req-phone','01112345678');
  await page.fill('#req-desc','حنفية المطبخ بتنقط');
  await page.click('#req-send'); await page.waitForTimeout(400);
  const done = await page.textContent('#req-done');
  check('request done order+call primary', done.includes('رقم') && done.includes('لازم تتصل بالصنايعي دلوقتي') && done.includes('01012345678'));
  await page.screenshot({path:'test/render-profile-390.png'});
  // طلباتي: رقم غلط ثم صح، إغلاق تمت، تقييم
  await page.click('nav button[data-tab="my"]');
  await page.fill('#m-order','1'); await page.fill('#m-phone','01099999999');
  await page.click('#m-btn'); await page.waitForTimeout(400);
  check('my job wrong phone blocked', (await page.textContent('#m-msg')).includes('مش لقينا طلب'));
  await page.fill('#m-phone','01112345678'); await page.click('#m-btn'); await page.waitForTimeout(400);
  check('my job opens', (await page.textContent('#m-result')).includes('طلب رقم 1'));
  await page.fill('#m-amount','300'); await page.click('#m-done'); await page.waitForTimeout(500);
  check('close done + rating opens', (await page.textContent('#m-result')).includes('تمت') &&
    (await page.textContent('#m-result')).includes('قيّم الصنايعي'));
  await page.click('#m-stars .starbtn[data-n="5"]');
  await page.fill('#m-comment','شغل نضيف');
  await page.click('#m-review'); await page.waitForTimeout(500);
  check('review saved', jobs[0].fee===30 && reviews.length===1);
  // شكوى
  await page.fill('#m-complaint','اتأخر شوية'); await page.click('#m-complain'); await page.waitForTimeout(500);
  check('complaint sent', complaints.length===1);
  // طلبات واردة + تعديل الرقم
  await page.click('nav button[data-tab="inbox"]');
  await page.fill('#i-phone','01012345678'); await page.fill('#i-pin','1234'); await page.click('#i-btn'); await page.waitForTimeout(500);
  const inbox = await page.textContent('#i-result');
  check('inbox shows job + unpaid fee', inbox.includes('محمود العميل') && inbox.includes('30 جنيه'));
  await page.screenshot({path:'test/render-inbox-390.png'});
  await page.click('#i-edit-open'); await page.waitForTimeout(300);
  await page.fill('#e-phone','01212345678'); await page.click('#e-save'); await page.waitForTimeout(600);
  check('phone changed, login with new', craftsmen[0].phone==='01212345678' &&
    (await page.textContent('#i-result')).includes('أحمد السباك'));
  // إدارة
  await page.click('nav button[data-tab="admin"]');
  await page.fill('#a-email','admin@test.com'); await page.fill('#a-pass','x');
  await page.click('#a-btn'); await page.waitForTimeout(600);
  const adm = await page.textContent('#admin-panel');
  check('admin stats+orders table', adm.includes('كل الطلبات') && adm.includes('محمود العميل') && adm.includes('طلبات معلقة'));
  await page.screenshot({path:'test/render-admin-390.png'});
  await page.click('[data-fee="1"]'); await page.waitForTimeout(500);
  check('fee collected', jobs[0].fee_paid===true);
  await page.click('[data-confirm]'); await page.waitForTimeout(500);
  check('complaint confirmed', complaints[0].status==='confirmed');
  // لا سحب أفقي
  const overflow = await page.evaluate(()=>document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('no horizontal overflow 390', overflow<=0);
  check('no console errors', errors.length===0);
  if (errors.length) console.log(errors);
  await browser.close(); server.close();
  console.log('DONE');
})().catch(e=>{console.error(e);process.exit(1)});
