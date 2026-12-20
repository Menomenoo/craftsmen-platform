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

// أرقام عربية (٠١٢٣) وفارسية ومسافات وبادئة +20 كلها تتحول لصيغة واحدة
function normDigits(v) {
  return String(v === null || v === undefined ? "" : v)
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
}
function normPhone(v) {
  let d = normDigits(v).replace(/[^0-9+]/g, "");
  if (d.indexOf("+20") === 0) d = "0" + d.slice(3);
  else if (d.indexOf("0020") === 0) d = "0" + d.slice(4);
  else if (d.indexOf("20") === 0 && d.length === 12) d = "0" + d.slice(2);
  return d.replace(/\+/g, "");
}
function normPin(v) { return normDigits(v).replace(/[^0-9]/g, ""); }
function numVal(v) { const n = parseInt(normDigits(v).replace(/[^0-9-]/g, ""), 10); return isNaN(n) ? null : n; }
function storageGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
function storageSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
// طلب معلّق: نحتفظ بمعرّف المحاولة بس — من غير اسم العميل أو رقمه أو وصف الشغل —
// عشان لو الصفحة اتقفلت قبل التأكيد نقدر نتحقق من السيرفر من غير طلب مكرر
function pendingAttempt() { return storageGet("cr_pending_attempt"); }
function setPendingAttempt(id) { storageSet("cr_pending_attempt", id || ""); }
// بعد نجاح التحقق: الطلب مسجّل بالفعل — نقفل الإرسال للمحاولة دي لحد ما العميل
// يختار صراحة «ابدأ طلب جديد»، عشان نفس البيانات ما تعملش طلب مكرر
// التأكيد مربوط بالطلب والصنايعي بتاعه بس: فتح ملف صنايعي تاني يفتح نموذج عادي
let verified = null; // { order_no, craftsman_id }
let currentProfileId = "";
function verifiedForCurrent() {
  return !!(verified && verified.craftsman_id !== "" && verified.craftsman_id !== null &&
    verified.craftsman_id !== undefined && String(verified.craftsman_id) === String(currentProfileId));
}
function applyVerifiedLock(keepBox) {
  const sendBtn = document.getElementById("req-send");
  const box = document.getElementById("pending-check");
  // صندوق تأكيد الطلب القديم يظهر بس مع صنايعي الطلب نفسه (أو قبل فتح أي ملف)
  if (box && verified && !keepBox) box.style.display = (!currentProfileId || verifiedForCurrent()) ? "block" : "none";
  if (!sendBtn) return;
  if (!verifiedForCurrent()) {
    // صنايعي تاني: نموذج عادي من غير رسالة أو رقم أو قفل من الطلب القديم
    sendBtn.disabled = false;
    const done0 = document.getElementById("req-done");
    if (done0 && done0.innerHTML.indexOf("مسجّل بالفعل") >= 0) done0.innerHTML = "";
    return;
  }
  sendBtn.disabled = true;
  // الإشعار وزر الإرسال المقفول يبانوا من غير ما العميل يفتح الفورم المطوي
  const form = document.getElementById("req-form");
  if (form) form.style.display = "block";
  const openBtn = document.getElementById("req-open");
  if (openBtn) openBtn.style.display = "none";
  hideMsg("req-msg");
  const done = document.getElementById("req-done");
  if (done) done.innerHTML =
    '<div class="msg ok">طلبك مسجّل بالفعل برقم <b>' + verified.order_no + "</b>، مش محتاج تبعته تاني.</div>" +
    '<button class="btn" id="req-new">ابدأ طلب جديد</button>';
  const nb = document.getElementById("req-new");
  if (nb) nb.addEventListener("click", startNewRequest);
}
function startNewRequest() {
  const wasForCurrent = verifiedForCurrent();
  verified = null;
  const box = document.getElementById("pending-check");
  if (box) box.style.display = "none";
  if (!wasForCurrent) return; // ما نلمسش نموذج صنايعي تاني
  const sendBtn = document.getElementById("req-send");
  if (sendBtn) { sendBtn.disabled = false; sendBtn.style.display = ""; }
  const done = document.getElementById("req-done");
  if (done) done.innerHTML = "";
  const desc = document.getElementById("req-desc");
  if (desc) { desc.value = ""; desc.focus(); }
  if (document.getElementById("req-msg")) hideMsg("req-msg");
}
// حالة التحديث التلقائي: إرسال جارٍ / كتابة / نتيجة غير مؤكدة / تأكيد لسه ظاهر
const CR_UPD = { inFlight: 0, dirty: {}, holdUntil: 0, uncertain: false, pending: "" };
window.CR_UPD = CR_UPD;
// طلب شبكة بـ XMLHttpRequest عشان يشتغل في المتصفحات الداخلية والقديمة، مع مهلة واضحة
function httpPost(url, body, token) {
  CR_UPD.inFlight++;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const done = fn => v => { if (!settled) { settled = true; CR_UPD.inFlight--; } fn(v); };
    resolve = done(resolve); reject = done(reject);
    xhr.open("POST", url, true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("apikey", CFG.supabasePublishableKey);
    if (token !== null) xhr.setRequestHeader("Authorization", "Bearer " + (token || CFG.supabasePublishableKey));
    xhr.timeout = 25000;
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else { const err = new Error("rpc_" + xhr.status); err.data = data; reject(err); }
    };
    xhr.onerror = () => reject(new Error("offline"));
    xhr.ontimeout = () => reject(new Error("timeout"));
    xhr.send(JSON.stringify(body || {}));
  });
}
function rpc(fn, args, token) { return httpPost(CFG.supabaseUrl + "/rest/v1/rpc/" + fn, args || {}, token); }
// معرّف ثابت لمحاولة إرسال الطلب: إعادة الإرسال بعد قطع النت ترجع نفس رقم الطلب
function newAttemptId() {
  try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0, v = c === "x" ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}
