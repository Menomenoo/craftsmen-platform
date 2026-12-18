"use strict";
if (window.NodeList && !NodeList.prototype.forEach) {
  NodeList.prototype.forEach = function (cb) { for (var i = 0; i < this.length; i++) cb(this[i], i); };
}
const CFG = window.CR_CONFIG;
const $ = id => document.getElementById(id);
const esc = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let adminToken = "";
try { adminToken = sessionStorage.getItem("cr_admin_token") || ""; } catch (e) { adminToken = ""; }
function saveAdminToken(v) { try { if (v) sessionStorage.setItem("cr_admin_token", v); else sessionStorage.removeItem("cr_admin_token"); } catch (e) {} }
let currentCraftsmanPhone = "";
let currentCraftsmanPin = "";
let currentJob = null;
let reviewStars = 0;

async function rpc(fn, args, token) {
  const res = await fetch(CFG.supabaseUrl + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": CFG.supabasePublishableKey,
      "Authorization": "Bearer " + (token || CFG.supabasePublishableKey)
    },
    body: JSON.stringify(args || {})
  });
  if (!res.ok) throw new Error("rpc_" + res.status);
  return res.json();
}
function showMsg(id, text, kind) {
  const el = $(id); el.className = "msg " + (kind || "error"); el.innerHTML = text;
}
function hideMsg(id) { $(id).className = "msg"; $(id).innerHTML = ""; }
const ERRORS = {
  bad_phone: "اكتب رقم موبايل مصري صحيح من 11 رقم يبدأ بـ 01.",
  bad_name: "اكتب الاسم بالكامل.",
  no_district: "اختر المنطقة.",
  bad_description: "اكتب وصف الشغلانة.",
  bad_text: "اكتب تفاصيل الشكوى.",
  not_found: "مش لقينا البيانات دي. تأكد من الرقم وحاول تاني.",
  suspended: "الحساب ده موقوف ومش بيستقبل طلبات دلوقتي.",
  self_request: "مش تقدر تطلب نفسك. استخدم رقم عميل مختلف.",
  pending_block: "الصنايعي ده عنده طلب معلق لازم يتقفل الأول، فمش بيستقبل طلبات جديدة دلوقتي. جرّب صنايعي تاني أو حاول بعدين.",
  already_closed: "الطلب ده اتقفل قبل كده.",
  no_amount: "اكتب المبلغ اللي دفعته للصنايعي.",
  not_done: "التقييم بيفتح بعد ما تأكد إن الشغلانة تمت.",
  already_reviewed: "قيّمت الطلب ده قبل كده.",
  duplicate_complaint: "عندك شكوى قيد المراجعة ضد الصنايعي ده بالفعل.",
  forbidden: "الحساب ده مش من حسابات الإدارة.",
  bad_pin_format: "الرقم السري لازم يكون 4 أرقام.",
  bad_pin: "الرقم السري غلط. تأكد منه وحاول تاني.",
  bad_credentials: "رقم الموبايل أو الرقم السري غلط. تأكد منهم وحاول تاني.",
  pin_locked: "محاولات غلط كتير، الدخول مقفول مؤقتاً ربع ساعة. حاول بعدين.",
  pin_setup_required: "حسابك لسه ما اتفعّلش برقم سري. تواصل مع إدارة المنصة عشان تفعّله بعد التأكد من هويتك."
};
function errText(e) {
  if (e && e.error && ERRORS[e.error]) return ERRORS[e.error];
  return "حصلت مشكلة مؤقتة. حاول تاني بعد شوية.";
}
function starsHtml(n) {
  const full = Math.round(Number(n) || 0);
  return '<span class="stars">' + "★".repeat(full) + "☆".repeat(5 - full) + "</span>";
}
function fmtDate(s) {
  try { return new Date(s).toLocaleDateString("ar-EG", {day:"numeric", month:"short", year:"numeric"}); }
  catch (e) { return ""; }
}
function statusText(j) {
  if (j.status === "done") return '<span class="status done">تمت</span>';
  if (j.status === "cancelled") return '<span class="status cancelled">ملغي</span>';
  if (j.stale) return '<span class="status stale">معلق</span>';
  return '<span class="status new">جديد</span>';
}

// التنقل
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => goTab(b.dataset.tab)));
function goTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  $("tab-" + name).classList.add("active");
  document.querySelectorAll("nav button").forEach(b => {
    if (b.dataset.tab === name) b.classList.add("active"); else b.classList.remove("active");
  });
  window.scrollTo(0, 0);
}

