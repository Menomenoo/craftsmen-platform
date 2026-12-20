// ملف مولّد من app.src.js بصيغة ES5 للمتصفحات الداخلية والقديمة — عدّل app.src.js ثم أعد التوليد، لا تعدّل هنا مباشرة
// Promise بديلة للمتصفحات القديمة جداً (قبل Chrome 32) — لا تعمل لو Promise موجودة
if (typeof Promise === "undefined") {
  window.Promise = function (executor) {
    var state = 0, value, handlers = [];
    function settle(s, v) {
      if (state) return;
      if (v && typeof v.then === "function") { v.then(function (x) { settle(1, x); }, function (x) { settle(2, x); }); return; }
      state = s; value = v;
      setTimeout(function () { handlers.forEach(run); handlers = []; }, 0);
    }
    function run(h) {
      var cb = state === 1 ? h.onF : h.onR;
      if (typeof cb !== "function") { if (state === 1) h.resolve(value); else h.reject(value); return; }
      try { h.resolve(cb(value)); } catch (e) { h.reject(e); }
    }
    this.then = function (onF, onR) {
      return new Promise(function (resolve, reject) {
        var h = { onF: onF, onR: onR, resolve: resolve, reject: reject };
        if (state) setTimeout(function () { run(h); }, 0); else handlers.push(h);
      });
    };
    this["catch"] = function (onR) { return this.then(null, onR); };
    try { executor(function (v) { settle(1, v); }, function (v) { settle(2, v); }); }
    catch (e) { settle(2, e); }
  };
  Promise.resolve = function (v) { return new Promise(function (r) { r(v); }); };
  Promise.reject = function (v) { return new Promise(function (r, j) { j(v); }); };
}
"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
if (window.NodeList && !NodeList.prototype.forEach) {
    NodeList.prototype.forEach = function (cb) { for (var i = 0; i < this.length; i++)
        cb(this[i], i); };
}
var CFG = window.CR_CONFIG;
var $ = function (id) { return document.getElementById(id); };
var esc = function (s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]); }); };
var adminToken = "";
try {
    adminToken = sessionStorage.getItem("cr_admin_token") || "";
}
catch (e) {
    adminToken = "";
}
function saveAdminToken(v) { try {
    if (v)
        sessionStorage.setItem("cr_admin_token", v);
    else
        sessionStorage.removeItem("cr_admin_token");
}
catch (e) { } }
var currentCraftsmanPhone = "";
var currentCraftsmanPin = "";
var currentJob = null;
var reviewStars = 0;
// أرقام عربية (٠١٢٣) وفارسية ومسافات وبادئة +20 كلها تتحول لصيغة واحدة
function normDigits(v) {
    return String(v === null || v === undefined ? "" : v)
        .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
        .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); });
}
function normPhone(v) {
    var d = normDigits(v).replace(/[^0-9+]/g, "");
    if (d.indexOf("+20") === 0)
        d = "0" + d.slice(3);
    else if (d.indexOf("0020") === 0)
        d = "0" + d.slice(4);
    else if (d.indexOf("20") === 0 && d.length === 12)
        d = "0" + d.slice(2);
    return d.replace(/\+/g, "");
}
function normPin(v) { return normDigits(v).replace(/[^0-9]/g, ""); }
function numVal(v) { var n = parseInt(normDigits(v).replace(/[^0-9-]/g, ""), 10); return isNaN(n) ? null : n; }
function storageGet(k) { try {
    return localStorage.getItem(k) || "";
}
catch (e) {
    return "";
} }
function storageSet(k, v) { try {
    if (v)
        localStorage.setItem(k, v);
    else
        localStorage.removeItem(k);
}
catch (e) { } }
// طلب معلّق: نحتفظ بمعرّف المحاولة بس — من غير اسم العميل أو رقمه أو وصف الشغل —
// عشان لو الصفحة اتقفلت قبل التأكيد نقدر نتحقق من السيرفر من غير طلب مكرر
function pendingAttempt() { return storageGet("cr_pending_attempt"); }
function setPendingAttempt(id) { storageSet("cr_pending_attempt", id || ""); }
// بعد نجاح التحقق: الطلب مسجّل بالفعل — نقفل الإرسال للمحاولة دي لحد ما العميل
// يختار صراحة «ابدأ طلب جديد»، عشان نفس البيانات ما تعملش طلب مكرر
// التأكيد مربوط بالطلب والصنايعي بتاعه بس: فتح ملف صنايعي تاني يفتح نموذج عادي
var verified = null; // { order_no, craftsman_id }
var currentProfileId = "";
function verifiedForCurrent() {
    return !!(verified && verified.craftsman_id !== "" && verified.craftsman_id !== null &&
        verified.craftsman_id !== undefined && String(verified.craftsman_id) === String(currentProfileId));
}
function applyVerifiedLock(keepBox) {
    var sendBtn = document.getElementById("req-send");
    var box = document.getElementById("pending-check");
    // صندوق تأكيد الطلب القديم يظهر بس مع صنايعي الطلب نفسه (أو قبل فتح أي ملف)
    if (box && verified && !keepBox)
        box.style.display = (!currentProfileId || verifiedForCurrent()) ? "block" : "none";
    if (!sendBtn)
        return;
    if (!verifiedForCurrent()) {
        // صنايعي تاني: نموذج عادي من غير رسالة أو رقم أو قفل من الطلب القديم
        sendBtn.disabled = false;
        var done0 = document.getElementById("req-done");
        if (done0 && done0.innerHTML.indexOf("مسجّل بالفعل") >= 0)
            done0.innerHTML = "";
        return;
    }
    sendBtn.disabled = true;
    // الإشعار وزر الإرسال المقفول يبانوا من غير ما العميل يفتح الفورم المطوي
    var form = document.getElementById("req-form");
    if (form)
        form.style.display = "block";
    var openBtn = document.getElementById("req-open");
    if (openBtn)
        openBtn.style.display = "none";
    hideMsg("req-msg");
    var done = document.getElementById("req-done");
    if (done)
        done.innerHTML =
            '<div class="msg ok">طلبك مسجّل بالفعل برقم <b>' + verified.order_no + "</b>، مش محتاج تبعته تاني.</div>" +
                '<button class="btn" id="req-new">ابدأ طلب جديد</button>';
    var nb = document.getElementById("req-new");
    if (nb)
        nb.addEventListener("click", startNewRequest);
}
function startNewRequest() {
    var wasForCurrent = verifiedForCurrent();
    verified = null;
    var box = document.getElementById("pending-check");
    if (box)
        box.style.display = "none";
    if (!wasForCurrent)
        return; // ما نلمسش نموذج صنايعي تاني
    var sendBtn = document.getElementById("req-send");
    if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.style.display = "";
    }
    var done = document.getElementById("req-done");
    if (done)
        done.innerHTML = "";
    var desc = document.getElementById("req-desc");
    if (desc) {
        desc.value = "";
        desc.focus();
    }
    if (document.getElementById("req-msg"))
        hideMsg("req-msg");
}
// حالة التحديث التلقائي: إرسال جارٍ / كتابة / نتيجة غير مؤكدة / تأكيد لسه ظاهر
var CR_UPD = { inFlight: 0, dirty: {}, holdUntil: 0, uncertain: false, pending: "" };
window.CR_UPD = CR_UPD;
// طلب شبكة بـ XMLHttpRequest عشان يشتغل في المتصفحات الداخلية والقديمة، مع مهلة واضحة
function httpPost(url, body, token) {
    CR_UPD.inFlight++;
    return new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        var settled = false;
        var done = function (fn) { return function (v) { if (!settled) {
            settled = true;
            CR_UPD.inFlight--;
        } fn(v); }; };
        resolve = done(resolve);
        reject = done(reject);
        xhr.open("POST", url, true);
        xhr.setRequestHeader("Content-Type", "application/json");
        xhr.setRequestHeader("apikey", CFG.supabasePublishableKey);
        if (token !== null)
            xhr.setRequestHeader("Authorization", "Bearer " + (token || CFG.supabasePublishableKey));
        xhr.timeout = 25000;
        xhr.onload = function () {
            var data = null;
            try {
                data = JSON.parse(xhr.responseText);
            }
            catch (e) { }
            if (xhr.status >= 200 && xhr.status < 300)
                resolve(data);
            else {
                var err = new Error("rpc_" + xhr.status);
                err.data = data;
                reject(err);
            }
        };
        xhr.onerror = function () { return reject(new Error("offline")); };
        xhr.ontimeout = function () { return reject(new Error("timeout")); };
        xhr.send(JSON.stringify(body || {}));
    });
}
function rpc(fn, args, token) { return httpPost(CFG.supabaseUrl + "/rest/v1/rpc/" + fn, args || {}, token); }
// معرّف ثابت لمحاولة إرسال الطلب: إعادة الإرسال بعد قطع النت ترجع نفس رقم الطلب
function newAttemptId() {
    try {
        if (window.crypto && crypto.randomUUID)
            return crypto.randomUUID();
    }
    catch (e) { }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0, v = c === "x" ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}