function netMsg(e) {
  if (e && e.message === "timeout") return "النت بطيء والطلب أخد وقت طويل. تأكد من الشبكة وحاول تاني.";
  if (e && e.message === "offline") return "مفيش اتصال بالنت دلوقتي. تأكد من الشبكة وحاول تاني.";
  return "حصلت مشكلة مؤقتة. حاول تاني بعد شوية.";
}
// منع الضغط المكرر على شبكة بطيئة
function busy(btn, on) {
  if (!btn) return;
  if (on) { if (!btn.dataset.label) btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = "جاري… استنى ثواني"; }
  else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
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
  rate_limited: "بعت طلبات كتير في وقت قصير. استنى شوية وحاول تاني، أو كلّم الصنايعي اللي طلبته قبل كده.",
  pending_block: "الصنايعي ده عنده طلب معلق لازم يتقفل الأول، فمش بيستقبل طلبات جديدة دلوقتي. جرّب صنايعي تاني أو حاول بعدين.",
  already_closed: "الطلب ده اتقفل قبل كده.",
  attempt_mismatch: "عندك طلب سابق لسه بنتحقق منه. اضغط «تحقق من الطلب المعلّق» الأول، ومش هنبعت طلب جديد لوحدنا.",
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
  const full = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  let out = ""; for (let i = 0; i < 5; i++) out += i < full ? "★" : "☆";
  return '<span class="stars">' + out + "</span>";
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
fillSelect("r-trade", window.CR_TRADES, "اختر المهنة");
fillSelect("r-city", Object.keys(window.CR_CITIES), "اختر المدينة");
fillSelect("r-district", [], "اختر المنطقة أولاً");
$("s-city").addEventListener("change", () => fillDistricts("s-city", "s-district", "كل المناطق"));
$("r-city").addEventListener("change", () => fillDistricts("r-city", "r-district", "اختر المنطقة"));

// البحث
$("s-btn").addEventListener("click", search);
if ($("s-name")) $("s-name").addEventListener("keydown", e => { if (e.key === "Enter") search(); });
async function search() {
  if ($("s-btn").disabled) return; busy($("s-btn"), true);
  hideMsg("s-msg"); $("profile").innerHTML = "";
  $("s-results").innerHTML = '<div class="card empty">جاري البحث…</div>';
  try {
    let list = await rpc("cr_search", {
      p_city: $("s-city").value, p_district: $("s-district").value, p_trade: $("s-trade").value
    });
    const q = ($("s-name") ? $("s-name").value.trim() : "");
    if (q) list = list.filter(c => (c.name || "").indexOf(q) !== -1);
    busy($("s-btn"), false);
    if (!list.length) {
      $("s-results").innerHTML = '<div class="card empty">لسه مفيش صنايعية مسجلين في الاختيار ده.<br>جرّب مدينة أو مهنة تانية، أو ارجع قريب — التسجيل مفتوح وبيزيد كل يوم.</div>';
      return;
    }
    const pin = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>';
    const check = '<svg class="ic green-ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>';
    const flame = '<span class="flame"><svg viewBox="0 0 24 24"><path d="M12 3c1 3-2 4.5-2 7a2.5 2.5 0 0 0 5 0c0-1-.5-2-1-3 2 1.5 3.5 4 3.5 6.5A5.5 5.5 0 0 1 12 19a5.5 5.5 0 0 1-5.5-5.5C6.5 8 10 6 12 3Z"/></svg></span>';
    $("s-results").innerHTML = list.map(c =>
      '<div class="card craftsman" data-id="' + c.id + '">' +
      '<div class="avatar-wrap"><div class="avatar">' + esc((c.name || "ص").trim().charAt(0)) + "</div>" + flame + "</div>" +
      '<div class="cbody"><h3>' + esc(c.name) + "</h3>" +
      '<div class="trade">' + esc(c.trade) + "</div>" +
      '<div class="meta loc">' + pin + esc(c.city) + " — " + esc(c.district) + "</div></div>" +
      // التقييم والشغلانات التامة في سطر واحد جنب بعض بعرض الكارت زي نسخة Muse بالظبط
      '<div class="meta stats-row"><span>' + starsHtml(c.rating) + " " + (Number(c.rating) || 0) +
      " (" + c.reviews_count + " تقييم)</span>" +
      '<span class="done-line">' + check + c.done_count + " شغلانة منتهية</span></div>" +
      (c.years ? '<div class="meta card-extra">خبرة ' + c.years + " سنة</div>" : "") +
      (c.bio ? '<p class="bio card-extra">' + esc(c.bio) + "</p>" : "") +
      (c.price_from ? '<div class="meta card-extra">الأجر يبدأ من <span class="price">' + c.price_from + " جنيه</span></div>" : "") +
      // الزرين تحت الكارت بعرضه كله زي نسخة Muse، مش محصورين جنب الصورة
      '<div class="card-btns"><button class="btn card-order" data-id="' + c.id + '">اطلب دلوقتي</button>' +
      '<button class="btn secondary card-profile" data-id="' + c.id + '">عرض الملف</button></div>' +
      "</div>").join("");
    document.querySelectorAll(".card-order").forEach(el =>
      el.addEventListener("click", ev => { ev.stopPropagation(); openProfile(el.dataset.id, true); }));
    document.querySelectorAll(".card-profile").forEach(el =>
      el.addEventListener("click", ev => { ev.stopPropagation(); openProfile(el.dataset.id, false); }));
  } catch (e) {
    busy($("s-btn"), false);
    $("s-results").innerHTML = "";
    showMsg("s-msg", netMsg(e));
  }
}

// ملف الصنايعي: عرض فقط، ونموذج الطلب بعد الضغط، والاتصال مخفي لحد إرسال الطلب
async function openProfile(id, openRequest) {
  currentProfileId = id;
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
        '<div id="req-done"></div>' +
        '<div id="req-form" style="display:none">' +
        "<label>اسمك</label><input id='req-name' placeholder='اسمك بالكامل'>" +
        "<label>رقم موبايلك</label><input id='req-phone' inputmode='tel' placeholder='01xxxxxxxxx'>" +
        "<label>وصف الشغلانة</label><textarea id='req-desc' placeholder='مثال: حنفية المطبخ بتنقط وعاوز أغيرها'></textarea>" +
        '<button class="btn green" id="req-send">ابعت الطلب</button>' +
        '<div class="msg" id="req-msg"></div></div>';
    }
    if (data.reviews && data.reviews.length) {
      html += "<h2 style='margin-top:18px'>تقييمات العملاء</h2>" + data.reviews.map(r =>
        '<div class="review">' + starsHtml(r.stars) +
        (r.comment ? "<div style='line-height:1.8'>" + esc(r.comment) + "</div>" : "") +
        '<div class="meta">' + fmtDate(r.created_at) + "</div></div>").join("");
    }
    html += "</div>";
    $("profile").innerHTML = html;
    try { $("profile").scrollIntoView(); } catch (e) {}
    const openBtn = $("req-open");
    if (openBtn) openBtn.addEventListener("click", () => {
      $("req-form").style.display = "block"; openBtn.style.display = "none";
    });
    if (openRequest && openBtn) openBtn.click();
    const sendBtn = $("req-send");
    // محاولة معلّقة من قبل قفل الصفحة: ما نعيدش استخدام معرّفها لطلب مكتوب دلوقتي،
    // لأننا ما بنخزنش بياناتها ومش عارفين دي إعادة لنفس الشغلانة ولا شغلانة جديدة.
    // العميل يتحقق من المعلّق الأول، وبعدها يبعت صراحة بمعرّف جديد.
    let attemptId = "";
    applyVerifiedLock();
    if (sendBtn) sendBtn.addEventListener("click", async () => {
      if (verifiedForCurrent()) { applyVerifiedLock(); return; }
      hideMsg("req-msg");
      if (!attemptId && pendingAttempt()) {
        renderPendingCheck();
        showMsg("req-msg", "عندك طلب سابق لسه بنتحقق منه. اضغط «تحقق من الطلب المعلّق» الأول، وبعدها ابعت الشغلانة دي.");
        const box = document.getElementById("pending-check");
        if (box) try { box.scrollIntoView(); } catch (e) {}
        return;
      }
      busy(sendBtn, true);
      if (!attemptId) attemptId = newAttemptId();
      setPendingAttempt(attemptId); // قبل الإرسال، عشان قفل الصفحة ما يضيّعش المحاولة
      const payload = {
        p_craftsman_id: id,
        p_client_name: $("req-name").value.trim(),
        p_client_phone: normPhone($("req-phone").value),
        p_description: $("req-desc").value.trim(),
        p_attempt_id: attemptId
      };
      try {
        let res;
        try { res = await rpc("cr_create_job", payload); }
        catch (e1) { res = await rpc("cr_create_job", payload); }
        if (res.error) {
          if (res.error !== "attempt_mismatch") setPendingAttempt("");
          else { attemptId = ""; renderPendingCheck(); } // بعد التحقق، الإرسال الصريح بمعرّف جديد
          showMsg("req-msg", errText(res)); busy(sendBtn, false); return;
        }
        setPendingAttempt(""); renderPendingCheck();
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
        CR_UPD.uncertain = false; CR_UPD.dirty = {}; CR_UPD.holdUntil = Date.now() + 8000;
      } catch (e) {
        CR_UPD.uncertain = true;
        showMsg("req-msg", "النت قطع ومش متأكدين الطلب اتحفظ ولا لا. اضغط «ابعت الطلب» تاني — لو كان اتحفظ هيرجعلك نفس رقم الطلب ومش هيتعمل طلب مكرر.");
        busy(sendBtn, false);
      }
    });
  } catch (e) {
    $("profile").innerHTML = "";
    showMsg("s-msg", netMsg(e));
  }
}