// تعبئة القوائم
function fillSelect(id, items, firstLabel) {
  const el = $(id);
  el.innerHTML = (firstLabel ? '<option value="">' + firstLabel + "</option>" : "") +
    items.map(x => '<option value="' + esc(x) + '">' + esc(x) + "</option>").join("");
}
function fillDistricts(cityId, districtId, firstLabel) {
  const city = $(cityId).value;
  fillSelect(districtId, window.CR_CITIES[city] || [], firstLabel);
}
fillSelect("s-city", Object.keys(window.CR_CITIES), "كل المدن");
fillSelect("s-district", [], "كل المناطق");
fillSelect("s-trade", window.CR_TRADES, "كل المهن");
fillSelect("r-trade", window.CR_TRADES);
fillSelect("r-city", Object.keys(window.CR_CITIES));
fillDistricts("r-city", "r-district");
$("s-city").addEventListener("change", () => fillDistricts("s-city", "s-district", "كل المناطق"));
$("r-city").addEventListener("change", () => fillDistricts("r-city", "r-district"));

// البحث
$("s-btn").addEventListener("click", search);
async function search() {
  hideMsg("s-msg"); $("profile").innerHTML = "";
  $("s-results").innerHTML = '<div class="card empty">جاري البحث…</div>';
  try {
    const list = await rpc("cr_search", {
      p_city: $("s-city").value, p_district: $("s-district").value, p_trade: $("s-trade").value
    });
    if (!list.length) {
      $("s-results").innerHTML = '<div class="card empty">لسه مفيش صنايعية مسجلين في الاختيار ده.<br>جرّب مدينة أو مهنة تانية، أو ارجع قريب — التسجيل مفتوح وبيزيد كل يوم.</div>';
      return;
    }
    $("s-results").innerHTML = list.map(c =>
      '<div class="card craftsman" data-id="' + c.id + '">' +
      "<h3>" + esc(c.name) + ' <span class="badge">' + esc(c.trade) + "</span></h3>" +
      '<div class="meta">' + esc(c.city) + " — " + esc(c.district) +
      (c.years ? " · خبرة " + c.years + " سنة" : "") + "</div>" +
      '<div class="meta">' + starsHtml(c.rating) + " " + (Number(c.rating) || 0) +
      " (" + c.reviews_count + " تقييم) · " + c.done_count + " شغلانة تمت</div>" +
      (c.price_from ? '<div class="meta">الأجر يبدأ من <span class="price">' + c.price_from + " جنيه</span></div>" : "") +
      "</div>").join("");
    document.querySelectorAll(".craftsman").forEach(el =>
      el.addEventListener("click", () => openProfile(el.dataset.id)));
  } catch (e) {
    $("s-results").innerHTML = "";
    showMsg("s-msg", "المنصة بتتجهز دلوقتي. حاول تاني بعد شوية.");
  }
}