function netMsg(e) {
    if (e && e.message === "timeout")
        return "النت بطيء والطلب أخد وقت طويل. تأكد من الشبكة وحاول تاني.";
    if (e && e.message === "offline")
        return "مفيش اتصال بالنت دلوقتي. تأكد من الشبكة وحاول تاني.";
    return "حصلت مشكلة مؤقتة. حاول تاني بعد شوية.";
}
// منع الضغط المكرر على شبكة بطيئة
function busy(btn, on) {
    if (!btn)
        return;
    if (on) {
        if (!btn.dataset.label)
            btn.dataset.label = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = "جاري… استنى ثواني";
    }
    else {
        btn.disabled = false;
        if (btn.dataset.label)
            btn.innerHTML = btn.dataset.label;
    }
}
function showMsg(id, text, kind) {
    var el = $(id);
    el.className = "msg " + (kind || "error");
    el.innerHTML = text;
}
function hideMsg(id) { $(id).className = "msg"; $(id).innerHTML = ""; }
var ERRORS = {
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
    if (e && e.error && ERRORS[e.error])
        return ERRORS[e.error];
    return "حصلت مشكلة مؤقتة. حاول تاني بعد شوية.";
}
function starsHtml(n) {
    var full = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    var out = "";
    for (var i = 0; i < 5; i++)
        out += i < full ? "★" : "☆";
    return '<span class="stars">' + out + "</span>";
}
function fmtDate(s) {
    try {
        return new Date(s).toLocaleDateString("ar-EG", { day: "numeric", month: "short", year: "numeric" });
    }
    catch (e) {
        return "";
    }
}
function statusText(j) {
    if (j.status === "done")
        return '<span class="status done">تمت</span>';
    if (j.status === "cancelled")
        return '<span class="status cancelled">ملغي</span>';
    if (j.stale)
        return '<span class="status stale">معلق</span>';
    return '<span class="status new">جديد</span>';
}
// التنقل
document.querySelectorAll("nav button").forEach(function (b) { return b.addEventListener("click", function () { return goTab(b.dataset.tab); }); });
function goTab(name) {
    document.querySelectorAll(".tab").forEach(function (t) { return t.classList.remove("active"); });
    $("tab-" + name).classList.add("active");
    document.querySelectorAll("nav button").forEach(function (b) {
        if (b.dataset.tab === name)
            b.classList.add("active");
        else
            b.classList.remove("active");
    });
    window.scrollTo(0, 0);
}
// تعبئة القوائم
function fillSelect(id, items, firstLabel) {
    var el = $(id);
    el.innerHTML = (firstLabel ? '<option value="">' + firstLabel + "</option>" : "") +
        items.map(function (x) { return '<option value="' + esc(x) + '">' + esc(x) + "</option>"; }).join("");
}
function fillDistricts(cityId, districtId, firstLabel) {
    var city = $(cityId).value;
    fillSelect(districtId, window.CR_CITIES[city] || [], firstLabel);
}
fillSelect("s-city", Object.keys(window.CR_CITIES), "كل المدن");
fillSelect("s-district", [], "كل المناطق");
fillSelect("s-trade", window.CR_TRADES, "كل المهن");
fillSelect("r-trade", window.CR_TRADES, "اختر المهنة");
fillSelect("r-city", Object.keys(window.CR_CITIES), "اختر المدينة");
fillSelect("r-district", [], "اختر المنطقة أولاً");
$("s-city").addEventListener("change", function () { return fillDistricts("s-city", "s-district", "كل المناطق"); });
$("r-city").addEventListener("change", function () { return fillDistricts("r-city", "r-district", "اختر المنطقة"); });
// البحث
$("s-btn").addEventListener("click", search);
if ($("s-name"))
    $("s-name").addEventListener("keydown", function (e) { if (e.key === "Enter")
        search(); });