// التحقق من طلب معلّق: الصفحة اتقفلت قبل ما نعرف الطلب اتحفظ ولا لا
function renderPendingCheck() {
  let box = document.getElementById("pending-check");
  if (!pendingAttempt()) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div"); box.id = "pending-check"; box.className = "card";
    const main = document.querySelector("main");
    main.insertBefore(box, main.firstChild);
  }
  box.style.display = "block";
  box.innerHTML = "<h2>عندك طلب لسه بنتحقق منه</h2>" +
    '<p class="meta" style="line-height:1.9">بعت طلب قبل كده والصفحة اتقفلت قبل ما يوصلك التأكيد. ' +
    "اتحقق منه الأول عشان ما يتعملش طلب مكرر.</p>" +
    '<button class="btn" id="pending-check-btn">تحقق من الطلب المعلّق</button>' +
    '<div class="msg" id="pending-check-msg"></div><div id="pending-check-done"></div>';
  $("pending-check-btn").addEventListener("click", async () => {
    const btn = $("pending-check-btn"); busy(btn, true);
    try {
      const res = await rpc("cr_attempt_status", { p_attempt_id: pendingAttempt() });
      busy(btn, false);
      if (res.error === "not_found") {
        // السيرفر أكد إنه ما اتسجلش — ما نبعتش جديد لوحدنا، العميل يقرر
        showMsg("pending-check-msg", "السيرفر أكد إن الطلب ده ما اتسجلش. تقدر تبعت طلب جديد بنفسك من ملف الصنايعي.", "info");
        setPendingAttempt("");
        btn.textContent = "تمام، فهمت";
        btn.onclick = () => renderPendingCheck();
        return;
      }
      if (res.error) { showMsg("pending-check-msg", errText(res)); return; }
      setPendingAttempt("");
      CR_UPD.uncertain = false;
      verified = { order_no: res.order_no,
        craftsman_id: (res.craftsman_id !== undefined && res.craftsman_id !== null) ? res.craftsman_id : currentProfileId };
      hideMsg("pending-check-msg");
      const h = box.querySelector("h2"); if (h) h.textContent = "طلبك مسجّل بالفعل";
      const p = box.querySelector("p"); if (p) p.style.display = "none";
      $("pending-check-done").innerHTML =
        '<div class="msg ok">طلبك مسجّل بالفعل برقم <b>' + res.order_no + "</b>، مش محتاج تبعته تاني.</div>" +
        '<a class="bigcall" href="tel:' + esc(res.craftsman_phone) + '">لازم تتصل بالصنايعي دلوقتي<br>' + esc(res.craftsman_phone) + "</a>" +
        '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/2' + esc(res.craftsman_phone) + '">أو ابعتله واتساب</a>' +
        '<button class="btn" id="pending-new-btn">ابدأ طلب جديد</button>';
      $("pending-new-btn").addEventListener("click", startNewRequest);
      btn.style.display = "none";
      applyVerifiedLock(true); // يقفل زر إرسال شغلانة نفس الصنايعي بس، ويشيل رسالة إعادة الإرسال
    } catch (e) {
      busy(btn, false);
      CR_UPD.uncertain = true;
      showMsg("pending-check-msg", "النت قطع ولسه مش متأكدين الطلب اتسجل ولا لا. ما تبعتش طلب جديد، وحاول التحقق تاني لما النت يرجع.");
    }
  });
}
renderPendingCheck();