// ملف الصنايعي: عرض فقط، ونموذج الطلب بعد الضغط، والاتصال مخفي لحد إرسال الطلب
async function openProfile(id) {
  $("profile").innerHTML = '<div class="card empty">جاري التحميل…</div>';
  try {
    const data = await rpc("cr_profile", { p_id: id });
    if (data.error) { $("profile").innerHTML = ""; showMsg("s-msg", errText(data)); return; }
    const c = data.craftsman;
    let html = '<div class="card"><h2>' + esc(c.name) + ' <span class="badge">' + esc(c.trade) + "</span></h2>" +
      '<div class="meta">' + esc(c.city) + " — " + esc(c.district) +
      (c.years ? " · خبرة " + c.years + " سنة" : "") + "</div>" +
      '<div class="meta">' + starsHtml(c.rating) + " " + (Number(c.rating) || 0) +
      " (" + c.reviews_count + " تقييم) · " + c.done_count + " شغلانة تمت</div>" +
      (c.price_from ? '<div class="meta">الأجر يبدأ من <span class="price">' + c.price_from + " جنيه</span></div>" : "") +
      (c.bio ? '<p style="margin-top:10px;line-height:1.9">' + esc(c.bio) + "</p>" : "");
    if (c.suspended) {
      html += '<div class="msg info">الحساب موقوف ومش بيستقبل طلبات دلوقتي.</div>';
    } else {
      html += '<button class="btn" id="req-open">اطلب شغلانة</button>' +
        '<div id="req-form" style="display:none">' +
        "<label>اسمك</label><input id='req-name' placeholder='اسمك بالكامل'>" +
        "<label>رقم موبايلك</label><input id='req-phone' inputmode='tel' placeholder='01xxxxxxxxx'>" +
        "<label>وصف الشغلانة</label><textarea id='req-desc' placeholder='مثال: حنفية المطبخ بتنقط وعاوز أغيرها'></textarea>" +
        '<button class="btn green" id="req-send">ابعت الطلب</button>' +
        '<div class="msg" id="req-msg"></div><div id="req-done"></div></div>';
    }
    if (data.reviews && data.reviews.length) {
      html += "<h2 style='margin-top:18px'>تقييمات العملاء</h2>" + data.reviews.map(r =>
        '<div class="review">' + starsHtml(r.stars) +
        (r.comment ? "<div style='line-height:1.8'>" + esc(r.comment) + "</div>" : "") +
        '<div class="meta">' + fmtDate(r.created_at) + "</div></div>").join("");
    }
    html += "</div>";
    $("profile").innerHTML = html;
    $("profile").scrollIntoView({ behavior: "smooth" });
    const openBtn = $("req-open");
    if (openBtn) openBtn.addEventListener("click", () => {
      $("req-form").style.display = "block"; openBtn.style.display = "none";
    });
    const sendBtn = $("req-send");
    if (sendBtn) sendBtn.addEventListener("click", async () => {
      hideMsg("req-msg"); sendBtn.disabled = true;
      try {
        const res = await rpc("cr_create_job", {
          p_craftsman_id: id,
          p_client_name: $("req-name").value.trim(),
          p_client_phone: $("req-phone").value.trim(),
          p_description: $("req-desc").value.trim()
        });
        if (res.error) { showMsg("req-msg", errText(res)); sendBtn.disabled = false; return; }
        const waText = encodeURIComponent(
          "أهلاً " + res.craftsman_name + "، أنا " + $("req-name").value.trim() +
          " وطلبت شغلانة من منصة الصنايعية، رقم الطلب " + res.order_no +
          ". الشغلانة: " + $("req-desc").value.trim());
        $("req-done").innerHTML =
          '<div class="msg ok">طلبك اتسجل برقم <b>' + res.order_no + "</b>. احفظ الرقم ده عشان تتابع طلبك من «طلباتي».</div>" +
          '<a class="bigcall" href="tel:' + esc(res.craftsman_phone) + '">لازم تتصل بالصنايعي دلوقتي<br>' + esc(res.craftsman_phone) + "</a>" +
          '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/2' + esc(res.craftsman_phone) + "?text=" + waText + '">أو ابعتله واتساب</a>' +
          '<p class="meta" style="margin-top:10px">كلم الصنايعي واتفقوا على السعر قبل ما يتحرك. وبعد ما الشغل يخلص، ادخل «طلباتي» برقم الطلب وموبايلك وقولنا الشغلانة تمت ولا اتلغت، وقيّم الصنايعي.</p>';
        sendBtn.style.display = "none";
      } catch (e) { showMsg("req-msg", errText(e)); sendBtn.disabled = false; }
    });
  } catch (e) {
    $("profile").innerHTML = "";
    showMsg("s-msg", "المنصة بتتجهز دلوقتي. حاول تاني بعد شوية.");
  }
}

// تسجيل صنايعي
$("r-btn").addEventListener("click", async () => {
  hideMsg("r-msg"); $("r-btn").disabled = true;
  try {
    const price = $("r-price").value ? parseInt($("r-price").value, 10) : null;
    const res = await rpc("cr_register", {
      p_name: $("r-name").value.trim(), p_phone: $("r-phone").value.trim(), p_pin: $("r-pin").value.trim(),
      p_trade: $("r-trade").value, p_city: $("r-city").value,
      p_district: $("r-district").value, p_years: parseInt($("r-years").value || "0", 10),
      p_bio: $("r-bio").value.trim(), p_price_from: price
    });
    if (res.error === "duplicate_phone") {
      showMsg("r-msg", "الرقم ده متسجل عندنا قبل كده. سجل دخول بحسابك، أو استخدم رقم تاني." +
        '<br><button class="btn small" onclick="goTab(\'inbox\')">تسجيل الدخول</button>');
    } else if (res.error) {
      showMsg("r-msg", errText(res));
    } else {
      $("i-phone").value = $("r-phone").value.trim(); $("i-pin").value = $("r-pin").value.trim();
      showMsg("r-msg", "تم تسجيلك بنجاح. ملفك بقى ظاهر للعملاء في منطقتك، وطلباتك هتلاقيها في «طلبات واردة» برقم موبايلك ورقمك السري." +
        '<br><button class="btn small" onclick="goTab(\'inbox\')">افتح طلبات واردة</button>', "ok");
    }
  } catch (e) { showMsg("r-msg", "المنصة بتتجهز دلوقتي. حاول تاني بعد شوية."); }
  $("r-btn").disabled = false;
});
window.goTab = goTab;