function search() {
    return __awaiter(this, void 0, void 0, function () {
        var list, q_1, pin_1, check_1, flame_1, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if ($("s-btn").disabled)
                        return [2 /*return*/];
                    busy($("s-btn"), true);
                    hideMsg("s-msg");
                    $("profile").innerHTML = "";
                    $("s-results").innerHTML = '<div class="card empty">جاري البحث…</div>';
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, rpc("cr_search", {
                            p_city: $("s-city").value, p_district: $("s-district").value, p_trade: $("s-trade").value
                        })];
                case 2:
                    list = _a.sent();
                    q_1 = ($("s-name") ? $("s-name").value.trim() : "");
                    if (q_1)
                        list = list.filter(function (c) { return (c.name || "").indexOf(q_1) !== -1; });
                    busy($("s-btn"), false);
                    if (!list.length) {
                        $("s-results").innerHTML = '<div class="card empty">لسه مفيش صنايعية مسجلين في الاختيار ده.<br>جرّب مدينة أو مهنة تانية، أو ارجع قريب — التسجيل مفتوح وبيزيد كل يوم.</div>';
                        return [2 /*return*/];
                    }
                    pin_1 = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>';
                    check_1 = '<svg class="ic green-ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>';
                    flame_1 = '<span class="flame"><svg viewBox="0 0 24 24"><path d="M12 3c1 3-2 4.5-2 7a2.5 2.5 0 0 0 5 0c0-1-.5-2-1-3 2 1.5 3.5 4 3.5 6.5A5.5 5.5 0 0 1 12 19a5.5 5.5 0 0 1-5.5-5.5C6.5 8 10 6 12 3Z"/></svg></span>';
                    $("s-results").innerHTML = list.map(function (c) {
                        return '<div class="card craftsman" data-id="' + c.id + '">' +
                            '<div class="avatar-wrap"><div class="avatar">' + esc((c.name || "ص").trim().charAt(0)) + "</div>" + flame_1 + "</div>" +
                            '<div class="cbody"><h3>' + esc(c.name) + "</h3>" +
                            '<div class="trade">' + esc(c.trade) + "</div>" +
                            '<div class="meta loc">' + pin_1 + esc(c.city) + " — " + esc(c.district) + "</div></div>" +
                            // التقييم والشغلانات التامة في سطر واحد جنب بعض بعرض الكارت زي نسخة Muse بالظبط
                            '<div class="meta stats-row"><span>' + starsHtml(c.rating) + " " + (Number(c.rating) || 0) +
                            " (" + c.reviews_count + " تقييم)</span>" +
                            '<span class="done-line">' + check_1 + c.done_count + " شغلانة منتهية</span></div>" +
                            (c.years ? '<div class="meta card-extra">خبرة ' + c.years + " سنة</div>" : "") +
                            (c.bio ? '<p class="bio card-extra">' + esc(c.bio) + "</p>" : "") +
                            (c.price_from ? '<div class="meta card-extra">الأجر يبدأ من <span class="price">' + c.price_from + " جنيه</span></div>" : "") +
                            // الزرين تحت الكارت بعرضه كله زي نسخة Muse، مش محصورين جنب الصورة
                            '<div class="card-btns"><button class="btn card-order" data-id="' + c.id + '">اطلب دلوقتي</button>' +
                            '<button class="btn secondary card-profile" data-id="' + c.id + '">عرض الملف</button></div>' +
                            "</div>";
                    }).join("");
                    document.querySelectorAll(".card-order").forEach(function (el) {
                        return el.addEventListener("click", function (ev) { ev.stopPropagation(); openProfile(el.dataset.id, true); });
                    });
                    document.querySelectorAll(".card-profile").forEach(function (el) {
                        return el.addEventListener("click", function (ev) { ev.stopPropagation(); openProfile(el.dataset.id, false); });
                    });
                    return [3 /*break*/, 4];
                case 3:
                    e_1 = _a.sent();
                    busy($("s-btn"), false);
                    $("s-results").innerHTML = "";
                    showMsg("s-msg", netMsg(e_1));
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    });
}
// ملف الصنايعي: عرض فقط، ونموذج الطلب بعد الضغط، والاتصال مخفي لحد إرسال الطلب
function openProfile(id, openRequest) {
    return __awaiter(this, void 0, void 0, function () {
        var data, c, html, openBtn_1, sendBtn_1, attemptId_1, e_2;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    currentProfileId = id;
                    $("profile").innerHTML = '<div class="card empty">جاري التحميل…</div>';
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, rpc("cr_profile", { p_id: id })];
                case 2:
                    data = _a.sent();
                    if (data.error) {
                        $("profile").innerHTML = "";
                        showMsg("s-msg", errText(data));
                        return [2 /*return*/];
                    }
                    c = data.craftsman;
                    html = '<div class="card"><h2>' + esc(c.name) + ' <span class="badge">' + esc(c.trade) + "</span></h2>" +
                        '<div class="meta">' + esc(c.city) + " — " + esc(c.district) +
                        (c.years ? " · خبرة " + c.years + " سنة" : "") + "</div>" +
                        '<div class="meta">' + starsHtml(c.rating) + " " + (Number(c.rating) || 0) +
                        " (" + c.reviews_count + " تقييم) · " + c.done_count + " شغلانة تمت</div>" +
                        (c.price_from ? '<div class="meta">الأجر يبدأ من <span class="price">' + c.price_from + " جنيه</span></div>" : "") +
                        (c.bio ? '<p style="margin-top:10px;line-height:1.9">' + esc(c.bio) + "</p>" : "");
                    if (c.suspended) {
                        html += '<div class="msg info">الحساب موقوف ومش بيستقبل طلبات دلوقتي.</div>';
                    }
                    else {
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
                        html += "<h2 style='margin-top:18px'>تقييمات العملاء</h2>" + data.reviews.map(function (r) {
                            return '<div class="review">' + starsHtml(r.stars) +
                                (r.comment ? "<div style='line-height:1.8'>" + esc(r.comment) + "</div>" : "") +
                                '<div class="meta">' + fmtDate(r.created_at) + "</div></div>";
                        }).join("");
                    }
                    html += "</div>";
                    $("profile").innerHTML = html;
                    try {
                        $("profile").scrollIntoView();
                    }
                    catch (e) { }
                    openBtn_1 = $("req-open");
                    if (openBtn_1)
                        openBtn_1.addEventListener("click", function () {
                            $("req-form").style.display = "block";
                            openBtn_1.style.display = "none";
                        });
                    if (openRequest && openBtn_1)
                        openBtn_1.click();
                    sendBtn_1 = $("req-send");
                    attemptId_1 = "";
                    applyVerifiedLock();
                    if (sendBtn_1)
                        sendBtn_1.addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
                            var box, payload, res, e1_1, waText, e_3;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        if (verifiedForCurrent()) {
                                            applyVerifiedLock();
                                            return [2 /*return*/];
                                        }
                                        hideMsg("req-msg");
                                        if (!attemptId_1 && pendingAttempt()) {
                                            renderPendingCheck();
                                            showMsg("req-msg", "عندك طلب سابق لسه بنتحقق منه. اضغط «تحقق من الطلب المعلّق» الأول، وبعدها ابعت الشغلانة دي.");
                                            box = document.getElementById("pending-check");
                                            if (box)
                                                try {
                                                    box.scrollIntoView();
                                                }
                                                catch (e) { }
                                            return [2 /*return*/];
                                        }
                                        busy(sendBtn_1, true);
                                        if (!attemptId_1)
                                            attemptId_1 = newAttemptId();
                                        setPendingAttempt(attemptId_1); // قبل الإرسال، عشان قفل الصفحة ما يضيّعش المحاولة
                                        payload = {
                                            p_craftsman_id: id,
                                            p_client_name: $("req-name").value.trim(),
                                            p_client_phone: normPhone($("req-phone").value),
                                            p_description: $("req-desc").value.trim(),
                                            p_attempt_id: attemptId_1
                                        };
                                        _a.label = 1;
                                    case 1:
                                        _a.trys.push([1, 7, , 8]);
                                        res = void 0;
                                        _a.label = 2;
                                    case 2:
                                        _a.trys.push([2, 4, , 6]);
                                        return [4 /*yield*/, rpc("cr_create_job", payload)];
                                    case 3:
                                        res = _a.sent();
                                        return [3 /*break*/, 6];
                                    case 4:
                                        e1_1 = _a.sent();
                                        return [4 /*yield*/, rpc("cr_create_job", payload)];
                                    case 5:
                                        res = _a.sent();
                                        return [3 /*break*/, 6];
                                    case 6:
                                        if (res.error) {
                                            if (res.error !== "attempt_mismatch")
                                                setPendingAttempt("");
                                            else {
                                                attemptId_1 = "";
                                                renderPendingCheck();
                                            } // بعد التحقق، الإرسال الصريح بمعرّف جديد
                                            showMsg("req-msg", errText(res));
                                            busy(sendBtn_1, false);
                                            return [2 /*return*/];
                                        }
                                        setPendingAttempt("");
                                        renderPendingCheck();
                                        waText = encodeURIComponent("أهلاً " + res.craftsman_name + "، أنا " + $("req-name").value.trim() +
                                            " وطلبت شغلانة من منصة الصنايعية، رقم الطلب " + res.order_no +
                                            ". الشغلانة: " + $("req-desc").value.trim());
                                        $("req-done").innerHTML =
                                            '<div class="msg ok">طلبك اتسجل برقم <b>' + res.order_no + "</b>. احفظ الرقم ده عشان تتابع طلبك من «طلباتي».</div>" +
                                                '<a class="bigcall" href="tel:' + esc(res.craftsman_phone) + '">لازم تتصل بالصنايعي دلوقتي<br>' + esc(res.craftsman_phone) + "</a>" +
                                                '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/2' + esc(res.craftsman_phone) + "?text=" + waText + '">أو ابعتله واتساب</a>' +
                                                '<p class="meta" style="margin-top:10px">كلم الصنايعي واتفقوا على السعر قبل ما يتحرك. وبعد ما الشغل يخلص، ادخل «طلباتي» برقم الطلب وموبايلك وقولنا الشغلانة تمت ولا اتلغت، وقيّم الصنايعي.</p>';
                                        sendBtn_1.style.display = "none";
                                        CR_UPD.uncertain = false;
                                        CR_UPD.dirty = {};
                                        CR_UPD.holdUntil = Date.now() + 8000;
                                        return [3 /*break*/, 8];
                                    case 7:
                                        e_3 = _a.sent();
                                        CR_UPD.uncertain = true;
                                        showMsg("req-msg", "النت قطع ومش متأكدين الطلب اتحفظ ولا لا. اضغط «ابعت الطلب» تاني — لو كان اتحفظ هيرجعلك نفس رقم الطلب ومش هيتعمل طلب مكرر.");
                                        busy(sendBtn_1, false);
                                        return [3 /*break*/, 8];
                                    case 8: return [2 /*return*/];
                                }
                            });
                        }); });
                    return [3 /*break*/, 4];
                case 3:
                    e_2 = _a.sent();
                    $("profile").innerHTML = "";
                    showMsg("s-msg", netMsg(e_2));
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    });
}
// التحقق من طلب معلّق: الصفحة اتقفلت قبل ما نعرف الطلب اتحفظ ولا لا
function renderPendingCheck() {
    var _this = this;
    var box = document.getElementById("pending-check");
    if (!pendingAttempt()) {
        if (box)
            box.style.display = "none";
        return;
    }
    if (!box) {
        box = document.createElement("div");
        box.id = "pending-check";
        box.className = "card";
        var main = document.querySelector("main");
        main.insertBefore(box, main.firstChild);
    }
    box.style.display = "block";
    box.innerHTML = "<h2>عندك طلب لسه بنتحقق منه</h2>" +
        '<p class="meta" style="line-height:1.9">بعت طلب قبل كده والصفحة اتقفلت قبل ما يوصلك التأكيد. ' +
        "اتحقق منه الأول عشان ما يتعملش طلب مكرر.</p>" +
        '<button class="btn" id="pending-check-btn">تحقق من الطلب المعلّق</button>' +
        '<div class="msg" id="pending-check-msg"></div><div id="pending-check-done"></div>';
    $("pending-check-btn").addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
        var btn, res, h, p, e_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    btn = $("pending-check-btn");
                    busy(btn, true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, rpc("cr_attempt_status", { p_attempt_id: pendingAttempt() })];
                case 2:
                    res = _a.sent();
                    busy(btn, false);
                    if (res.error === "not_found") {
                        // السيرفر أكد إنه ما اتسجلش — ما نبعتش جديد لوحدنا، العميل يقرر
                        showMsg("pending-check-msg", "السيرفر أكد إن الطلب ده ما اتسجلش. تقدر تبعت طلب جديد بنفسك من ملف الصنايعي.", "info");
                        setPendingAttempt("");
                        btn.textContent = "تمام، فهمت";
                        btn.onclick = function () { return renderPendingCheck(); };
                        return [2 /*return*/];
                    }
                    if (res.error) {
                        showMsg("pending-check-msg", errText(res));
                        return [2 /*return*/];
                    }
                    setPendingAttempt("");
                    CR_UPD.uncertain = false;
                    verified = { order_no: res.order_no,
                        craftsman_id: (res.craftsman_id !== undefined && res.craftsman_id !== null) ? res.craftsman_id : currentProfileId };
                    hideMsg("pending-check-msg");
                    h = box.querySelector("h2");
                    if (h)
                        h.textContent = "طلبك مسجّل بالفعل";
                    p = box.querySelector("p");
                    if (p)
                        p.style.display = "none";
                    $("pending-check-done").innerHTML =
                        '<div class="msg ok">طلبك مسجّل بالفعل برقم <b>' + res.order_no + "</b>، مش محتاج تبعته تاني.</div>" +
                            '<a class="bigcall" href="tel:' + esc(res.craftsman_phone) + '">لازم تتصل بالصنايعي دلوقتي<br>' + esc(res.craftsman_phone) + "</a>" +
                            '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/2' + esc(res.craftsman_phone) + '">أو ابعتله واتساب</a>' +
                            '<button class="btn" id="pending-new-btn">ابدأ طلب جديد</button>';
                    $("pending-new-btn").addEventListener("click", startNewRequest);
                    btn.style.display = "none";
                    applyVerifiedLock(true); // يقفل زر إرسال شغلانة نفس الصنايعي بس، ويشيل رسالة إعادة الإرسال
                    return [3 /*break*/, 4];
                case 3:
                    e_4 = _a.sent();
                    busy(btn, false);
                    CR_UPD.uncertain = true;
                    showMsg("pending-check-msg", "النت قطع ولسه مش متأكدين الطلب اتسجل ولا لا. ما تبعتش طلب جديد، وحاول التحقق تاني لما النت يرجع.");
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); });
}
renderPendingCheck();
// تسجيل صنايعي
$("r-btn").addEventListener("click", function () { return __awaiter(void 0, void 0, void 0, function () {
    var price, res, e_5;
    return __generator(this, function (_a) {
        switch (_a.label) {
            case 0:
                hideMsg("r-msg");
                if (!$("r-trade").value) {
                    showMsg("r-msg", "اختر مهنتك.");
                    return [2 /*return*/];
                }
                if (!$("r-city").value || !$("r-district").value) {
                    showMsg("r-msg", "اختر المدينة والمنطقة اللي بتشتغل فيها.");
                    return [2 /*return*/];
                }
                if (normPin($("r-pin").value) !== normPin($("r-pin2").value)) {
                    showMsg("r-msg", "الرقم السري وتأكيده مش زي بعض. اكتبه تاني في الخانتين.");
                    return [2 /*return*/];
                }
                busy($("r-btn"), true);
                _a.label = 1;
            case 1:
                _a.trys.push([1, 3, , 4]);
                price = $("r-price").value ? numVal($("r-price").value) : null;
                return [4 /*yield*/, rpc("cr_register", {
                        p_name: $("r-name").value.trim(), p_phone: normPhone($("r-phone").value), p_pin: normPin($("r-pin").value),
                        p_trade: $("r-trade").value, p_city: $("r-city").value,
                        p_district: $("r-district").value, p_years: numVal($("r-years").value) || 0,
                        p_bio: $("r-bio").value.trim(), p_price_from: price
                    })];
            case 2:
                res = _a.sent();
                if (res.error === "duplicate_phone") {
                    showMsg("r-msg", "الرقم ده متسجل عندنا قبل كده. سجل دخول بحسابك، أو استخدم رقم تاني." +
                        '<br><button class="btn small" onclick="goTab(\'inbox\')">تسجيل الدخول</button>');
                }
                else if (res.error) {
                    showMsg("r-msg", errText(res));
                }
                else {
                    $("i-phone").value = normPhone($("r-phone").value);
                    $("i-pin").value = normPin($("r-pin").value);
                    storageSet("cr_phone", $("i-phone").value);
                    showMsg("r-msg", "تم تسجيلك بنجاح. ملفك بقى ظاهر للعملاء في منطقتك، وطلباتك هتلاقيها في «طلبات واردة» برقم موبايلك ورقمك السري." +
                        '<br><button class="btn small" onclick="goTab(\'inbox\')">افتح طلبات واردة</button>', "ok");
                }
                return [3 /*break*/, 4];
            case 3:
                e_5 = _a.sent();
                showMsg("r-msg", netMsg(e_5));
                return [3 /*break*/, 4];
            case 4:
                busy($("r-btn"), false);
                return [2 /*return*/];
        }
    });
}); });
window.goTab = goTab;
if (storageGet("cr_phone"))
    $("i-phone").value = storageGet("cr_phone");