// تسجيل صنايعي
$("r-btn").addEventListener("click", async () => {
  hideMsg("r-msg");
  if (!$("r-trade").value) { showMsg("r-msg", "اختر مهنتك."); return; }
  if (!$("r-city").value || !$("r-district").value) { showMsg("r-msg", "اختر المدينة والمنطقة اللي بتشتغل فيها."); return; }
  if (normPin($("r-pin").value) !== normPin($("r-pin2").value)) {
    showMsg("r-msg", "الرقم السري وتأكيده مش زي بعض. اكتبه تاني في الخانتين."); return;
  }
  busy($("r-btn"), true);
  try {
    const price = $("r-price").value ? numVal($("r-price").value) : null;
    const res = await rpc("cr_register", {
      p_name: $("r-name").value.trim(), p_phone: normPhone($("r-phone").value), p_pin: normPin($("r-pin").value),
      p_trade: $("r-trade").value, p_city: $("r-city").value,
      p_district: $("r-district").value, p_years: numVal($("r-years").value) || 0,
      p_bio: $("r-bio").value.trim(), p_price_from: price
    });
    if (res.error === "duplicate_phone") {
      showMsg("r-msg", "الرقم ده متسجل عندنا قبل كده. سجل دخول بحسابك، أو استخدم رقم تاني." +
        '<br><button class="btn small" onclick="goTab(\'inbox\')">تسجيل الدخول</button>');
    } else if (res.error) {
      showMsg("r-msg", errText(res));
    } else {
      $("i-phone").value = normPhone($("r-phone").value); $("i-pin").value = normPin($("r-pin").value); storageSet("cr_phone", $("i-phone").value);
      showMsg("r-msg", "تم تسجيلك بنجاح. ملفك بقى ظاهر للعملاء في منطقتك، وطلباتك هتلاقيها في «طلبات واردة» برقم موبايلك ورقمك السري." +
        '<br><button class="btn small" onclick="goTab(\'inbox\')">افتح طلبات واردة</button>', "ok");
    }
  } catch (e) { showMsg("r-msg", netMsg(e)); }
  busy($("r-btn"), false);
});
window.goTab = goTab;
if (storageGet("cr_phone")) $("i-phone").value = storageGet("cr_phone");