// طلباتي
$("m-btn").addEventListener("click", loadMyJob);
async function loadMyJob() {
  hideMsg("m-msg"); $("m-result").innerHTML = "";
  const order = $("m-order").value.trim(), phone = $("m-phone").value.trim();
  if (!order) { showMsg("m-msg", "اكتب رقم الطلب اللي ظهرلك لما بعت الطلب."); return; }
  if (!phone) { showMsg("m-msg", "اكتب رقم موبايلك اللي طلبت بيه."); return; }
  try {
    const j = await rpc("cr_my_job", { p_order_no: parseInt(order, 10), p_phone: phone });
    if (j.error) { showMsg("m-msg", "مش لقينا طلب بالرقم والموبايل دول مع بعض. تأكد منهم وحاول تاني."); return; }
    currentJob = j;
    let html = '<div class="card"><h2>طلب رقم ' + j.order_no + " — " + statusText(j) + "</h2>" +
      '<div class="meta">الصنايعي: ' + esc(j.craftsman_name) + " (" + esc(j.craftsman_trade) + ") · " + fmtDate(j.created_at) + "</div>" +
      '<p style="line-height:1.9;margin-top:8px">' + esc(j.description) + "</p>";
    if (j.status === "done") html += '<div class="meta">المبلغ المدفوع: <b>' + j.amount + " جنيه</b></div>";
    if (j.stale) html += '<div class="msg info">الطلب ده معلق من أكتر من يومين. لو الشغل خلص أو اتلغى، اقفله من تحت عشان الصنايعي يقدر يستقبل طلبات جديدة.</div>';
    if (j.status === "new") {
      html += '<a class="bigcall" href="tel:' + esc(j.craftsman_phone) + '">اتصل بالصنايعي<br>' + esc(j.craftsman_phone) + "</a>" +
        '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/2' + esc(j.craftsman_phone) + '">واتساب</a>' +
        "<h2 style='margin-top:18px'>الشغلانة خلصت؟</h2>" +
        "<label>المبلغ اللي دفعته للصنايعي (جنيه)</label><input id='m-amount' type='number' min='0' placeholder='مثال: 300'>" +
        '<button class="btn green" id="m-done">تمت</button>' +
        '<button class="btn secondary" id="m-cancel">ملغي — الشغل ما تمش</button>';
    }
    if (j.status === "done" && !j.has_review) {
      reviewStars = 0;
      html += "<h2 style='margin-top:18px'>قيّم الصنايعي</h2><div id='m-stars'>" +
        [1,2,3,4,5].map(n => '<button class="starbtn" data-n="' + n + '">★</button>').join("") + "</div>" +
        "<label>تعليقك (اختياري)</label><textarea id='m-comment' placeholder='رأيك في الشغل والتعامل'></textarea>" +
        '<button class="btn" id="m-review">ابعت التقييم</button>';
    }
    if (j.complaint_status) {
      const t = { pending: "شكواك قيد المراجعة.", confirmed: "شكواك اتأكدت واتسجلت على الصنايعي.", rejected: "شكواك اتراجعت وما اتحسبتش." }[j.complaint_status];
      html += '<div class="msg info">' + t + "</div>";
    } else {
      html += "<h2 style='margin-top:18px'>عندك شكوى؟</h2>" +
        "<textarea id='m-complaint' placeholder='اكتب اللي حصل بالتفصيل'></textarea>" +
        '<button class="btn gray" id="m-complain">ابعت الشكوى</button>';
    }
    html += '<div class="msg" id="m-action-msg"></div></div>';
    $("m-result").innerHTML = html;
    const doneBtn = $("m-done"), cancelBtn = $("m-cancel");
    if (doneBtn) doneBtn.addEventListener("click", () => closeJob("done"));
    if (cancelBtn) cancelBtn.addEventListener("click", () => closeJob("cancelled"));
    document.querySelectorAll("#m-stars .starbtn").forEach(b => b.addEventListener("click", () => {
      reviewStars = parseInt(b.dataset.n, 10);
      document.querySelectorAll("#m-stars .starbtn").forEach(x =>
        x.classList.toggle("on", parseInt(x.dataset.n, 10) <= reviewStars));
    }));
    const revBtn = $("m-review");
    if (revBtn) revBtn.addEventListener("click", async () => {
      if (!reviewStars) { showMsg("m-action-msg", "اختر عدد النجوم الأول."); return; }
      const res = await rpc("cr_review", { p_order_no: currentJob.order_no, p_phone: phone,
        p_stars: reviewStars, p_comment: $("m-comment").value.trim() }).catch(() => ({error:"x"}));
      if (res.error) showMsg("m-action-msg", errText(res));
      else { showMsg("m-action-msg", "شكراً، تقييمك اتسجل.", "ok"); loadMyJob(); }
    });
    const compBtn = $("m-complain");
    if (compBtn) compBtn.addEventListener("click", async () => {
      const res = await rpc("cr_complaint", { p_order_no: currentJob.order_no, p_phone: phone,
        p_text: $("m-complaint").value.trim() }).catch(() => ({error:"x"}));
      if (res.error) showMsg("m-action-msg", errText(res));
      else { showMsg("m-action-msg", "شكواك وصلت وقيد المراجعة.", "ok"); loadMyJob(); }
    });
  } catch (e) { showMsg("m-msg", "المنصة بتتجهز دلوقتي. حاول تاني بعد شوية."); }
}
async function closeJob(outcome) {
  const phone = $("m-phone").value.trim();
  const amount = outcome === "done" ? parseInt($("m-amount").value || "", 10) : null;
  if (outcome === "done" && (isNaN(amount) || amount < 0)) {
    showMsg("m-action-msg", "اكتب المبلغ اللي دفعته للصنايعي."); return;
  }
  const res = await rpc("cr_close_job", { p_order_no: currentJob.order_no, p_phone: phone,
    p_outcome: outcome, p_amount: amount }).catch(() => ({error:"x"}));
  if (res.error) showMsg("m-action-msg", errText(res));
  else loadMyJob();
}