// طلباتي
$("m-btn").addEventListener("click", loadMyJob);
function loadMyJob() {
    return __awaiter(this, void 0, void 0, function () {
        var order, phone, j, html, t, doneBtn, cancelBtn, revBtn_1, compBtn_1, e_6;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if ($("m-btn").disabled)
                        return [2 /*return*/];
                    hideMsg("m-msg");
                    $("m-result").innerHTML = "";
                    order = normDigits($("m-order").value).replace(/[^0-9]/g, ""), phone = normPhone($("m-phone").value);
                    if (!order) {
                        showMsg("m-msg", "اكتب رقم الطلب اللي ظهرلك لما بعت الطلب.");
                        return [2 /*return*/];
                    }
                    if (!phone) {
                        showMsg("m-msg", "اكتب رقم موبايلك اللي طلبت بيه.");
                        return [2 /*return*/];
                    }
                    busy($("m-btn"), true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, rpc("cr_my_job", { p_order_no: parseInt(order, 10), p_phone: phone })];
                case 2:
                    j = _a.sent();
                    busy($("m-btn"), false);
                    if (j.error) {
                        showMsg("m-msg", "مش لقينا طلب بالرقم والموبايل دول مع بعض. تأكد منهم وحاول تاني.");
                        return [2 /*return*/];
                    }
                    currentJob = j;
                    html = '<div class="card"><h2>طلب رقم ' + j.order_no + " — " + statusText(j) + "</h2>" +
                        '<div class="meta">الصنايعي: ' + esc(j.craftsman_name) + " (" + esc(j.craftsman_trade) + ") · " + fmtDate(j.created_at) + "</div>" +
                        '<p style="line-height:1.9;margin-top:8px">' + esc(j.description) + "</p>";
                    if (j.status === "done")
                        html += '<div class="meta">المبلغ المدفوع: <b>' + j.amount + " جنيه</b></div>";
                    if (j.stale)
                        html += '<div class="msg info">الطلب ده معلق من أكتر من يومين. لو الشغل خلص أو اتلغى، اقفله من تحت عشان الصنايعي يقدر يستقبل طلبات جديدة.</div>';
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
                            [1, 2, 3, 4, 5].map(function (n) { return '<button class="starbtn" data-n="' + n + '">★</button>'; }).join("") + "</div>" +
                            "<label>تعليقك (اختياري)</label><textarea id='m-comment' placeholder='رأيك في الشغل والتعامل'></textarea>" +
                            '<button class="btn" id="m-review">ابعت التقييم</button>';
                    }
                    if (j.complaint_status) {
                        t = { pending: "شكواك قيد المراجعة.", confirmed: "شكواك اتأكدت واتسجلت على الصنايعي.", rejected: "شكواك اتراجعت وما اتحسبتش." }[j.complaint_status];
                        html += '<div class="msg info">' + t + "</div>";
                    }
                    else {
                        html += "<h2 style='margin-top:18px'>عندك شكوى؟</h2>" +
                            "<textarea id='m-complaint' placeholder='اكتب اللي حصل بالتفصيل'></textarea>" +
                            '<button class="btn gray" id="m-complain">ابعت الشكوى</button>';
                    }
                    html += '<div class="msg" id="m-action-msg"></div></div>';
                    $("m-result").innerHTML = html;
                    doneBtn = $("m-done"), cancelBtn = $("m-cancel");
                    if (doneBtn)
                        doneBtn.addEventListener("click", function () { return closeJob("done"); });
                    if (cancelBtn)
                        cancelBtn.addEventListener("click", function () { return closeJob("cancelled"); });
                    document.querySelectorAll("#m-stars .starbtn").forEach(function (b) { return b.addEventListener("click", function () {
                        reviewStars = parseInt(b.dataset.n, 10);
                        document.querySelectorAll("#m-stars .starbtn").forEach(function (x) {
                            return x.classList.toggle("on", parseInt(x.dataset.n, 10) <= reviewStars);
                        });
                    }); });
                    revBtn_1 = $("m-review");
                    if (revBtn_1)
                        revBtn_1.addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
                            var res;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        if (!reviewStars) {
                                            showMsg("m-action-msg", "اختر عدد النجوم الأول.");
                                            return [2 /*return*/];
                                        }
                                        busy(revBtn_1, true);
                                        return [4 /*yield*/, rpc("cr_review", { p_order_no: currentJob.order_no, p_phone: phone,
                                                p_stars: reviewStars, p_comment: $("m-comment").value.trim() }).catch(function (e) { return ({ error: "net", net: e }); })];
                                    case 1:
                                        res = _a.sent();
                                        busy(revBtn_1, false);
                                        if (!(res.error === "net")) return [3 /*break*/, 2];
                                        showMsg("m-action-msg", netMsg(res.net));
                                        return [3 /*break*/, 5];
                                    case 2:
                                        if (!res.error) return [3 /*break*/, 3];
                                        showMsg("m-action-msg", errText(res));
                                        return [3 /*break*/, 5];
                                    case 3: return [4 /*yield*/, loadMyJob()];
                                    case 4:
                                        _a.sent();
                                        showMsg("m-action-msg", "شكراً، تقييمك اتسجل.", "ok");
                                        _a.label = 5;
                                    case 5: return [2 /*return*/];
                                }
                            });
                        }); });
                    compBtn_1 = $("m-complain");
                    if (compBtn_1)
                        compBtn_1.addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
                            var res;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        busy(compBtn_1, true);
                                        return [4 /*yield*/, rpc("cr_complaint", { p_order_no: currentJob.order_no, p_phone: phone,
                                                p_text: $("m-complaint").value.trim() }).catch(function (e) { return ({ error: "net", net: e }); })];
                                    case 1:
                                        res = _a.sent();
                                        busy(compBtn_1, false);
                                        if (!(res.error === "net")) return [3 /*break*/, 2];
                                        showMsg("m-action-msg", netMsg(res.net));
                                        return [3 /*break*/, 5];
                                    case 2:
                                        if (!res.error) return [3 /*break*/, 3];
                                        showMsg("m-action-msg", errText(res));
                                        return [3 /*break*/, 5];
                                    case 3: return [4 /*yield*/, loadMyJob()];
                                    case 4:
                                        _a.sent();
                                        showMsg("m-action-msg", "شكواك وصلت وقيد المراجعة.", "ok");
                                        _a.label = 5;
                                    case 5: return [2 /*return*/];
                                }
                            });
                        }); });
                    return [3 /*break*/, 4];
                case 3:
                    e_6 = _a.sent();
                    busy($("m-btn"), false);
                    showMsg("m-msg", netMsg(e_6));
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function closeJob(outcome) {
    return __awaiter(this, void 0, void 0, function () {
        var phone, amount, payload, res, chk;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    phone = normPhone($("m-phone").value);
                    amount = outcome === "done" ? numVal($("m-amount").value) : null;
                    if (outcome === "done" && (amount === null || amount <= 0)) {
                        showMsg("m-action-msg", "اكتب المبلغ اللي دفعته للصنايعي.");
                        return [2 /*return*/];
                    }
                    busy($("m-done"), true);
                    busy($("m-cancel"), true);
                    payload = { p_order_no: currentJob.order_no, p_phone: phone,
                        p_outcome: outcome, p_amount: amount };
                    return [4 /*yield*/, rpc("cr_close_job", payload).catch(function (e) { return ({ error: "net", net: e }); })];
                case 1:
                    res = _a.sent();
                    if (!(res.error === "net")) return [3 /*break*/, 3];
                    return [4 /*yield*/, rpc("cr_close_job", payload).catch(function (e) { return ({ error: "net", net: e }); })];
                case 2:
                    // إعادة نفس الإغلاق آمنة: السيرفر يرجع المسجل من غير رسم تاني
                    res = _a.sent();
                    _a.label = 3;
                case 3:
                    busy($("m-done"), false);
                    busy($("m-cancel"), false);
                    if (!(res.error === "net")) return [3 /*break*/, 8];
                    return [4 /*yield*/, rpc("cr_my_job", { p_order_no: currentJob.order_no, p_phone: phone })
                            .catch(function () { return null; })];
                case 4:
                    chk = _a.sent();
                    if (!(chk && !chk.error && chk.status !== "new")) return [3 /*break*/, 6];
                    CR_UPD.uncertain = false;
                    CR_UPD.dirty = {};
                    CR_UPD.holdUntil = Date.now() + 8000;
                    return [4 /*yield*/, loadMyJob()];
                case 5:
                    _a.sent();
                    showMsg("m-action-msg", "طلب رقم " + chk.order_no + " اتقفل واتسجل على السيرفر" +
                        (chk.status === "done" ? " بمبلغ " + chk.amount + " جنيه." : " كملغي."), "ok");
                    return [3 /*break*/, 7];
                case 6:
                    CR_UPD.uncertain = true;
                    showMsg("m-action-msg", "النت قطع ومش متأكدين الإغلاق اتسجل ولا لا. اضغط تاني — مش هيتسجل رسم مرتين.");
                    _a.label = 7;
                case 7: return [3 /*break*/, 11];
                case 8:
                    if (!res.error) return [3 /*break*/, 9];
                    showMsg("m-action-msg", errText(res));
                    return [3 /*break*/, 11];
                case 9:
                    CR_UPD.uncertain = false;
                    CR_UPD.dirty = {};
                    CR_UPD.holdUntil = Date.now() + 8000;
                    return [4 /*yield*/, loadMyJob()];
                case 10:
                    _a.sent();
                    showMsg("m-action-msg", "طلب رقم " + res.order_no + " اتسجل على السيرفر" +
                        (res.status === "done" ? " بمبلغ " + res.amount + " جنيه." : " كملغي."), "ok");
                    _a.label = 11;
                case 11: return [2 /*return*/];
            }
        });
    });
}
// طلبات واردة + بياناتي
$("i-btn").addEventListener("click", function () { return loadInbox(normPhone($("i-phone").value), normPin($("i-pin").value)); });
function loadInbox(phone, pin) {
    return __awaiter(this, void 0, void 0, function () {
        var data, c_1, html, waText, e_7;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if ($("i-btn").disabled)
                        return [2 /*return*/];
                    busy($("i-btn"), true);
                    hideMsg("i-msg");
                    $("i-result").innerHTML = '<div class="card empty">جاري التحميل…</div>';
                    if (!phone) {
                        busy($("i-btn"), false);
                        $("i-result").innerHTML = "";
                        showMsg("i-msg", "اكتب رقم موبايلك المسجل.");
                        return [2 /*return*/];
                    }
                    if (!pin)
                        pin = "";
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, rpc("cr_craftsman_home", { p_phone: phone, p_pin: pin })];
                case 2:
                    data = _a.sent();
                    busy($("i-btn"), false);
                    if (data.error === "pin_setup_required") {
                        renderPinContactAdmin();
                        return [2 /*return*/];
                    }
                    if (data.error) {
                        $("i-result").innerHTML = "";
                        showMsg("i-msg", errText(data));
                        return [2 /*return*/];
                    }
                    currentCraftsmanPhone = phone;
                    currentCraftsmanPin = pin;
                    storageSet("cr_phone", phone);
                    c_1 = data.craftsman;
                    html = '<div class="card"><h2>' + esc(c_1.name) + ' <span class="badge">' + esc(c_1.trade) + "</span></h2>" +
                        '<div class="meta">' + esc(c_1.city) + " — " + esc(c_1.district) + " · " + esc(c_1.phone) + "</div>" +
                        '<div class="meta">' + starsHtml(c_1.rating) + " " + (Number(c_1.rating) || 0) +
                        " (" + c_1.reviews_count + " تقييم) · " + c_1.done_count + " شغلانة تمت</div>";
                    if (c_1.suspended)
                        html += '<div class="msg error">حسابك موقوف ومش بيستقبل طلبات جديدة. راجع رسومك غير المسددة أو تواصل مع الإدارة.</div>';
                    if (data.unpaid_fees > 0) {
                        waText = encodeURIComponent("أهلاً، أنا " + c_1.name + " ورقم موبايلي المسجل " + c_1.phone +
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
                    if (!data.jobs.length)
                        html += '<div class="empty">لسه مفيش طلبات وصلتك. أول ما عميل يطلبك هتلاقي الطلب هنا.</div>';
                    html += data.jobs.map(function (j) {
                        return '<div class="review"><b>طلب ' + j.order_no + "</b> — " + statusText(j) +
                            '<div class="meta">' + esc(j.client_name) + " · " + fmtDate(j.created_at) +
                            (j.status === "done" ? " · المبلغ " + j.amount + " جنيه" : "") + "</div>" +
                            '<p style="line-height:1.8">' + esc(j.description) + "</p>" +
                            (j.stale ? '<div class="msg info">الطلب ده معلق من أكتر من يومين ومانع طلبات جديدة. كلم العميل وخليه يقفله من «طلباتي».</div>' : "") +
                            '<a class="bigcall" href="tel:' + esc(j.client_phone) + '">اتصل بالعميل<br>' + esc(j.client_phone) + "</a>" +
                            '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/2' + esc(j.client_phone) + '">واتساب العميل</a></div>';
                    }).join("") + "</div>";
                    $("i-result").innerHTML = html;
                    $("i-refresh").addEventListener("click", function () { return loadInbox(currentCraftsmanPhone, currentCraftsmanPin); });
                    $("i-edit-open").addEventListener("click", function () { return renderEditForm(c_1); });
                    return [3 /*break*/, 4];
                case 3:
                    e_7 = _a.sent();
                    busy($("i-btn"), false);
                    $("i-result").innerHTML = "";
                    showMsg("i-msg", netMsg(e_7));
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function renderPinContactAdmin() {
    hideMsg("i-msg");
    $("i-result").innerHTML = '<div class="card"><h2>حسابك محتاج تفعيل</h2>' +
        '<p class="meta" style="line-height:1.9">حسابك مسجل من قبل ما نضيف الرقم السري، فهو مقفول مؤقتاً لحماية بيانات عملائك. ' +
        'تواصل مع إدارة المنصة على واتساب من نفس رقم موبايلك المسجل، والإدارة هتتأكد من هويتك وتفعّل لك رقم سري تدخل بيه وتغيّره بعد كده من «بياناتي».</p></div>';
}
function renderEditForm(c) {
    var _this = this;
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
    fillSelect("e-trade", window.CR_TRADES);
    $("e-trade").value = c.trade;
    fillSelect("e-city", Object.keys(window.CR_CITIES));
    $("e-city").value = c.city;
    fillDistricts("e-city", "e-district");
    $("e-district").value = c.district;
    $("e-city").addEventListener("change", function () { return fillDistricts("e-city", "e-district"); });
    $("e-save").addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
        var newPhone, newPin, res;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    newPhone = normPhone($("e-phone").value);
                    newPin = normPin($("e-new-pin").value);
                    busy($("e-save"), true);
                    return [4 /*yield*/, rpc("cr_update_profile", {
                            p_phone: currentCraftsmanPhone, p_pin: currentCraftsmanPin,
                            p_name: $("e-name").value.trim(), p_new_phone: newPhone,
                            p_trade: $("e-trade").value, p_city: $("e-city").value, p_district: $("e-district").value,
                            p_years: numVal($("e-years").value) || 0, p_bio: $("e-bio").value.trim(),
                            p_price_from: $("e-price").value ? numVal($("e-price").value) : null,
                            p_new_pin: newPin
                        }).catch(function (e) { return ({ error: "net", net: e }); })];
                case 1:
                    res = _a.sent();
                    busy($("e-save"), false);
                    if (!(res.error === "net")) return [3 /*break*/, 2];
                    showMsg("e-msg", netMsg(res.net));
                    return [3 /*break*/, 6];
                case 2:
                    if (!(res.error === "duplicate_phone")) return [3 /*break*/, 3];
                    showMsg("e-msg", "الرقم ده متسجل عندنا قبل كده. استخدم رقم تاني.");
                    return [3 /*break*/, 6];
                case 3:
                    if (!res.error) return [3 /*break*/, 4];
                    showMsg("e-msg", errText(res));
                    return [3 /*break*/, 6];
                case 4:
                    $("i-phone").value = newPhone;
                    if (newPin) {
                        currentCraftsmanPin = newPin;
                        $("i-pin").value = newPin;
                    }
                    return [4 /*yield*/, loadInbox(newPhone, currentCraftsmanPin)];
                case 5:
                    _a.sent();
                    showMsg("i-msg", "بياناتك اتعدلت. دخولك بعد كده برقمك الجديد.", "ok");
                    _a.label = 6;
                case 6: return [2 /*return*/];
            }
        });
    }); });
}
// الإدارة
$("a-btn").addEventListener("click", function () { return __awaiter(void 0, void 0, void 0, function () {
    var data, e_8;
    return __generator(this, function (_a) {
        switch (_a.label) {
            case 0:
                hideMsg("a-msg");
                busy($("a-btn"), true);
                _a.label = 1;
            case 1:
                _a.trys.push([1, 3, , 4]);
                return [4 /*yield*/, httpPost(CFG.supabaseUrl + "/auth/v1/token?grant_type=password", { email: $("a-email").value.trim(), password: $("a-pass").value }, null)];
            case 2:
                data = _a.sent();
                busy($("a-btn"), false);
                if (!data || !data.access_token) {
                    showMsg("a-msg", "الإيميل أو كلمة السر غلط.");
                    return [2 /*return*/];
                }
                adminToken = data.access_token;
                saveAdminToken(adminToken);
                loadAdmin();
                return [3 /*break*/, 4];
            case 3:
                e_8 = _a.sent();
                busy($("a-btn"), false);
                showMsg("a-msg", e_8 && (e_8.message === "offline" || e_8.message === "timeout") ? netMsg(e_8) : "الإيميل أو كلمة السر غلط.");
                return [3 /*break*/, 4];
            case 4: return [2 /*return*/];
        }
    });
}); });
var adminData = null, adminFilter = "all", adminUpdatedAt = "";
function loadAdmin() {
    return __awaiter(this, void 0, void 0, function () {
        var data, e_9;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, rpc("cr_admin_overview", {}, adminToken)];
                case 1:
                    data = _a.sent();
                    if (data.error) {
                        showMsg("a-msg", errText(data));
                        return [2 /*return*/];
                    }
                    adminData = data;
                    try {
                        adminUpdatedAt = new Date().toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit", second: "2-digit" });
                    }
                    catch (e) {
                        adminUpdatedAt = "";
                    }
                    $("admin-login").style.display = "none";
                    renderAdmin();
                    return [3 /*break*/, 3];
                case 2:
                    e_9 = _a.sent();
                    showMsg("a-msg", netMsg(e_9));
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function renderAdmin() {
    var _this = this;
    var d = adminData;
    var stats = [
        [d.craftsmen_count, "صنايعي"], [d.jobs_count, "كل الطلبات"], [d.jobs_new, "جديدة"],
        [d.jobs_done, "تمت"], [d.jobs_cancelled, "ملغاة"],
        [d.jobs_stale, "طلبات معلقة (أكتر من يومين)"],
        [d.fees_unpaid_total + " جنيه", "رسوم غير مسددة"], [d.complaints_pending, "شكاوى معلقة"]
    ].map(function (s) { return '<div class="stat"><b>' + s[0] + "</b><span>" + s[1] + "</span></div>"; }).join("");
    var filters = [["all", "الكل"], ["new", "جديدة"], ["done", "تمت"], ["cancelled", "ملغاة"], ["stale", "معلقة"]]
        .map(function (f) { return '<button data-f="' + f[0] + '"' + (adminFilter === f[0] ? ' class="active"' : "") + ">" + f[1] + "</button>"; }).join("");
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
    $("adm-refresh").addEventListener("click", function (e) { return __awaiter(_this, void 0, void 0, function () { return __generator(this, function (_a) {
        switch (_a.label) {
            case 0:
                busy(e.target, true);
                return [4 /*yield*/, loadAdmin()];
            case 1:
                _a.sent();
                return [2 /*return*/];
        }
    }); }); });
    $("adm-search").addEventListener("input", function (e) { return renderAdminJobs(e.target.value.trim()); });
    document.querySelectorAll(".filters button").forEach(function (b) { return b.addEventListener("click", function () {
        adminFilter = b.dataset.f;
        renderAdmin();
    }); });
    $("adm-complaints").innerHTML = d.complaints.length ? d.complaints.map(function (x) {
        return '<div class="review"><b>' + esc(x.craftsman_name) + "</b> — " +
            ({ pending: "قيد المراجعة", confirmed: "مؤكدة", rejected: "مرفوضة" }[x.status]) +
            '<div class="meta">' + esc(x.client_phone) + " · " + fmtDate(x.created_at) + "</div>" +
            '<p style="line-height:1.8">' + esc(x.text) + "</p>" +
            (x.status === "pending"
                ? '<button class="btn small" data-confirm="' + x.id + '">تأكيد الشكوى</button> ' +
                    '<button class="btn small secondary" data-reject="' + x.id + '">رفض</button> ' : "") +
            '<button class="btn small danger" data-del-complaint="' + x.id + '">حذف الشكوى</button>' +
            "</div>";
    }).join("") : '<div class="empty">مفيش شكاوى.</div>';
    document.querySelectorAll("[data-confirm]").forEach(function (b) { return b.addEventListener("click", function () { return decideComplaint(b.dataset.confirm, true, b); }); });
    document.querySelectorAll("[data-reject]").forEach(function (b) { return b.addEventListener("click", function () { return decideComplaint(b.dataset.reject, false, b); }); });
    document.querySelectorAll("[data-del-complaint]").forEach(function (b) { return b.addEventListener("click", function () {
        return adminDelete("cr_admin_delete_complaint", { p_id: b.dataset.delComplaint }, "متأكد إنك عاوز تمسح الشكوى دي نهائياً؟ لو كانت مؤكدة، حذفها ممكن يرفع الإيقاف عن الصنايعي.");
    }); });
    $("adm-reviews").innerHTML = (d.reviews && d.reviews.length) ? d.reviews.map(function (r) {
        return '<div class="review"><b>' + esc(r.craftsman_name) + "</b> — " + starsHtml(r.stars) +
            '<div class="meta">طلب ' + r.order_no + " · " + fmtDate(r.created_at) + "</div>" +
            (r.comment ? '<p style="line-height:1.8">' + esc(r.comment) + "</p>" : "") +
            '<button class="btn small danger" data-del-review="' + r.id + '">حذف التقييم</button></div>';
    }).join("")
        : '<div class="empty">مفيش تقييمات.</div>';
    document.querySelectorAll("[data-del-review]").forEach(function (b) { return b.addEventListener("click", function () {
        return adminDelete("cr_admin_delete_review", { p_id: b.dataset.delReview }, "متأكد إنك عاوز تمسح التقييم ده نهائياً؟");
    }); });
    $("adm-craftsmen").innerHTML = d.craftsmen.length ? d.craftsmen.map(function (c) {
        return '<div class="review"><b>' + esc(c.name) + "</b> — " + (c.suspended ? "موقوف" : "نشط") +
            '<div class="meta">' + esc(c.trade) + " · " + esc(c.city) + " — " + esc(c.district) + " · " + esc(c.phone) + "</div>" +
            '<div class="meta">رسوم غير مسددة: ' + c.unpaid_fees + " · شكاوى مؤكدة: " + c.confirmed_complaints + "</div>" +
            (c.has_pin ? "" : '<div class="msg info">الحساب ده لسه من غير رقم سري ومقفول لحد ما تفعّله.</div>') +
            '<button class="btn small ' + (c.suspended ? "" : "secondary") + '" data-suspend="' + c.id +
            '" data-val="' + (c.suspended ? "0" : "1") + '">' + (c.suspended ? "تفعيل" : "إيقاف") + "</button> " +
            '<button class="btn small secondary" data-resetpin="' + c.id + '">تعيين رقم سري</button> ' +
            '<button class="btn small danger" data-del-craftsman="' + c.id + '" data-name="' + esc(c.name) + '">حذف الصنايعي</button></div>';
    }).join("")
        : '<div class="empty">لسه مفيش صنايعية مسجلين.</div>';
    document.querySelectorAll("[data-suspend]").forEach(function (b) { return b.addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    busy(b, true);
                    return [4 /*yield*/, rpc("cr_admin_set_suspended", { p_id: b.dataset.suspend, p_suspend: b.dataset.val === "1" }, adminToken).catch(function () { return null; })];
                case 1:
                    _a.sent();
                    loadAdmin();
                    return [2 /*return*/];
            }
        });
    }); }); });
    document.querySelectorAll("[data-resetpin]").forEach(function (b) { return b.addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
        var pin, res;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    pin = prompt("اكتب رقم سري من 4 أرقام للصنايعي ده، وقولهوله بنفسك:");
                    if (!pin)
                        return [2 /*return*/];
                    return [4 /*yield*/, rpc("cr_admin_reset_pin", { p_id: b.dataset.resetpin, p_pin: pin.trim() }, adminToken).catch(function () { return ({ error: "x" }); })];
                case 1:
                    res = _a.sent();
                    alert(res.error ? errText(res) : "الرقم السري اتعيّن. الصنايعي يقدر يدخل بيه ويغيّره من بياناته.");
                    loadAdmin();
                    return [2 /*return*/];
            }
        });
    }); }); });
    document.querySelectorAll("[data-del-craftsman]").forEach(function (b) { return b.addEventListener("click", function () {
        return adminDelete("cr_admin_delete_craftsman", { p_id: b.dataset.delCraftsman }, "متأكد إنك عاوز تمسح الصنايعي «" + b.dataset.name + "» نهائياً؟ كل طلباته وتقييماته وشكاواه هتتمسح معاه ومش هترجع.");
    }); });
    $("adm-out").addEventListener("click", function () {
        adminToken = "";
        saveAdminToken("");
        $("admin-panel").innerHTML = "";
        $("admin-login").style.display = "block";
    });
}
function renderAdminJobs(q) {
    var _this = this;
    var jobs = adminData.jobs;
    if (adminFilter === "stale")
        jobs = jobs.filter(function (j) { return j.stale; });
    else if (adminFilter !== "all")
        jobs = jobs.filter(function (j) { return j.status === adminFilter; });
    if (q) {
        var np_1 = normPhone(q);
        jobs = jobs.filter(function (j) { return j.client_name.indexOf(q) !== -1 ||
            (np_1 && j.client_phone.indexOf(np_1) !== -1) || j.client_phone.indexOf(q) !== -1; });
    }
    $("adm-jobs").innerHTML = jobs.length ? jobs.map(function (j) {
        return '<div class="review"><b>طلب ' + j.order_no + "</b> — " + statusText(j) +
            '<div class="meta">العميل: ' + esc(j.client_name) + " · " + esc(j.client_phone) + "</div>" +
            '<div class="meta">الصنايعي: ' + esc(j.craftsman_name) + " (" + esc(j.craftsman_trade) + ") · " + fmtDate(j.created_at) + "</div>" +
            '<p style="line-height:1.8">' + esc(j.description) + "</p>" +
            (j.amount != null ? '<div class="meta">المبلغ: <b>' + j.amount + " جنيه</b></div>" : "") +
            (j.status === "done" && !j.fee_paid
                ? '<button class="btn small" data-fee="' + j.order_no + '">تم تحصيل الرسم</button> '
                : (j.status === "done" ? '<div class="meta">الرسم اتسدد</div>' : "")) +
            '<button class="btn small danger" data-del-job="' + j.order_no + '">حذف الطلب</button>' +
            "</div>";
    }).join("")
        : '<div class="empty">مفيش طلبات في الاختيار ده.</div>';
    document.querySelectorAll("[data-fee]").forEach(function (b) { return b.addEventListener("click", function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    busy(b, true);
                    return [4 /*yield*/, rpc("cr_admin_mark_fee_paid", { p_order_no: parseInt(b.dataset.fee, 10) }, adminToken).catch(function () { return null; })];
                case 1:
                    _a.sent();
                    loadAdmin();
                    return [2 /*return*/];
            }
        });
    }); }); });
    document.querySelectorAll("[data-del-job]").forEach(function (b) { return b.addEventListener("click", function () {
        return adminDelete("cr_admin_delete_job", { p_order_no: parseInt(b.dataset.delJob, 10) }, "متأكد إنك عاوز تمسح الطلب رقم " + b.dataset.delJob + " نهائياً؟ التقييم والرسم المرتبطين بيه هيتمسحوا معاه.");
    }); });
}
function adminDelete(fn, args, confirmText) {
    return __awaiter(this, void 0, void 0, function () {
        var res;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm(confirmText))
                        return [2 /*return*/];
                    return [4 /*yield*/, rpc(fn, args, adminToken).catch(function () { return ({ error: "x" }); })];
                case 1:
                    res = _a.sent();
                    if (res.error)
                        alert(errText(res));
                    loadAdmin();
                    return [2 /*return*/];
            }
        });
    });
}
function decideComplaint(id, confirm, btn) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    busy(btn, true);
                    return [4 /*yield*/, rpc("cr_admin_decide_complaint", { p_id: id, p_confirm: confirm }, adminToken).catch(function () { return null; })];
                case 1:
                    _a.sent();
                    loadAdmin();
                    return [2 /*return*/];
            }
        });
    });
}
if (adminToken)
    loadAdmin();