// طلباتي
$("m-btn").addEventListener("click", loadMyJob);
async function loadMyJob() {
  if ($("m-btn").disabled) return;
  hideMsg("m-msg"); $("m-result").innerHTML = "";
  const order = normDigits($("m-order").value).replace(/[^0-9]/g, ""), phone = normPhone($("m-phone").value);
  if (!order) { showMsg("m-msg", "اكتب رقم الطلب اللي ظهرلك لما بعت الطلب."); return; }
  if (!phone) { showMsg("m-msg", "اكتب رقم موبايلك اللي طلبت بيه."); return; }
  busy($("m-btn"), true);
  try {
    const j = await rpc("cr_my_job", { p_order_no: parseInt(order, 10), p_phone: phone });
    busy($("m-btn"), false);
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
      busy(revBtn, true);
      const res = await rpc("cr_review", { p_order_no: currentJob.order_no, p_phone: phone,
        p_stars: reviewStars, p_comment: $("m-comment").value.trim() }).catch(e => ({error:"net", net:e}));
      busy(revBtn, false);
      if (res.error === "net") showMsg("m-action-msg", netMsg(res.net));
      else if (res.error) showMsg("m-action-msg", errText(res));
      else { await loadMyJob(); showMsg("m-action-msg", "شكراً، تقييمك اتسجل.", "ok"); }
    });
    const compBtn = $("m-complain");
    if (compBtn) compBtn.addEventListener("click", async () => {
      busy(compBtn, true);
      const res = await rpc("cr_complaint", { p_order_no: currentJob.order_no, p_phone: phone,
        p_text: $("m-complaint").value.trim() }).catch(e => ({error:"net", net:e}));
      busy(compBtn, false);
      if (res.error === "net") showMsg("m-action-msg", netMsg(res.net));
      else if (res.error) showMsg("m-action-msg", errText(res));
      else { await loadMyJob(); showMsg("m-action-msg", "شكواك وصلت وقيد المراجعة.", "ok"); }
    });
  } catch (e) { busy($("m-btn"), false); showMsg("m-msg", netMsg(e)); }
}
async function closeJob(outcome) {
  const phone = normPhone($("m-phone").value);
  const amount = outcome === "done" ? numVal($("m-amount").value) : null;
  if (outcome === "done" && (amount === null || amount <= 0)) {
    showMsg("m-action-msg", "اكتب المبلغ اللي دفعته للصنايعي."); return;
  }
  busy($("m-done"), true); busy($("m-cancel"), true);
  const payload = { p_order_no: currentJob.order_no, p_phone: phone,
    p_outcome: outcome, p_amount: amount };
  let res = await rpc("cr_close_job", payload).catch(e => ({error:"net", net:e}));
  if (res.error === "net") {
    // إعادة نفس الإغلاق آمنة: السيرفر يرجع المسجل من غير رسم تاني
    res = await rpc("cr_close_job", payload).catch(e => ({error:"net", net:e}));
  }
  busy($("m-done"), false); busy($("m-cancel"), false);
  if (res.error === "net") {
    const chk = await rpc("cr_my_job", { p_order_no: currentJob.order_no, p_phone: phone })
      .catch(() => null);
    if (chk && !chk.error && chk.status !== "new") {
      CR_UPD.uncertain = false; CR_UPD.dirty = {}; CR_UPD.holdUntil = Date.now() + 8000;
      await loadMyJob();
      showMsg("m-action-msg", "طلب رقم " + chk.order_no + " اتقفل واتسجل على السيرفر" +
        (chk.status === "done" ? " بمبلغ " + chk.amount + " جنيه." : " كملغي."), "ok");
    } else {
      CR_UPD.uncertain = true;
      showMsg("m-action-msg", "النت قطع ومش متأكدين الإغلاق اتسجل ولا لا. اضغط تاني — مش هيتسجل رسم مرتين.");
    }
  }
  else if (res.error) showMsg("m-action-msg", errText(res));
  else {
    CR_UPD.uncertain = false; CR_UPD.dirty = {}; CR_UPD.holdUntil = Date.now() + 8000;
    await loadMyJob();
    showMsg("m-action-msg", "طلب رقم " + res.order_no + " اتسجل على السيرفر" +
      (res.status === "done" ? " بمبلغ " + res.amount + " جنيه." : " كملغي."), "ok");
  }
}