// طلبات واردة + بياناتي
$("i-btn").addEventListener("click", () => loadInbox($("i-phone").value.trim(), $("i-pin").value.trim()));
async function loadInbox(phone, pin) {
  hideMsg("i-msg"); $("i-result").innerHTML = "";
  if (!phone) { showMsg("i-msg", "اكتب رقم موبايلك المسجل."); return; }
  if (!pin) pin = "";
  try {
    const data = await rpc("cr_craftsman_home", { p_phone: phone, p_pin: pin });
    if (data.error === "pin_setup_required") { renderPinContactAdmin(); return; }
    if (data.error) { showMsg("i-msg", errText(data)); return; }
    currentCraftsmanPhone = phone; currentCraftsmanPin = pin;
    const c = data.craftsman;
    let html = '<div class="card"><h2>' + esc(c.name) + ' <span class="badge">' + esc(c.trade) + "</span></h2>" +
      '<div class="meta">' + esc(c.city) + " — " + esc(c.district) + " · " + esc(c.phone) + "</div>" +
      '<div class="meta">' + starsHtml(c.rating) + " " + (Number(c.rating) || 0) +
      " (" + c.reviews_count + " تقييم) · " + c.done_count + " شغلانة تمت</div>";
    if (c.suspended) html += '<div class="msg error">حسابك موقوف ومش بيستقبل طلبات جديدة. راجع رسومك غير المسددة أو تواصل مع الإدارة.</div>';
    if (data.unpaid_fees > 0) {
      const waText = encodeURIComponent("أهلاً، أنا " + c.name + " ورقم موبايلي المسجل " + c.phone +
        ". حوّلت رسوم المنصة " + data.unpaid_fees_total + " جنيه فودافون كاش، برجاء تأكيد الاستلام.");
      html += '<div class="msg info">عليك رسوم منصة غير مسددة: ' +
        data.unpaid_fees + " طلب بإجمالي <b>" + data.unpaid_fees_total + " جنيه</b>.<br>" +
        "حوّل المبلغ فودافون كاش على رقم إدارة المنصة: <b>01229597621</b><br>" +
        "وبعد التحويل ابعت للإدارة على واتساب نفس الرقم باسمك ورقم موبايلك المسجل عشان يتسجل السداد على حسابك وحسابك يفضل شغال." +
        '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/201229597621?text=' + waText + '">إبلاغ الإدارة بالسداد على واتساب</a></div>';
    }
    html += '<button class="btn secondary" id="i-edit-open">تعديل بياناتي</button><div id="i-edit"></div></div>';
    html += '<div class="card"><h2>طلباتك الواردة</h2>';
    if (!data.jobs.length) html += '<div class="empty">لسه مفيش طلبات وصلتك. أول ما عميل يطلبك هتلاقي الطلب هنا.</div>';
    html += data.jobs.map(j =>
      '<div class="review"><b>طلب ' + j.order_no + "</b> — " + statusText(j) +
      '<div class="meta">' + esc(j.client_name) + " · " + fmtDate(j.created_at) +
      (j.status === "done" ? " · المبلغ " + j.amount + " جنيه" : "") + "</div>" +
      '<p style="line-height:1.8">' + esc(j.description) + "</p>" +
      (j.stale ? '<div class="msg info">الطلب ده معلق من أكتر من يومين ومانع طلبات جديدة. كلم العميل وخليه يقفله من «طلباتي».</div>' : "") +
      '<a class="bigcall" href="tel:' + esc(j.client_phone) + '">اتصل بالعميل<br>' + esc(j.client_phone) + "</a>" +
      '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/2' + esc(j.client_phone) + '">واتساب العميل</a></div>'
    ).join("") + "</div>";
    $("i-result").innerHTML = html;
    $("i-edit-open").addEventListener("click", () => renderEditForm(c));
  } catch (e) { showMsg("i-msg", "المنصة بتتجهز دلوقتي. حاول تاني بعد شوية."); }
}
function renderPinContactAdmin() {
  hideMsg("i-msg");
  $("i-result").innerHTML = '<div class="card"><h2>حسابك محتاج تفعيل</h2>' +
    '<p class="meta" style="line-height:1.9">حسابك مسجل من قبل ما نضيف الرقم السري، فهو مقفول مؤقتاً لحماية بيانات عملائك. ' +
    'تواصل مع إدارة المنصة على واتساب من نفس رقم موبايلك المسجل، والإدارة هتتأكد من هويتك وتفعّل لك رقم سري تدخل بيه وتغيّره بعد كده من «بياناتي».</p></div>';
}
function renderEditForm(c) {
  $("i-edit").innerHTML =
    "<h2 style='margin-top:16px'>بياناتي — عدّل بياناتك</h2>" +
    "<label>الاسم</label><input id='e-name' value='" + esc(c.name) + "'>" +
    "<label>رقم الموبايل</label><input id='e-phone' inputmode='tel' value='" + esc(c.phone) + "'>" +
    '<div class="row"><div><label>المهنة</label><select id="e-trade"></select></div>' +
    "<div><label>سنين الخبرة</label><input id='e-years' type='number' min='0' max='60' value='" + c.years + "'></div></div>" +
    '<div class="row"><div><label>المدينة</label><select id="e-city"></select></div>' +
    '<div><label>المنطقة</label><select id="e-district"></select></div></div>' +
    "<label>الأجر يبدأ من (جنيه)</label><input id='e-price' type='number' min='0' value='" + (c.price_from === null || c.price_from === undefined ? "" : c.price_from) + "'>" +
    "<label>نبذة عن شغلك</label><textarea id='e-bio'>" + esc(c.bio) + "</textarea>" +
    "<label>رقم سري جديد (سيبه فاضي لو مش عاوز تغيّره)</label><input id='e-new-pin' inputmode='numeric' type='password' maxlength='4' placeholder='••••'>" +
    '<button class="btn" id="e-save">حفظ التعديلات</button><div class="msg" id="e-msg"></div>';
  fillSelect("e-trade", window.CR_TRADES); $("e-trade").value = c.trade;
  fillSelect("e-city", Object.keys(window.CR_CITIES)); $("e-city").value = c.city;
  fillDistricts("e-city", "e-district"); $("e-district").value = c.district;
  $("e-city").addEventListener("change", () => fillDistricts("e-city", "e-district"));
  $("e-save").addEventListener("click", async () => {
    const newPhone = $("e-phone").value.trim();
    const newPin = $("e-new-pin").value.trim();
    const res = await rpc("cr_update_profile", {
      p_phone: currentCraftsmanPhone, p_pin: currentCraftsmanPin,
      p_name: $("e-name").value.trim(), p_new_phone: newPhone,
      p_trade: $("e-trade").value, p_city: $("e-city").value, p_district: $("e-district").value,
      p_years: parseInt($("e-years").value || "0", 10), p_bio: $("e-bio").value.trim(),
      p_price_from: $("e-price").value ? parseInt($("e-price").value, 10) : null,
      p_new_pin: newPin
    }).catch(() => ({error:"x"}));
    if (res.error === "duplicate_phone") showMsg("e-msg", "الرقم ده متسجل عندنا قبل كده. استخدم رقم تاني.");
    else if (res.error) showMsg("e-msg", errText(res));
    else {
      $("i-phone").value = newPhone;
      if (newPin) { currentCraftsmanPin = newPin; $("i-pin").value = newPin; }
      await loadInbox(newPhone, currentCraftsmanPin);
      showMsg("i-msg", "بياناتك اتعدلت. دخولك بعد كده برقمك الجديد.", "ok");
    }
  });
}