search();
// ===== التحديث التلقائي على نفس الرابط =====
// الصفحة تتحقق من version.json من غير كاش؛ لو فيه نسخة جديدة تتحدث مرة واحدة
// بس لما مفيش كتابة ولا إرسال جارٍ ولا نتيجة غير مؤكدة ولا تأكيد لسه ظاهر.
(function initAutoUpdate() {
    var current = String(window.CR_VERSION || "");
    if (!current)
        return;
    function attempted() { try {
        return sessionStorage.getItem("cr_update_attempted") || "";
    }
    catch (e) {
        return "";
    } }
    function setAttempted(v) { try {
        if (v)
            sessionStorage.setItem("cr_update_attempted", v);
        else
            sessionStorage.removeItem("cr_update_attempted");
    }
    catch (e) { } }
    // أرقام النسخ تاريخ+وقت YYYYMMDDHHMM وأحياناً ثواني زيادة؛ قارنها كتاريخ مش كنص،
    // عشان علامة أقدم من المحملة (وصلنا وتجاوزناها) ما تتحسبش «عالقة».
    function cmpVer(a, b) {
        function norm(v) { var d = String(v || "").replace(/\D/g, ""); return d.length > 12 ? d.slice(0, 12) + d.slice(12, 14) : (d + "00").slice(0, 14); }
        var x = norm(a), y = norm(b);
        return x < y ? -1 : x > y ? 1 : 0;
    }
    if (attempted() && cmpVer(attempted(), current) <= 0)
        setAttempted(""); // وصلنا للنسخة دي أو أحدث
    // علامة المحاولة في الرابط نفسه: تشتغل حتى لو المتصفح مانع التخزين خالص.
    // عالقة بس لو العلامة أحدث من المحملة؛ لو أقدم/مساوية يبقى التحديث وصل،
    // نشيل العلامة من الرابط من غير إعادة تحميل وما نعرضش أي شريط.
    function urlAttempt() {
        var m = /[?&]v=([^&#]+)/.exec(location.search || "");
        return m ? decodeURIComponent(m[1]) : "";
    }
    function cleanUrlMarker() {
        try {
            var q = (location.search || "").replace(/^\?/, "").split("&")
                .filter(function (p) { return p && p.split("=")[0] !== "v" && p.split("=")[0] !== "t"; }).join("&");
            history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + (location.hash || ""));
        }
        catch (e) { }
    }
    var stuckVersion = "";
    if (urlAttempt() && cmpVer(urlAttempt(), current) > 0)
        stuckVersion = urlAttempt();
    else if (urlAttempt())
        cleanUrlMarker();
    // تتبع الكتابة في خانات النص (طلب/مبلغ/بيانات) — الاختيارات لا تمنع التحديث
    document.addEventListener("input", function (e) {
        var t = e.target;
        if (!t || !t.tagName)
            return;
        var tag = t.tagName.toLowerCase();
        if (tag !== "input" && tag !== "textarea")
            return;
        var key = t.id || t.name || "field";
        if (String(t.value || "").trim())
            CR_UPD.dirty[key] = true;
        else
            delete CR_UPD.dirty[key];
    }, true);
    // الشريط جوه الصفحة في أولها، مش ثابت فوق المحتوى، فعمره ما يغطي
    // خانة الموبايل ولا زر الإرسال مهما العميل نزّل لتحت
    function banner(show, stuck) {
        var b = document.getElementById("update-banner");
        if (!b && show) {
            b = document.createElement("div");
            b.id = "update-banner";
            b.setAttribute("style", "background:#111827;color:#fff;border-radius:12px;padding:12px 14px;text-align:center;font-weight:700;margin-bottom:14px;line-height:1.9");
            var main = document.querySelector("main");
            if (main)
                main.insertBefore(b, main.firstChild);
            else
                document.body.appendChild(b);
        }
        if (!b)
            return;
        if (show && stuck) {
            b.innerHTML = "فيه تحديث جديد للمنصة والمتصفح لسه بيجيب النسخة القديمة." +
                '<br><button class="btn small" id="update-reload-btn">حدّث الصفحة</button>';
            var rb = document.getElementById("update-reload-btn");
            if (rb)
                rb.addEventListener("click", function () {
                    location.replace(location.pathname + "?v=" + encodeURIComponent(stuckVersion) + "&t=" + Date.now());
                });
        }
        else if (show) {
            b.textContent = "فيه تحديث جديد للمنصة، هيتطبق لوحده لما تخلص اللي في إيدك.";
        }
        b.style.display = show ? "block" : "none";
    }
    if (stuckVersion)
        banner(true, true);
    function blocked() {
        if (CR_UPD.inFlight > 0 || CR_UPD.uncertain)
            return true;
        if (Date.now() < CR_UPD.holdUntil)
            return true;
        for (var k in CR_UPD.dirty)
            if (CR_UPD.dirty[k])
                return true;
        var a = document.activeElement;
        if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA"))
            return true;
        return false;
    }
    function tryApply() {
        if (!CR_UPD.pending || cmpVer(CR_UPD.pending, current) <= 0) {
            CR_UPD.pending = "";
            stuckVersion = "";
            banner(false);
            return;
        }
        if (attempted() === CR_UPD.pending || stuckVersion === CR_UPD.pending) {
            // حارس الحلقة: جرّبنا النسخة دي مرة والمتصفح رجّع القديمة — نقف ونعرض زر يدوي
            stuckVersion = CR_UPD.pending;
            banner(true, true);
            return;
        }
        if (blocked()) {
            banner(true);
            setTimeout(tryApply, 2000);
            return;
        }
        banner(false);
        setAttempted(CR_UPD.pending);
        var sep = location.pathname.indexOf("?") >= 0 ? "&" : "?";
        location.replace(location.pathname + sep + "v=" + encodeURIComponent(CR_UPD.pending));
    }
    function check() {
        var xhr = new XMLHttpRequest();
        xhr.open("GET", "version.json?t=" + Date.now(), true);
        try {
            xhr.setRequestHeader("Cache-Control", "no-cache");
        }
        catch (e) { }
        xhr.timeout = 10000;
        xhr.onload = function () {
            try {
                var v = String(JSON.parse(xhr.responseText).version || "");
                if (!v)
                    return;
                if (cmpVer(v, current) > 0) {
                    CR_UPD.pending = v;
                    tryApply();
                }
                else {
                    // النسخة المحملة هي الأحدث (أو version.json لسه كاش قديم):
                    // مفيش تحديث مستني، فالشريط يختفي والعلامة تتمسح مهما كانت حالته قبل كدة.
                    CR_UPD.pending = "";
                    stuckVersion = "";
                    banner(false);
                    if (urlAttempt())
                        cleanUrlMarker();
                }
            }
            catch (e) { }
        };
        xhr.send();
    }
    window.CR_CHECK_UPDATE = check;
    setInterval(check, 60000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden)
        check(); });
    setTimeout(check, stuckVersion ? 300 : 5000); // لو الشريط ظاهر، أكّد بسرعة عشان ما يفضلش ثابت على الفاضي
})();
window.CR_APP_READY = true;
var wd = document.getElementById("load-warning");
if (wd)
    wd.style.display = "none";