// طلبات واردة + بياناتي
$("i-btn").addEventListener("click", () => loadInbox(normPhone($("i-phone").value), normPin($("i-pin").value)));
async function loadInbox(phone, pin) {
  if ($("i-btn").disabled) return; busy($("i-btn"), true);
  hideMsg("i-msg"); $("i-result").innerHTML = '<div class="card empty">جاري التحميل…</div>';
  if (!phone) { busy($("i-btn"), false); $("i-result").innerHTML = ""; showMsg("i-msg", "اكتب رقم موبايلك المسجل."); return; }
  if (!pin) pin = "";
  try {
    const data = await rpc("cr_craftsman_home", { p_phone: phone, p_pin: pin });
    busy($("i-btn"), false);
    if (data.error === "pin_setup_required") { renderPinContactAdmin(); return; }
    if (data.error) { $("i-result").innerHTML = ""; showMsg("i-msg", errText(data)); return; }
    currentCraftsmanPhone = phone; currentCraftsmanPin = pin; storageSet("cr_phone", phone);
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
    html += '<button class="btn secondary" id="i-refresh">تحديث الطلبات</button>' +
      '<button class="btn secondary" id="i-edit-open">تعديل بياناتي</button><div id="i-edit"></div></div>';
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
    $("i-refresh").addEventListener("click", () => loadInbox(currentCraftsmanPhone, currentCraftsmanPin));
    $("i-edit-open").addEventListener("click", () => renderEditForm(c));
  } catch (e) { busy($("i-btn"), false); $("i-result").innerHTML = ""; showMsg("i-msg", netMsg(e)); }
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
    const newPhone = normPhone($("e-phone").value);
    const newPin = normPin($("e-new-pin").value);
    busy($("e-save"), true);
    const res = await rpc("cr_update_profile", {
      p_phone: currentCraftsmanPhone, p_pin: currentCraftsmanPin,
      p_name: $("e-name").value.trim(), p_new_phone: newPhone,
      p_trade: $("e-trade").value, p_city: $("e-city").value, p_district: $("e-district").value,
      p_years: numVal($("e-years").value) || 0, p_bio: $("e-bio").value.trim(),
      p_price_from: $("e-price").value ? numVal($("e-price").value) : null,
      p_new_pin: newPin
    }).catch(e => ({error:"net", net:e}));
    busy($("e-save"), false);
    if (res.error === "net") showMsg("e-msg", netMsg(res.net));
    else if (res.error === "duplicate_phone") showMsg("e-msg", "الرقم ده متسجل عندنا قبل كده. استخدم رقم تاني.");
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
  hideMsg("a-msg"); busy($("a-btn"), true);
  try {
    const data = await httpPost(CFG.supabaseUrl + "/auth/v1/token?grant_type=password",
      { email: $("a-email").value.trim(), password: $("a-pass").value }, null);
    busy($("a-btn"), false);
    if (!data || !data.access_token) { showMsg("a-msg", "الإيميل أو كلمة السر غلط."); return; }
    adminToken = data.access_token;
    saveAdminToken(adminToken);
    loadAdmin();
  } catch (e) { busy($("a-btn"), false);
    showMsg("a-msg", e && (e.message === "offline" || e.message === "timeout") ? netMsg(e) : "الإيميل أو كلمة السر غلط."); }
});
let adminData = null, adminFilter = "all", adminUpdatedAt = "";
async function loadAdmin() {
  try {
    const data = await rpc("cr_admin_overview", {}, adminToken);
    if (data.error) { showMsg("a-msg", errText(data)); return; }
    adminData = data;
    try { adminUpdatedAt = new Date().toLocaleTimeString("ar-EG", {hour:"numeric", minute:"2-digit", second:"2-digit"}); }
    catch (e) { adminUpdatedAt = ""; }
    $("admin-login").style.display = "none";
    renderAdmin();
  } catch (e) { showMsg("a-msg", netMsg(e)); }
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
    '<button class="btn small" id="adm-refresh">تحديث الطلبات</button>' +
    (adminUpdatedAt ? '<span class="meta"> آخر تحديث: ' + esc(adminUpdatedAt) + "</span>" : "") +
    '<input id="adm-search" placeholder="ابحث باسم العميل أو رقمه">' +
    '<div class="filters">' + filters + '</div><div id="adm-jobs"></div></div>' +
    '<div class="card"><h2>الشكاوى</h2><div id="adm-complaints"></div></div>' +
    '<div class="card"><h2>التقييمات</h2><div id="adm-reviews"></div></div>' +
    '<div class="card"><h2>الصنايعية</h2><div id="adm-craftsmen"></div></div>' +
    '<button class="btn gray" id="adm-out">تسجيل الخروج</button>';
  renderAdminJobs("");
  $("adm-refresh").addEventListener("click", async e => { busy(e.target, true); await loadAdmin(); });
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
  document.querySelectorAll("[data-confirm]").forEach(b => b.addEventListener("click", () => decideComplaint(b.dataset.confirm, true, b)));
  document.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => decideComplaint(b.dataset.reject, false, b)));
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
    busy(b, true);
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
  if (q) { const np = normPhone(q);
    jobs = jobs.filter(j => j.client_name.indexOf(q) !== -1 ||
      (np && j.client_phone.indexOf(np) !== -1) || j.client_phone.indexOf(q) !== -1); }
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
    busy(b, true);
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
async function decideComplaint(id, confirm, btn) {
  busy(btn, true);
  await rpc("cr_admin_decide_complaint", { p_id: id, p_confirm: confirm }, adminToken).catch(() => null);
  loadAdmin();
}
if (adminToken) loadAdmin();
search();