// الإدارة
$("a-btn").addEventListener("click", async () => {
  hideMsg("a-msg");
  try {
    const res = await fetch(CFG.supabaseUrl + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": CFG.supabasePublishableKey },
      body: JSON.stringify({ email: $("a-email").value.trim(), password: $("a-pass").value })
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) { showMsg("a-msg", "الإيميل أو كلمة السر غلط."); return; }
    adminToken = data.access_token;
    saveAdminToken(adminToken);
    loadAdmin();
  } catch (e) { showMsg("a-msg", "حصلت مشكلة مؤقتة. حاول تاني."); }
});
let adminData = null, adminFilter = "all";
async function loadAdmin() {
  try {
    const data = await rpc("cr_admin_overview", {}, adminToken);
    if (data.error) { showMsg("a-msg", errText(data)); return; }
    adminData = data;
    $("admin-login").style.display = "none";
    renderAdmin();
  } catch (e) { showMsg("a-msg", "المنصة بتتجهز دلوقتي. حاول تاني بعد شوية."); }
}
function renderAdmin() {
  const d = adminData;
  const stats = [
    [d.craftsmen_count, "صنايعي"], [d.jobs_count, "كل الطلبات"], [d.jobs_new, "جديدة"],
    [d.jobs_done, "تمت"], [d.jobs_cancelled, "ملغاة"],
    [d.jobs_stale, "طلبات معلقة (أكتر من يومين)"],
    [d.fees_unpaid_total + " جنيه", "رسوم غير مسددة"], [d.complaints_pending, "شكاوى معلقة"]
  ].map(s => '<div class="stat"><b>' + s[0] + "</b><span>" + s[1] + "</span></div>").join("");
  const filters = [["all","الكل"],["new","جديدة"],["done","تمت"],["cancelled","ملغاة"],["stale","معلقة"]]
    .map(f => '<button data-f="' + f[0] + '"' + (adminFilter === f[0] ? ' class="active"' : "") + ">" + f[1] + "</button>").join("");
  $("admin-panel").innerHTML =
    '<div class="stats">' + stats + "</div>" +
    '<div class="card"><h2>كل الطلبات</h2>' +
    '<input id="adm-search" placeholder="ابحث باسم العميل أو رقمه">' +
    '<div class="filters">' + filters + '</div><div id="adm-jobs"></div></div>' +
    '<div class="card"><h2>الشكاوى</h2><div id="adm-complaints"></div></div>' +
    '<div class="card"><h2>التقييمات</h2><div id="adm-reviews"></div></div>' +
    '<div class="card"><h2>الصنايعية</h2><div id="adm-craftsmen"></div></div>' +
    '<button class="btn gray" id="adm-out">تسجيل الخروج</button>';
  renderAdminJobs("");
  $("adm-search").addEventListener("input", e => renderAdminJobs(e.target.value.trim()));
  document.querySelectorAll(".filters button").forEach(b => b.addEventListener("click", () => {
    adminFilter = b.dataset.f; renderAdmin();
  }));
  $("adm-complaints").innerHTML = d.complaints.length ? d.complaints.map(x =>
    '<div class="review"><b>' + esc(x.craftsman_name) + "</b> — " +
    ({pending:"قيد المراجعة",confirmed:"مؤكدة",rejected:"مرفوضة"}[x.status]) +
    '<div class="meta">' + esc(x.client_phone) + " · " + fmtDate(x.created_at) + "</div>" +
    '<p style="line-height:1.8">' + esc(x.text) + "</p>" +
    (x.status === "pending"
      ? '<button class="btn small" data-confirm="' + x.id + '">تأكيد الشكوى</button> ' +
        '<button class="btn small secondary" data-reject="' + x.id + '">رفض</button> ' : "") +
    '<button class="btn small danger" data-del-complaint="' + x.id + '">حذف الشكوى</button>' +
    "</div>").join("") : '<div class="empty">مفيش شكاوى.</div>';
  document.querySelectorAll("[data-confirm]").forEach(b => b.addEventListener("click", () => decideComplaint(b.dataset.confirm, true)));
  document.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => decideComplaint(b.dataset.reject, false)));
  document.querySelectorAll("[data-del-complaint]").forEach(b => b.addEventListener("click", () =>
    adminDelete("cr_admin_delete_complaint", { p_id: b.dataset.delComplaint },
      "متأكد إنك عاوز تمسح الشكوى دي نهائياً؟ لو كانت مؤكدة، حذفها ممكن يرفع الإيقاف عن الصنايعي.")));
  $("adm-reviews").innerHTML = (d.reviews && d.reviews.length) ? d.reviews.map(r =>
    '<div class="review"><b>' + esc(r.craftsman_name) + "</b> — " + starsHtml(r.stars) +
    '<div class="meta">طلب ' + r.order_no + " · " + fmtDate(r.created_at) + "</div>" +
    (r.comment ? '<p style="line-height:1.8">' + esc(r.comment) + "</p>" : "") +
    '<button class="btn small danger" data-del-review="' + r.id + '">حذف التقييم</button></div>').join("")
    : '<div class="empty">مفيش تقييمات.</div>';
  document.querySelectorAll("[data-del-review]").forEach(b => b.addEventListener("click", () =>
    adminDelete("cr_admin_delete_review", { p_id: b.dataset.delReview },
      "متأكد إنك عاوز تمسح التقييم ده نهائياً؟")) );
  $("adm-craftsmen").innerHTML = d.craftsmen.length ? d.craftsmen.map(c =>
    '<div class="review"><b>' + esc(c.name) + "</b> — " + (c.suspended ? "موقوف" : "نشط") +
    '<div class="meta">' + esc(c.trade) + " · " + esc(c.city) + " — " + esc(c.district) + " · " + esc(c.phone) + "</div>" +
    '<div class="meta">رسوم غير مسددة: ' + c.unpaid_fees + " · شكاوى مؤكدة: " + c.confirmed_complaints + "</div>" +
    (c.has_pin ? "" : '<div class="msg info">الحساب ده لسه من غير رقم سري ومقفول لحد ما تفعّله.</div>') +
    '<button class="btn small ' + (c.suspended ? "" : "secondary") + '" data-suspend="' + c.id +
    '" data-val="' + (c.suspended ? "0" : "1") + '">' + (c.suspended ? "تفعيل" : "إيقاف") + "</button> " +
    '<button class="btn small secondary" data-resetpin="' + c.id + '">تعيين رقم سري</button> ' +
    '<button class="btn small danger" data-del-craftsman="' + c.id + '" data-name="' + esc(c.name) + '">حذف الصنايعي</button></div>').join("")
    : '<div class="empty">لسه مفيش صنايعية مسجلين.</div>';
  document.querySelectorAll("[data-suspend]").forEach(b => b.addEventListener("click", async () => {
    await rpc("cr_admin_set_suspended", { p_id: b.dataset.suspend, p_suspend: b.dataset.val === "1" }, adminToken).catch(() => null);
    loadAdmin();
  }));
  document.querySelectorAll("[data-resetpin]").forEach(b => b.addEventListener("click", async () => {
    const pin = prompt("اكتب رقم سري من 4 أرقام للصنايعي ده، وقولهوله بنفسك:");
    if (!pin) return;
    const res = await rpc("cr_admin_reset_pin", { p_id: b.dataset.resetpin, p_pin: pin.trim() }, adminToken).catch(() => ({error:"x"}));
    alert(res.error ? errText(res) : "الرقم السري اتعيّن. الصنايعي يقدر يدخل بيه ويغيّره من بياناته.");
    loadAdmin();
  }));
  document.querySelectorAll("[data-del-craftsman]").forEach(b => b.addEventListener("click", () =>
    adminDelete("cr_admin_delete_craftsman", { p_id: b.dataset.delCraftsman },
      "متأكد إنك عاوز تمسح الصنايعي «" + b.dataset.name + "» نهائياً؟ كل طلباته وتقييماته وشكاواه هتتمسح معاه ومش هترجع.")));
  $("adm-out").addEventListener("click", () => {
    adminToken = ""; saveAdminToken("");
    $("admin-panel").innerHTML = ""; $("admin-login").style.display = "block";
  });
}
function renderAdminJobs(q) {
  let jobs = adminData.jobs;
  if (adminFilter === "stale") jobs = jobs.filter(j => j.stale);
  else if (adminFilter !== "all") jobs = jobs.filter(j => j.status === adminFilter);
  if (q) jobs = jobs.filter(j => j.client_name.includes(q) || j.client_phone.includes(q));
  $("adm-jobs").innerHTML = jobs.length ? jobs.map(j =>
    '<div class="review"><b>طلب ' + j.order_no + "</b> — " + statusText(j) +
    '<div class="meta">العميل: ' + esc(j.client_name) + " · " + esc(j.client_phone) + "</div>" +
    '<div class="meta">الصنايعي: ' + esc(j.craftsman_name) + " (" + esc(j.craftsman_trade) + ") · " + fmtDate(j.created_at) + "</div>" +
    '<p style="line-height:1.8">' + esc(j.description) + "</p>" +
    (j.amount != null ? '<div class="meta">المبلغ: <b>' + j.amount + " جنيه</b></div>" : "") +
    (j.status === "done" && !j.fee_paid
      ? '<button class="btn small" data-fee="' + j.order_no + '">تم تحصيل الرسم</button> '
      : (j.status === "done" ? '<div class="meta">الرسم اتسدد</div>' : "")) +
    '<button class="btn small danger" data-del-job="' + j.order_no + '">حذف الطلب</button>' +
    "</div>").join("")
    : '<div class="empty">مفيش طلبات في الاختيار ده.</div>';
  document.querySelectorAll("[data-fee]").forEach(b => b.addEventListener("click", async () => {
    await rpc("cr_admin_mark_fee_paid", { p_order_no: parseInt(b.dataset.fee, 10) }, adminToken).catch(() => null);
    loadAdmin();
  }));
  document.querySelectorAll("[data-del-job]").forEach(b => b.addEventListener("click", () =>
    adminDelete("cr_admin_delete_job", { p_order_no: parseInt(b.dataset.delJob, 10) },
      "متأكد إنك عاوز تمسح الطلب رقم " + b.dataset.delJob + " نهائياً؟ التقييم والرسم المرتبطين بيه هيتمسحوا معاه.")));
}
async function adminDelete(fn, args, confirmText) {
  if (!confirm(confirmText)) return;
  const res = await rpc(fn, args, adminToken).catch(() => ({error:"x"}));
  if (res.error) alert(errText(res));
  loadAdmin();
}
async function decideComplaint(id, confirm) {
  await rpc("cr_admin_decide_complaint", { p_id: id, p_confirm: confirm }, adminToken).catch(() => null);
  loadAdmin();
}
if (adminToken) loadAdmin();
search();