// ===== التحديث التلقائي على نفس الرابط =====
// الصفحة تتحقق من version.json من غير كاش؛ لو فيه نسخة جديدة تتحدث مرة واحدة
// بس لما مفيش كتابة ولا إرسال جارٍ ولا نتيجة غير مؤكدة ولا تأكيد لسه ظاهر.
(function initAutoUpdate() {
  const current = String(window.CR_VERSION || "");
  if (!current) return;
  function attempted() { try { return sessionStorage.getItem("cr_update_attempted") || ""; } catch (e) { return ""; } }
  function setAttempted(v) { try { if (v) sessionStorage.setItem("cr_update_attempted", v); else sessionStorage.removeItem("cr_update_attempted"); } catch (e) {} }
  // أرقام النسخ تاريخ+وقت YYYYMMDDHHMM وأحياناً ثواني زيادة؛ قارنها كتاريخ مش كنص،
  // عشان علامة أقدم من المحملة (وصلنا وتجاوزناها) ما تتحسبش «عالقة».
  function cmpVer(a, b) {
    function norm(v) { const d = String(v || "").replace(/\D/g, ""); return d.length > 12 ? d.slice(0, 12) + d.slice(12, 14) : (d + "00").slice(0, 14); }
    const x = norm(a), y = norm(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  if (attempted() && cmpVer(attempted(), current) <= 0) setAttempted(""); // وصلنا للنسخة دي أو أحدث
  // علامة المحاولة في الرابط نفسه: تشتغل حتى لو المتصفح مانع التخزين خالص.
  // عالقة بس لو العلامة أحدث من المحملة؛ لو أقدم/مساوية يبقى التحديث وصل،
  // نشيل العلامة من الرابط من غير إعادة تحميل وما نعرضش أي شريط.
  function urlAttempt() {
    const m = /[?&]v=([^&#]+)/.exec(location.search || "");
    return m ? decodeURIComponent(m[1]) : "";
  }
  function cleanUrlMarker() {
    try {
      const q = (location.search || "").replace(/^\?/, "").split("&")
        .filter(p => p && p.split("=")[0] !== "v" && p.split("=")[0] !== "t").join("&");
      history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + (location.hash || ""));
    } catch (e) {}
  }
  let stuckVersion = "";
  if (urlAttempt() && cmpVer(urlAttempt(), current) > 0) stuckVersion = urlAttempt();
  else if (urlAttempt()) cleanUrlMarker();
  // تتبع الكتابة في خانات النص (طلب/مبلغ/بيانات) — الاختيارات لا تمنع التحديث
  document.addEventListener("input", e => {
    const t = e.target;
    if (!t || !t.tagName) return;
    const tag = t.tagName.toLowerCase();
    if (tag !== "input" && tag !== "textarea") return;
    const key = t.id || t.name || "field";
    if (String(t.value || "").trim()) CR_UPD.dirty[key] = true; else delete CR_UPD.dirty[key];
  }, true);
  // الشريط جوه الصفحة في أولها، مش ثابت فوق المحتوى، فعمره ما يغطي
  // خانة الموبايل ولا زر الإرسال مهما العميل نزّل لتحت
  function banner(show, stuck) {
    let b = document.getElementById("update-banner");
    if (!b && show) {
      b = document.createElement("div"); b.id = "update-banner";
      b.setAttribute("style", "background:#111827;color:#fff;border-radius:12px;padding:12px 14px;text-align:center;font-weight:700;margin-bottom:14px;line-height:1.9");
      const main = document.querySelector("main");
      if (main) main.insertBefore(b, main.firstChild); else document.body.appendChild(b);
    }
    if (!b) return;
    if (show && stuck) {
      b.innerHTML = "فيه تحديث جديد للمنصة والمتصفح لسه بيجيب النسخة القديمة." +
        '<br><button class="btn small" id="update-reload-btn">حدّث الصفحة</button>';
      const rb = document.getElementById("update-reload-btn");
      if (rb) rb.addEventListener("click", () => {
        location.replace(location.pathname + "?v=" + encodeURIComponent(stuckVersion) + "&t=" + Date.now());
      });
    } else if (show) {
      b.textContent = "فيه تحديث جديد للمنصة، هيتطبق لوحده لما تخلص اللي في إيدك.";
    }
    b.style.display = show ? "block" : "none";
  }
  if (stuckVersion) banner(true, true);
  function blocked() {
    if (CR_UPD.inFlight > 0 || CR_UPD.uncertain) return true;
    if (Date.now() < CR_UPD.holdUntil) return true;
    for (const k in CR_UPD.dirty) if (CR_UPD.dirty[k]) return true;
    const a = document.activeElement;
    if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA")) return true;
    return false;
  }
  function tryApply() {
    if (!CR_UPD.pending || cmpVer(CR_UPD.pending, current) <= 0) {
      CR_UPD.pending = ""; stuckVersion = ""; banner(false); return;
    }
    if (attempted() === CR_UPD.pending || stuckVersion === CR_UPD.pending) {
      // حارس الحلقة: جرّبنا النسخة دي مرة والمتصفح رجّع القديمة — نقف ونعرض زر يدوي
      stuckVersion = CR_UPD.pending; banner(true, true); return;
    }
    if (blocked()) { banner(true); setTimeout(tryApply, 2000); return; }
    banner(false);
    setAttempted(CR_UPD.pending);
    const sep = location.pathname.indexOf("?") >= 0 ? "&" : "?";
    location.replace(location.pathname + sep + "v=" + encodeURIComponent(CR_UPD.pending));
  }
  function check() {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", "version.json?t=" + Date.now(), true);
    try { xhr.setRequestHeader("Cache-Control", "no-cache"); } catch (e) {}
    xhr.timeout = 10000;
    xhr.onload = () => {
      try {
        const v = String(JSON.parse(xhr.responseText).version || "");
        if (!v) return;
        if (cmpVer(v, current) > 0) { CR_UPD.pending = v; tryApply(); }
        else {
          // النسخة المحملة هي الأحدث (أو version.json لسه كاش قديم):
          // مفيش تحديث مستني، فالشريط يختفي والعلامة تتمسح مهما كانت حالته قبل كدة.
          CR_UPD.pending = ""; stuckVersion = ""; banner(false);
          if (urlAttempt()) cleanUrlMarker();
        }
      } catch (e) {}
    };
    xhr.send();
  }
  window.CR_CHECK_UPDATE = check;
  setInterval(check, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  setTimeout(check, stuckVersion ? 300 : 5000); // لو الشريط ظاهر، أكّد بسرعة عشان ما يفضلش ثابت على الفاضي
})();
window.CR_APP_READY = true;
var wd = document.getElementById("load-warning"); if (wd) wd.style.display = "none";
