/* =====================================================================
   تكسي سريع - النظام المالي للكابتن
   - عمولة الشركة: تُخصم من المحفظة عند إنهاء الرحلة النقدية (رصيد سالب)
   - حد الرصيد السالب 5,000 د.ع: بعده يتوقف استقبال الرحلات مؤقتاً
   - سقف الشحن: يمكن الشحن حتى يصل الرصيد إلى 15,000 د.ع
   - الشحن عبر زين كاش (الدفع الفعلي يتم من الخادم: functions/index.js)
   ===================================================================== */
(function () {
  "use strict";

  const CFG = {
    COMMISSION_RATE: 0.15,     // نسبة الشركة من أجرة الرحلة  ← عدّلها حسب سياستك
    ROUND_TO: 50,
    MAX_NEGATIVE: 5000,        // أقصى رصيد سالب مسموح
    MAX_BALANCE: 15000,        // أقصى رصيد بعد الشحن
    MIN_TOPUP: 1000,           // أقل مبلغ شحن
    FUNCTIONS_BASE: "https://us-central1-taxi-saree-d1227.cloudfunctions.net"
  };

  const App = window.SareeApp || {};
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n || 0).toLocaleString("en-US") + " دينار";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m) => (App.toast ? App.toast(m) : alert(m));

  let balance = null;
  let wasBlocked = false;
  let busy = false;

  function db() {
    try { return firebase.apps.length ? firebase.firestore() : null; } catch (e) { return null; }
  }
  function profile() {
    try { return JSON.parse(localStorage.getItem("saree_cap_data") || "null"); } catch (e) { return null; }
  }
  function capId() {
    const p = profile();
    return "cap_" + String((p && p.phone) || "07700000000").replace(/[^\d]/g, "");
  }
  function roundTo(n, step) { return Math.round(n / step) * step; }
  function commissionOf(fare) {
    fare = Number(fare) || 0;
    if (fare <= 0) return 0;
    return Math.max(0, roundTo(fare * CFG.COMMISSION_RATE, CFG.ROUND_TO));
  }
  function isBlocked(b) { return b !== null && b < -CFG.MAX_NEGATIVE; }
  function maxTopup() {
    const b = balance === null ? 0 : balance;
    return Math.max(0, CFG.MAX_BALANCE - b);
  }

  async function loadRemoteSettings() {
    const d = db();
    if (!d) return;
    try {
      const s = await d.collection("settings").doc("finance").get();
      if (!s.exists) return;
      const v = s.data() || {};
      ["COMMISSION_RATE", "MAX_NEGATIVE", "MAX_BALANCE", "MIN_TOPUP", "ROUND_TO"].forEach((k) => {
        const x = Number(v[k]);
        if (isFinite(x) && x >= 0 && v[k] !== undefined) CFG[k] = x;
      });
      onBalance(balance);
    } catch (e) {}
  }

  const st = document.createElement("style");
  st.textContent = `
    #finSheetBg { position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 99000; display: none; }
    #finSheetBg.open { display: block; }
    #finSheet {
      position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); width: 100%; max-width: 480px;
      max-height: 92vh; overflow-y: auto; background: #fff; border-radius: 22px 22px 0 0; padding: 16px 16px 24px;
      direction: rtl; font-family: inherit;
    }
    .fin-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; }
    .fin-x { background:#F3F4F6; border:none; width:34px; height:34px; border-radius:10px; font-size:16px; cursor:pointer; }
    .fin-bal { text-align:center; padding:14px; border-radius:18px; background:#F8FAFC; border:1px solid #E5E7EB; }
    .fin-bal strong { display:block; font-size:30px; font-weight:900; margin:2px 0 6px; }
    .fin-chip { display:inline-block; padding:3px 12px; border-radius:99px; font-size:12px; font-weight:900; }
    .fin-chip.ok { background:#D1FAE5; color:#065F46; } .fin-chip.warn { background:#FEF3C7; color:#92400E; } .fin-chip.stop { background:#FEE2E2; color:#991B1B; }
    .fin-track { direction:ltr; position:relative; height:10px; border-radius:99px; margin:16px 4px 6px; overflow:visible;
      background:linear-gradient(to right,#FCA5A5 0,#FCA5A5 25%,#A7F3D0 25%,#A7F3D0 100%); }
    .fin-mark { position:absolute; top:-5px; width:20px; height:20px; border-radius:50%; background:#111827; border:3px solid #fff; box-shadow:0 2px 6px rgba(0,0,0,.3); transform:translateX(-50%); transition:left .3s; }
    .fin-scale { direction:ltr; display:flex; justify-content:space-between; font-size:10px; font-weight:800; color:#6B7280; padding:0 2px; }
    .fin-rules { margin:12px 0; padding:10px 12px; background:#EEF2FF; border-radius:14px; font-size:12px; font-weight:700; color:#1E3A8A; line-height:1.9; }
    .fin-alert { display:none; margin:10px 0; padding:10px 12px; border-radius:14px; background:#FEE2E2; color:#991B1B; font-size:13px; font-weight:800; line-height:1.7; }
    .fin-alert.show { display:block; }
    .fin-chips { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; }
    .fin-amt { border:1.5px solid #D1D5DB; background:#fff; border-radius:12px; padding:8px 12px; font-weight:900; font-size:13px; cursor:pointer; }
    .fin-amt.sel { border-color:#0D25E8; background:#EEF2FF; color:#0D25E8; }
    .fin-input { width:100%; box-sizing:border-box; padding:12px; border:1.5px solid #D1D5DB; border-radius:12px; font-size:16px; font-weight:900; text-align:center; }
    .fin-hint { font-size:12px; font-weight:800; color:#6B7280; margin:6px 0 10px; min-height:18px; text-align:center; }
    .fin-hint.err { color:#DC2626; }
    .fin-pay { width:100%; border:none; border-radius:14px; padding:14px; background:#0D25E8; color:#fff; font-size:15px; font-weight:900; cursor:pointer; }
    .fin-pay[disabled] { background:#9CA3AF; cursor:not-allowed; }
    .fin-sub { font-size:14px; font-weight:900; margin:18px 0 8px; }
    .fin-row { display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid #F3F4F6; gap:8px; }
    .fin-row .amt { font-weight:900; font-size:14px; } .fin-row .amt.in { color:#059669; } .fin-row .amt.out { color:#DC2626; }
    .fin-row small { display:block; color:#9CA3AF; font-size:11px; margin-top:2px; }
    #finBlockedBar { position:fixed; top:0; left:50%; transform:translateX(-50%); width:100%; max-width:480px; z-index:98000; display:none;
      background:#DC2626; color:#fff; padding:10px 14px; font-size:13px; font-weight:800; text-align:center; cursor:pointer; direction:rtl; }
    #finBlockedBar.show { display:block; }
  `;
  document.head.appendChild(st);

  const bg = document.createElement("div");
  bg.id = "finSheetBg";
  bg.innerHTML = `
    <div id="finSheet">
      <div class="fin-head">
        <button type="button" class="fin-x" id="finClose">✕</button>
        <strong style="font-size:16px">محفظة الكابتن</strong>
        <span style="width:34px"></span>
      </div>

      <div class="fin-bal">
        <span style="font-size:12px;color:#6B7280;font-weight:800">رصيدك الحالي</span>
        <strong id="finBal">0 دينار</strong>
        <span class="fin-chip ok" id="finStatus">الحساب فعّال</span>
      </div>

      <div class="fin-track"><div class="fin-mark" id="finMark" style="left:25%"></div></div>
      <div class="fin-scale"><span>-5,000</span><span>0</span><span>15,000</span></div>

      <div class="fin-alert" id="finAlert"></div>

      <div class="fin-rules">
        • بعد كل رحلة نقدية تُخصم عمولة الشركة من محفظتك (قد يصبح الرصيد سالباً).<br>
        • تستطيع العمل حتى <b>-5,000</b> دينار، وبعدها يتوقف استقبال الرحلات مؤقتاً.<br>
        • عند التسديد يعود حسابك فعّالاً فوراً.<br>
        • يمكنك الشحن حتى يصل رصيدك إلى <b>15,000</b> دينار.
      </div>

      <div class="fin-sub">شحن الرصيد عبر زين كاش</div>
      <div class="fin-chips" id="finChips"></div>
      <input class="fin-input" id="finAmount" type="number" inputmode="numeric" placeholder="أو اكتب المبلغ" min="0">
      <div class="fin-hint" id="finHint"></div>
      <button type="button" class="fin-pay" id="finPayBtn" disabled>ادفع عبر زين كاش</button>

      <div class="fin-sub">آخر العمليات</div>
      <div id="finLedger"><p style="text-align:center;color:#9CA3AF;font-size:13px">...</p></div>
    </div>`;
  document.body.appendChild(bg);

  const bar = document.createElement("div");
  bar.id = "finBlockedBar";
  bar.textContent = "⛔ استقبال الرحلات متوقف مؤقتاً — اضغط لتسديد المستحق";
  document.body.appendChild(bar);

  let selectedAmount = 0;

  function renderChips() {
    const max = maxTopup();
    const list = [];
    if (balance !== null && balance < 0) list.push({ v: Math.abs(balance), t: "سدّد المستحق " + Math.abs(balance).toLocaleString("en-US") });
    [5000, 10000, 15000].forEach((v) => list.push({ v: v, t: v.toLocaleString("en-US") }));
    list.push({ v: max, t: "الحد الأقصى " + max.toLocaleString("en-US") });
    const seen = new Set();
    $("finChips").innerHTML = list
      .filter((x) => x.v >= CFG.MIN_TOPUP && x.v <= max && !seen.has(x.v) && seen.add(x.v))
      .map((x) => '<button type="button" class="fin-amt' + (x.v === selectedAmount ? " sel" : "") + '" data-v="' + x.v + '">' + esc(x.t) + "</button>")
      .join("");
    $("finChips").querySelectorAll(".fin-amt").forEach((b) => {
      b.onclick = () => { selectedAmount = Number(b.dataset.v); $("finAmount").value = selectedAmount; validateAmount(); renderChips(); };
    });
  }

  function validateAmount() {
    const v = Math.floor(Number($("finAmount").value) || 0);
    selectedAmount = v;
    const max = maxTopup();
    const hint = $("finHint"), btn = $("finPayBtn");
    hint.classList.remove("err");
    let ok = false;
    if (max < CFG.MIN_TOPUP) {
      hint.textContent = "رصيدك وصل للحد الأقصى (" + CFG.MAX_BALANCE.toLocaleString("en-US") + ") — لا حاجة للشحن";
    } else if (!v) {
      hint.textContent = "يمكنك شحن من " + CFG.MIN_TOPUP.toLocaleString("en-US") + " حتى " + max.toLocaleString("en-US") + " دينار";
    } else if (v < CFG.MIN_TOPUP) {
      hint.textContent = "أقل مبلغ للشحن " + CFG.MIN_TOPUP.toLocaleString("en-US") + " دينار"; hint.classList.add("err");
    } else if (v > max) {
      hint.textContent = "أقصى مبلغ تستطيع شحنه الآن " + max.toLocaleString("en-US") + " دينار"; hint.classList.add("err");
    } else {
      hint.textContent = "رصيدك بعد الشحن: " + fmt((balance || 0) + v); ok = true;
    }
    btn.disabled = !ok || busy;
  }
  $("finAmount").addEventListener("input", () => { validateAmount(); renderChips(); });

  function setBar(pct, neg) {
    const f = $("cBalFill");
    if (f) { f.style.width = Math.max(4, Math.min(100, pct)) + "%"; f.classList.toggle("neg", neg); }
  }

  function onBalance(b) {
    if (b !== null && b !== undefined) balance = Number(b) || 0;
    if (balance === null) return;

    const span = CFG.MAX_NEGATIVE + CFG.MAX_BALANCE;
    const pct = Math.max(0, Math.min(100, ((balance + CFG.MAX_NEGATIVE) / span) * 100));
    $("finMark").style.left = pct + "%";
    $("finBal").textContent = fmt(balance);
    $("finBal").style.color = balance < 0 ? "#DC2626" : "#059669";
    setBar(pct, balance < 0);

    const blocked = isBlocked(balance);
    const st = $("finStatus");
    if (blocked) { st.textContent = "الحساب متوقف مؤقتاً"; st.className = "fin-chip stop"; }
    else if (balance < -CFG.MAX_NEGATIVE * 0.7) { st.textContent = "اقتربت من حد الرصيد السالب"; st.className = "fin-chip warn"; }
    else { st.textContent = "الحساب فعّال"; st.className = "fin-chip ok"; }

    const al = $("finAlert");
    if (blocked) {
      al.innerHTML = "تجاوز رصيدك السالب " + CFG.MAX_NEGATIVE.toLocaleString("en-US") + " دينار، فتوقف استقبال الرحلات مؤقتاً.<br>سدّد " + fmt(Math.abs(balance)) + " لتعود فوراً.";
      al.classList.add("show");
    } else al.classList.remove("show");
    bar.classList.toggle("show", blocked);

    if (blocked && !wasBlocked) {
      if (App.captainForceOffline) App.captainForceOffline();
      toast("تجاوز رصيدك السالب الحد المسموح — تم إيقاف استقبال الرحلات مؤقتاً");
    }
    if (!blocked && wasBlocked) toast("تم تفعيل حسابك من جديد ✓ يمكنك استقبال الرحلات");
    wasBlocked = blocked;

    renderChips();
    validateAmount();
  }

  const KIND = {
    topup: { t: "شحن عبر زين كاش", c: "in" },
    commission: { t: "عمولة الشركة", c: "out" },
    trip_wallet: { t: "أجرة رحلة (دفع بالمحفظة)", c: "in" }
  };
  async function renderLedger(el, limit) {
    el = el || $("finLedger");
    const d = db();
    if (!d) { el.innerHTML = '<p style="text-align:center;color:#F87171;font-size:13px;padding:16px">تعذر الاتصال بالخادم</p>'; return; }
    try {
      const snap = await d.collection("captain_transactions").where("capId", "==", capId()).get();
      const rows = [];
      snap.forEach((x) => rows.push(x.data()));
      rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const shown = rows.slice(0, limit || 30);
      el.innerHTML = shown.length ? shown.map((r) => {
        const k = KIND[r.kind] || { t: r.type === "in" ? "تزويد" : "سحب", c: r.type === "in" ? "in" : "out" };
        const sign = k.c === "in" ? "+" : "-";
        return '<div class="fin-row"><div class="amt ' + k.c + '">' + sign + Number(r.amount || 0).toLocaleString("en-US") +
          '</div><div style="text-align:right"><div style="font-weight:800;font-size:13px">' + esc(k.t) + "</div><small>" +
          esc(r.note || "") + " • " + esc(r.date || "") + (r.balanceAfter !== undefined ? " • الرصيد بعدها " + Number(r.balanceAfter).toLocaleString("en-US") : "") +
          "</small></div></div>";
      }).join("") : '<p style="text-align:center;color:#9CA3AF;font-size:13px;padding:16px">لا توجد عمليات بعد</p>';
    } catch (e) {
      el.innerHTML = '<p style="text-align:center;color:#F87171;font-size:13px;padding:16px">تعذر تحميل العمليات</p>';
    }
  }

  /* إنهاء الرحلة: الكابتن يغيّر الحالة فقط، والعمولة يحسبها الخادم ثم يعرضها التطبيق */
  async function completeTrip(order, cid) {
    const d = db();
    if (!d) throw new Error("no-db");
    const fare = Number(order["رقم الأجرة"] || 0);
    const rideRef = d.collection("طلبات_الركوب").doc(order.id);
    await rideRef.update({ "الحالة": "مكتمل", status: "completed", "المرحلة": "completed", completedAt: Date.now() });

    const res = await new Promise((resolve) => {
      let off = null;
      const timer = setTimeout(() => { if (off) off(); resolve(null); }, 10000);
      off = rideRef.onSnapshot((s) => {
        const x = s.exists ? s.data() : null;
        if (x && x.financeApplied) { clearTimeout(timer); off(); resolve(x); }
      }, () => { clearTimeout(timer); resolve(null); });
    });

    let message;
    if (!res) {
      message = "تم إتمام الرحلة ✓ وستظهر العمولة في محفظتك خلال لحظات";
    } else if (res.paidBy === "wallet") {
      message = "تم إتمام الرحلة ✓ أُضيف " + fmt(res.captainNet) + " لمحفظتك بعد عمولة " + fmt(res.commission);
    } else {
      message = "تم إتمام الرحلة ✓ حصّلت " + fmt(res.fareFinal || fare) + " نقداً وخُصمت عمولة " + fmt(res.commission) + " من محفظتك";
    }
    return { commission: res ? res.commission : null, message };
  }

  async function startZainCash() {
    if (busy) return;
    const amount = Math.floor(Number($("finAmount").value) || 0);
    if (amount < CFG.MIN_TOPUP || amount > maxTopup()) return validateAmount();
    const p = profile();
    if (!p) return toast("سجّل بيانات الكابتن أولاً");
    busy = true; $("finPayBtn").disabled = true; $("finPayBtn").textContent = "جاري تحويلك إلى زين كاش...";
    try {
      const res = await fetch(CFG.FUNCTIONS_BASE + "/createZainCashTopup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ capId: capId(), phone: p.phone, amount: amount, returnUrl: location.origin + location.pathname })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.redirectUrl) throw new Error(j.error || "init-failed");
      location.href = j.redirectUrl;
    } catch (e) {
      busy = false; $("finPayBtn").textContent = "ادفع عبر زين كاش";
      toast("تعذر بدء الدفع عبر زين كاش، حاول لاحقاً");
      validateAmount();
    }
  }
  $("finPayBtn").onclick = startZainCash;

  function openTopup() {
    selectedAmount = 0; $("finAmount").value = "";
    bg.classList.add("open");
    onBalance(balance);
    renderLedger();
  }
  function closeTopup() { bg.classList.remove("open"); }
  $("finClose").onclick = closeTopup;
  bg.addEventListener("click", (e) => { if (e.target === bg) closeTopup(); });
  bar.onclick = openTopup;

  function handleReturn() {
    const q = new URLSearchParams(location.search);
    const r = q.get("zc");
    if (!r) return;
    history.replaceState(null, "", location.pathname);
    setTimeout(() => {
      if (App.openCaptainScreen) App.openCaptainScreen();
      if (r === "success") toast("تم الدفع بنجاح ✓ يتم تحديث رصيدك");
      else if (r === "pending") toast("عملية الدفع قيد المعالجة، سيُحدَّث رصيدك عند التأكيد");
      else toast("لم تكتمل عملية الدفع");
      setTimeout(openTopup, 600);
    }, 900);
  }

  window.SareeFinance = {
    config: CFG,
    onBalance: onBalance,
    canWork: function () { return !isBlocked(balance); },
    showBlocked: function () {
      toast("تجاوز رصيدك السالب " + CFG.MAX_NEGATIVE.toLocaleString("en-US") + " دينار — سدّد المستحق لتعود لاستقبال الرحلات");
      openTopup();
    },
    completeTrip: completeTrip,
    commissionOf: commissionOf,
    renderLedger: renderLedger,
    openTopup: openTopup
  };
  App.finance = window.SareeFinance;

  window.addEventListener("load", function () {
    loadRemoteSettings();
    handleReturn();
  });
})();
/* =====================================================================
   تكسي سريع - شاشة الكابتن (نسخة مصحّحة ومحسّنة)
   - إصلاح الخريطة (رابط البلاطات كان ناقصاً)
   - إصلاح أزرار: الدعم / الرسائل / المنزل (لوحات حقيقية بدل رسالة مخفية)
   - إصلاح ظهور الرسائل (toast كان خلف الشاشة)
   - موقع السيارة الفعلي عبر GPS (تتبع حي)
   - الطلبات القريبة: مسافة + نطاق بحث + قائمة + دبابيس على الخريطة
   - إضافة صورة الكابتن ولون السيارة ورقمها وحفظها في بيانات الكابتن
   - مراسلة مباشرة بين الكابتن والزبون على الرحلة النشطة
   - (جديد) إصلاح الخريطة: carto صارت تطلب API KEY فتم اعتماد OpenStreetMap + بديل Esri
   - (جديد) مراحل الرحلة: قبول ← موقع الزبون ← «بدأت الرحلة» ← مسار برتقالي (انطلاق/وصول) ← إنهاء
   - (جديد) مسارات حقيقية على الطرق (OSRM) + وقت ومسافة محدّثان + اتجاه السيارة + حركة سلسة
   - (جديد) استرجاع الرحلة الجارية بعد إعادة فتح التطبيق + إشعار عند إلغاء الزبون
   ===================================================================== */
window.addEventListener("load", function () {
  /* ---------- إعدادات يمكنك تعديلها ---------- */
  const SUPPORT_PHONE = "07700000000";      // ← ضع رقم الدعم الحقيقي هنا
  const SUPPORT_WHATSAPP = "9647700000000"; // ← رقم واتساب الدعم بصيغة دولية بدون +
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyBeuinPd0RCMtsnUTMLhnulbh0NGMlKC4I",
    authDomain: "taxi-saree-d1227.firebaseapp.com",
    projectId: "taxi-saree-d1227",
    storageBucket: "taxi-saree-d1227.firebasestorage.app",
    messagingSenderId: "502855369020",
    appId: "1:502855369020:web:e541f7f0e83790526d9e39"
  };
  // ملاحظة: خرائط carto صارت تُظهر علامة "API KEY REQUIRED" بدل أن تُرجع خطأ، لذلك لم يكن البديل يعمل أبداً
  const TILE_PRIMARY = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const TILE_FALLBACK = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
  const OSRM_URL = "https://router.project-osrm.org/route/v1/driving/";
  const TRIP_KEY = "saree_cap_active_trip";
  const DEST_PRESETS = [
    { name: "أي وجهة", lat: null, lng: null },
    { name: "المنصور", lat: 33.3145, lng: 44.3418 },
    { name: "الكرادة", lat: 33.3000, lng: 44.4300 },
    { name: "الأعظمية", lat: 33.3718, lng: 44.3615 },
    { name: "الكاظمية", lat: 33.3798, lng: 44.3375 },
    { name: "الجادرية", lat: 33.2725, lng: 44.3782 },
    { name: "زيونة", lat: 33.3256, lng: 44.4485 },
    { name: "مطار بغداد", lat: 33.2625, lng: 44.2346 }
  ];

  const App = window.SareeApp || {
    BAGHDAD_LAT: 33.3152,
    BAGHDAD_LNG: 44.3661,
    toast: (m) => (typeof showToast === "function" ? showToast(m) : alert(m)),
    fmtDinar: (n) => Number(n || 0).toLocaleString("en-US") + " دينار",
    openOverlay: (id) => {
      document.querySelectorAll(".saree-overlay-screen").forEach(el => el.classList.remove("active"));
      const t = document.getElementById(id);
      if (t) t.classList.add("active");
    },
    closeAllOverlays: () => {
      document.querySelectorAll(".saree-overlay-screen").forEach(el => el.classList.remove("active"));
    }
  };

  /* ---------- الحالة ---------- */
  let isOnline = false;
  let capBalance = 0;
  let capMap = null;
  let ordersLayer = null;
  let tripLayer = null;
  let carMarker = null;
  let accCircle = null;
  let unsubOrders = null;
  let unsubWallet = null;
  let unsubTripChat = null;
  let watchId = null;
  let activeTrip = null;
  let follow = true;
  let gotFirstFix = false;
  let lastPublish = 0;
  let lastRender = 0;
  let allPending = [];
  let selectedId = null;
  const skipped = new Set();

  const FALLBACK_POS = [App.BAGHDAD_LAT, App.BAGHDAD_LNG];
  let capPos = (function () {
    try {
      const p = JSON.parse(localStorage.getItem("saree_cap_last_pos") || "null");
      if (Array.isArray(p) && p.length === 2) return p;
    } catch (e) {}
    return FALLBACK_POS.slice();
  })();

  const prefs = (function () {
    const d = { radius: 5, cats: { "توفير": true, "سوبر": true, "بلس": true }, intercity: false, destIdx: 0 };
    try {
      const s = JSON.parse(localStorage.getItem("saree_cap_prefs") || "null");
      if (s) return Object.assign(d, s, { cats: Object.assign(d.cats, s.cats || {}) });
    } catch (e) {}
    return d;
  })();
  function savePrefs() { localStorage.setItem("saree_cap_prefs", JSON.stringify(prefs)); }

  /* ---------- أدوات ---------- */
  const $ = (id) => document.getElementById(id);
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function getDb() {
    try {
      if (typeof firebase === "undefined" || !firebase.firestore) return null;
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(FIREBASE_CONFIG);
      return firebase.firestore(app);
    } catch (e) { console.warn("Firebase:", e); return null; }
  }
  function distKm(a, b) {
    const R = 6371, rad = (x) => x * Math.PI / 180;
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  function fmtDist(km) { return km < 1 ? Math.round(km * 1000) + " م" : km.toFixed(1) + " كم"; }
  function fmtEta(km) { return Math.max(1, Math.round(km / 25 * 60)) + " د"; }
  function validPt(p) { return Array.isArray(p) && p.length === 2 && isFinite(Number(p[0])) && isFinite(Number(p[1])); }
  function capIdOf(cap) { return "cap_" + String((cap && cap.phone) || "07700000000").replace(/[^\d]/g, ""); }

  function renderDrawerAvatar(cap) {
    const box = $("cDrawerAvatar");
    if (!box) return;
    const photo = cap && (cap.avatarUrl || cap.photoURL || cap.photo || cap.image);
    if (photo) {
      box.innerHTML = '<img src="' + esc(photo) + '" alt="' + esc((cap && cap.name) || "كابتن") + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block">';
      const img = box.querySelector("img");
      if (img) img.onerror = function () { box.textContent = "👤"; };
    } else {
      box.textContent = "👤";
    }
  }

  function loadCaptainProfile() {
    let cap = null;
    try { cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null"); } catch (e) {}
    if (cap) {
      $("cProfName").textContent = cap.name || "كابتن سريع";
      $("cProfPhone").textContent = cap.phone || "";
      renderDrawerAvatar(cap);
    } else {
      renderDrawerAvatar(null);
    }
    return cap;
  }
  /* ---------- التنسيقات ---------- */
  const st = document.createElement("style");
  st.textContent = `
    /* إصلاح: رسالة toast كانت خلف شاشة الكابتن */
    #toast { z-index: 99999 !important; }

    #sareeCaptainScreen {
      position: fixed !important; inset: 0 !important; max-width: 480px; margin: 0 auto;
      background: #E5E7EB; z-index: 9500 !important; display: none; flex-direction: column; overflow: hidden;
    }
    #sareeCaptainScreen.active { display: flex !important; }
    #capFullMap { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }

    .c-top-bar {
      position: absolute; top: 14px; left: 14px; right: 14px; z-index: 500;
      display: flex; justify-content: space-between; align-items: flex-start; pointer-events: none;
    }
    .c-left-col { pointer-events: auto; display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .c-sq-btn {
      pointer-events: auto; width: 44px; height: 44px; border-radius: 12px; background: #fff;
      border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 18px; font-weight: 900; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
    }
    .c-rating-pill { background: #fff; border-radius: 8px; padding: 2px 10px; font-size: 11px; font-weight: 900; color: #1F2937; box-shadow: 0 2px 8px rgba(0,0,0,.12); }
    .c-bal-card { pointer-events: auto; background: #fff; border-radius: 16px; padding: 10px 14px; box-shadow: 0 6px 18px rgba(0,0,0,.15); min-width: 205px; text-align: center; }
    .c-bal-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; font-weight: 900; font-size: 15px; }
    .c-bal-exp { display: none; margin-top: 10px; padding-top: 8px; border-top: 1px solid #F3F4F6; }
    .c-bal-exp.open { display: block; }
    .c-slider-wrap { position: relative; margin: 18px 0 6px; }
    .c-prog { height: 7px; background: #E5E7EB; border-radius: 99px; overflow: hidden; }
    .c-prog-fill { height: 100%; background: #10B981; width: 70%; transition: all .25s; }
    .c-prog-fill.neg { background: #DC2626; width: 35%; }
    .c-bal-bubble { position: absolute; top: -22px; right: 22%; background: #059669; color: #fff; font-size: 10px; font-weight: 900; padding: 2px 7px; border-radius: 99px; }
    .c-bal-bubble.neg { background: #DC2626; }

    /* شريط حالة GPS */
    .c-gps-banner {
      position: absolute; left: 14px; right: 14px; top: 78px; z-index: 480; display: none;
      background: #FEF3C7; color: #92400E; border-radius: 12px; padding: 8px 12px; font-size: 12px; font-weight: 800;
      align-items: center; justify-content: space-between; gap: 8px; box-shadow: 0 3px 10px rgba(0,0,0,.12);
    }
    .c-gps-banner.show { display: flex; }
    .c-gps-banner button { background: #92400E; color: #fff; border: none; border-radius: 8px; padding: 5px 10px; font-weight: 800; font-size: 11px; cursor: pointer; }

    .c-gps-btn, .c-near-btn {
      position: absolute; bottom: 176px; z-index: 500; border: none; background: #fff;
      box-shadow: 0 4px 12px rgba(0,0,0,.15); cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .c-gps-btn { right: 14px; width: 42px; height: 42px; border-radius: 50%; font-size: 18px; }
    .c-gps-btn.following { background: #0D25E8; color: #fff; }
    .c-near-btn { left: 14px; height: 42px; border-radius: 21px; padding: 0 14px; gap: 6px; font-size: 12px; font-weight: 900; color: #111827; }
    .c-near-btn b { background: #FF6B00; color: #fff; border-radius: 99px; min-width: 20px; height: 20px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; padding: 0 5px; }

    .c-float-pills { position: absolute; left: 14px; right: 14px; bottom: 80px; z-index: 500; display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none; }
    .c-pill { pointer-events: auto; background: #fff; border: none; border-radius: 12px; padding: 10px 14px; font-size: 12px; font-weight: 800; color: #374151; box-shadow: 0 4px 12px rgba(0,0,0,.12); display: flex; align-items: center; gap: 6px; cursor: pointer; margin-top: 8px; }
    .c-pill.on { background: #0D25E8; color: #fff; }

    .c-nav { position: absolute; left: 0; right: 0; bottom: 0; height: 68px; background: #fff; z-index: 560; display: flex; justify-content: space-around; align-items: center; border-top: 1px solid #E5E7EB; padding: 0 6px; }
    .c-nitem { background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 3px; font-size: 11px; font-weight: 800; color: #6B7280; cursor: pointer; flex: 1; position: relative; }
    .c-nitem.active { color: #111827; }
    .c-nitem .c-dot { position: absolute; top: -2px; right: 28%; background: #EF4444; color: #fff; border-radius: 99px; min-width: 16px; height: 16px; font-size: 10px; display: none; align-items: center; justify-content: center; padding: 0 4px; }
    .c-nitem .c-dot.show { display: inline-flex; }
    .c-power-btn { width: 52px; height: 52px; border-radius: 50%; background: #0D25E8; color: #fff; border: 4px solid #fff; box-shadow: 0 4px 14px rgba(13,37,232,.38); display: flex; align-items: center; justify-content: center; margin-top: -16px; cursor: pointer; }
    .c-power-btn.online { background: #10B981; box-shadow: 0 4px 14px rgba(16,185,129,.45); }
    .c-power-btn svg { width: 24px; height: 24px; }

    .c-req-sheet { position: absolute; left: 12px; right: 12px; bottom: 78px; z-index: 650; background: #fff; border-radius: 20px; padding: 16px; box-shadow: 0 8px 28px rgba(0,0,0,.22); border: 2px solid #0D25E8; display: none; max-height: 75vh; overflow-y: auto; }
    .c-req-sheet.open { display: block; }
    .c-req-meta { display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
    .c-chip { background: #EFF6FF; color: #1D4ED8; border-radius: 99px; padding: 3px 10px; font-size: 11px; font-weight: 900; }
    .c-chip.warn { background: #FFF1E6; color: #C2410C; }
    .c-trip-chat { margin-top: 10px; border-top: 1px solid #E5E7EB; padding-top: 10px; }
    .c-trip-chat-msgs { max-height: 110px; overflow-y: auto; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px; margin-bottom: 8px; font-size: 12px; }
    .c-trip-chat-row { display: flex; gap: 6px; }
    .c-trip-chat-inp { flex: 1; border: 1.5px solid #D1D5DB; border-radius: 10px; padding: 8px 10px; font-size: 12px; font-weight: 700; }

    /* قائمة الطلبات القريبة */
    .c-near-sheet { position: absolute; left: 0; right: 0; bottom: 68px; max-height: 58%; z-index: 640; background: #fff; border-radius: 22px 22px 0 0; box-shadow: 0 -8px 28px rgba(0,0,0,.2); display: none; flex-direction: column; }
    .c-near-sheet.open { display: flex; }
    .c-near-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px 8px; font-weight: 900; font-size: 15px; }
    .c-near-list { overflow-y: auto; padding: 0 12px 12px; }
    .c-near-item { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px; border: 1px solid #ECEEF2; border-radius: 14px; margin-bottom: 8px; cursor: pointer; background: #FAFBFD; }
    .c-near-item:active { background: #EFF6FF; }
    .c-near-empty { text-align: center; padding: 28px 12px; color: #6B7280; font-size: 13px; font-weight: 700; }

    /* لوحات الدعم والرسائل */
    .c-panel { position: absolute; left: 0; right: 0; top: 0; bottom: 68px; z-index: 540; background: #F5F6F8; display: none; flex-direction: column; overflow-y: auto; }
    .c-panel.open { display: flex; }
    .c-panel-head { background: #fff; padding: 16px; font-weight: 900; font-size: 17px; border-bottom: 1px solid #ECEEF2; text-align: right; position: sticky; top: 0; }
    .c-card { background: #fff; border-radius: 16px; padding: 14px; margin: 12px 14px 0; box-shadow: 0 2px 10px rgba(0,0,0,.04); text-align: right; }
    .c-act { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: calc(100% - 28px); margin: 10px 14px 0; background: #fff; border: none; border-radius: 16px; padding: 16px; font-weight: 900; font-size: 14px; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.04); color: #111827; }
    .c-faq summary { font-weight: 800; font-size: 13px; cursor: pointer; padding: 6px 0; }
    .c-faq p { font-size: 12px; color: #4B5563; padding: 4px 0 8px; line-height: 1.7; }
    .c-msg { border-right: 4px solid #0D25E8; }
    .c-msg small { color: #9CA3AF; font-size: 11px; }

    /* نافذة إعدادات الرحلة */
    .c-modal-bg { position: absolute; inset: 0; background: rgba(0,0,0,.55); z-index: 700; display: none; align-items: flex-end; }
    .c-modal-bg.open { display: flex; }
    .c-modal { width: 100%; background: #fff; border-radius: 22px 22px 0 0; padding: 18px 16px 22px; max-height: 85%; overflow-y: auto; text-align: right; }
    .c-modal h3 { font-size: 16px; font-weight: 900; margin-bottom: 12px; }
    .c-lbl { font-size: 12px; font-weight: 800; color: #374151; margin: 12px 0 6px; display: block; }
    .c-seg { display: flex; gap: 6px; flex-wrap: wrap; }
    .c-seg button { flex: 1; min-width: 56px; border: 1.5px solid #E5E7EB; background: #fff; border-radius: 10px; padding: 9px 6px; font-weight: 800; font-size: 12px; cursor: pointer; }
    .c-seg button.on { background: #0D25E8; border-color: #0D25E8; color: #fff; }
    .c-select { width: 100%; padding: 10px; border: 1.5px solid #E5E7EB; border-radius: 10px; font-weight: 700; font-size: 13px; background: #fff; }
    .c-primary { width: 100%; background: #0D25E8; color: #fff; border: none; padding: 13px; border-radius: 12px; font-weight: 900; font-size: 14px; cursor: pointer; margin-top: 16px; }

    .c-ord-pin { background: #FF6B00; color: #fff; font-weight: 900; font-size: 11px; padding: 3px 8px; border-radius: 99px; border: 2px solid #fff; box-shadow: 0 3px 8px rgba(0,0,0,.3); white-space: nowrap; transform: translate(-50%, -50%); display: inline-block; }
    .c-ord-pin.rush { background: #DC2626; }
    .c-ord-pin.sel { background: #0D25E8; transform: translate(-50%, -50%) scale(1.2); }
    .c-car-pin { font-size: 30px; filter: drop-shadow(0 3px 6px rgba(0,0,0,.4)); }
    .c-car-wrap { position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; }
    .c-head { position: absolute; inset: 0; opacity: 0; transition: transform .4s linear, opacity .3s; pointer-events: none; }
    .c-head.on { opacity: 1; }
    .c-head::before { content: ""; position: absolute; top: -5px; left: 50%; margin-left: -8px; border-left: 8px solid transparent; border-right: 8px solid transparent; border-bottom: 14px solid #0D25E8; filter: drop-shadow(0 1px 2px rgba(0,0,0,.35)); }
    .c-cust-pin, .c-flag-pin { width: 38px; height: 38px; border-radius: 50%; background: #fff; border: 3px solid #FF6B00; box-shadow: 0 4px 12px rgba(255,107,0,.5); display: flex; align-items: center; justify-content: center; font-size: 20px; }
    .c-flag-pin { border-color: #0D25E8; box-shadow: 0 4px 12px rgba(13,37,232,.45); }
    .leaflet-tooltip.c-tip { font-weight: 900; font-size: 11px; border-radius: 8px; padding: 2px 8px; border: none; box-shadow: 0 2px 8px rgba(0,0,0,.25); }

    .c-drawer-bg { position: fixed; inset: 0; background: rgba(0,0,0,.6); z-index: 9600; display: none; }
    .c-drawer-bg.open { display: flex; }
    .c-drawer { width: 86%; max-width: 350px; background: #18191C; color: #fff; height: 100%; padding: 20px 16px; display: flex; flex-direction: column; margin-left: auto; }
    .c-ditem { display: flex; align-items: center; justify-content: space-between; padding: 16px 8px; border-bottom: 1px solid #27292E; font-size: 14px; font-weight: 700; cursor: pointer; }
    .c-ditem.highlight { border: 1.5px solid #EF4444; border-radius: 10px; margin: 4px 0; }

    .c-fin-modal { position: fixed; inset: 0; max-width: 480px; margin: 0 auto; background: #141518; color: #fff; z-index: 9700; display: none; flex-direction: column; overflow-y: auto; }
    .c-fin-modal.open { display: flex; }
    .c-tx-row { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid #24262B; }
    .c-badge-in { background: #10B981; color: #052E16; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
    .c-badge-out { background: #374151; color: #E5E7EB; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
  `;
  document.head.appendChild(st);
     /* ---------- بناء الشاشة ---------- */
  const POWER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/></svg>';
  const capView = document.createElement("div");
  capView.id = "sareeCaptainScreen";
  capView.className = "saree-overlay-screen";
  capView.innerHTML = `
    <div id="capFullMap"></div>

    <div class="c-top-bar">
      <div class="c-left-col">
        <button type="button" class="c-sq-btn" id="cStatBtn" title="الأرباح">📊</button>
        <div class="c-rating-pill" id="cRatingVal">4.9</div>
      </div>
      <div class="c-bal-card">
        <div class="c-bal-row" id="cToggleBal">
          <span style="font-size:12px">⌃</span>
          <span id="cTopBalVal" style="color:#059669">0 دينار</span>
          <span style="color:#6B7280;font-size:12px">الرصيد:</span>
        </div>
        <div class="c-bal-exp open" id="cBalExp">
          <div class="c-slider-wrap">
            <span class="c-bal-bubble" id="cBalBubble">0</span>
            <div class="c-prog"><div class="c-prog-fill" id="cBalFill"></div></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#6B7280;margin-bottom:8px">
            <span>-10,000</span><span>الحد المتاح</span>
          </div>
          <button type="button" id="cTopUpBtn" style="width:100%;background:none;color:#0D25E8;border:none;padding:4px;font-weight:900;font-size:14px;cursor:pointer">زيادة الحساب</button>
        </div>
      </div>
      <button type="button" class="c-sq-btn" id="cOpenMenuBtn" title="القائمة">☰</button>
    </div>

    <div class="c-gps-banner" id="cGpsBanner">
      <span id="cGpsBannerTxt">فعّل الموقع (GPS) ليظهر موقع سيارتك الفعلي</span>
      <button type="button" id="cGpsRetry">إعادة المحاولة</button>
    </div>

    <button type="button" class="c-gps-btn following" id="cGpsBtn" title="موقعي">🎯</button>
    <button type="button" class="c-near-btn" id="cNearBtn">📍 الطلبات القريبة <b id="cNearCount">0</b></button>

    <div class="c-float-pills">
      <div>
        <button type="button" class="c-pill" id="cDestFilterBtn">⭐ اختيار نقطة الوصول</button>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end">
        <button type="button" class="c-pill" id="cIntercityBtn">🛣️ بين المحافظات</button>
        <button type="button" class="c-pill" id="cTripSettingsBtn">⚙️ إعدادات الرحلة</button>
      </div>
    </div>

    <div class="c-near-sheet" id="cNearSheet">
      <div class="c-near-head">
        <button type="button" id="cNearClose" style="background:none;border:none;font-size:18px;cursor:pointer">✕</button>
        <span id="cNearTitle">الطلبات القريبة</span>
      </div>
      <div class="c-near-list" id="cNearList"></div>
    </div>

    <div class="c-req-sheet" id="cReqSheet">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <strong style="font-size:15px;color:#0D25E8" id="cReqTitle">🔔 طلب رحلة جديد</strong>
        <strong style="font-size:16px;color:#059669" id="cReqFare">2,500 دينار</strong>
      </div>
      <div class="c-req-meta" id="cReqMeta"></div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:4px" id="cReqFrom">🟠 من: بغداد</div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:12px" id="cReqTo">🔵 إلى: بغداد</div>
      <div style="display:flex;gap:8px" id="cReqActions"></div>
      <div class="c-trip-chat" id="cTripChatBox" style="display:none">
        <div class="c-trip-chat-msgs" id="cTripChatMsgs"></div>
        <div class="c-trip-chat-row">
          <input type="text" id="cTripChatInp" class="c-trip-chat-inp" placeholder="راسل الزبون...">
          <button type="button" id="cTripChatSend" style="background:#0D25E8;color:#fff;border:none;border-radius:10px;padding:0 12px;font-weight:800;font-size:12px;cursor:pointer">إرسال</button>
        </div>
      </div>
    </div>

    <!-- لوحة الرسائل -->
    <div class="c-panel" id="cMsgPanel">
      <div class="c-panel-head">💬 الرسائل</div>
      <div id="cMsgList"></div>
    </div>

    <!-- لوحة الدعم -->
    <div class="c-panel" id="cSupportPanel">
      <div class="c-panel-head">🎧 الدعم</div>
      <div class="c-card" style="font-size:13px;font-weight:700">فريق دعم الكباتن متاح على مدار الساعة. اختر الطريقة المناسبة للتواصل:</div>
      <button type="button" class="c-act" id="cSupCall"><span>‹</span><span>📞 اتصال هاتفي بالدعم</span></button>
      <button type="button" class="c-act" id="cSupWa"><span>‹</span><span>💬 مراسلة عبر واتساب</span></button>
      <div class="c-card c-faq">
        <strong style="font-size:14px">أسئلة شائعة</strong>
        <details><summary>كيف أبدأ باستقبال الطلبات؟</summary><p>اضغط على الزر الأزرق في المنتصف ليتحول إلى الأخضر، وتأكد من تفعيل GPS.</p></details>
        <details><summary>لا تظهر لي طلبات قريبة</summary><p>زد نطاق البحث من «إعدادات الرحلة» وتأكد من اتصالك بالإنترنت وتفعيل الموقع.</p></details>
        <details><summary>كيف أزيد رصيدي؟</summary><p>اضغط «زيادة الحساب» أعلى الشاشة واختر طريقة الشحن المناسبة.</p></details>
      </div>
    </div>

    <div class="c-nav">
      <button type="button" class="c-nitem" id="cNavSupport"><span>🎧</span><span>الدعم</span></button>
      <button type="button" class="c-nitem" id="cNavBonus"><span>📊</span><span>الحوافز</span></button>
      <button type="button" class="c-power-btn" id="cPowerBtn" title="تفعيل/إيقاف">${POWER_SVG}</button>
      <button type="button" class="c-nitem" id="cNavMsgs"><span>💬</span><span>الرسائل</span><i class="c-dot" id="cMsgDot">0</i></button>
      <button type="button" class="c-nitem active" id="cNavHome"><span>🏠</span><span>المنزل</span></button>
    </div>

    <!-- نافذة إعدادات الرحلة -->
    <div class="c-modal-bg" id="cSetModal">
      <div class="c-modal">
        <h3>⚙️ إعدادات الرحلة</h3>
        <span class="c-lbl">نطاق البحث عن الطلبات</span>
        <div class="c-seg" id="cRadiusSeg"></div>
        <span class="c-lbl">فئات الرحلات المقبولة</span>
        <div class="c-seg" id="cCatSeg"></div>
        <span class="c-lbl">نقطة الوصول المفضلة (تُظهر الطلبات المتجهة نحوها)</span>
        <select class="c-select" id="cDestSel"></select>
        <button type="button" class="c-primary" id="cSetSave">حفظ</button>
      </div>
    </div>

    <div class="c-drawer-bg" id="cDrawerBg">
      <div class="c-drawer">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:22px">
          <button type="button" id="cCloseDrawer" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer">✕</button>
          <div style="display:flex;align-items:center;gap:12px;text-align:right">
            <div>
              <strong style="display:block;font-size:15px" id="cProfName">كابتن سريع</strong>
              <span style="font-size:12px;color:#9CA3AF" id="cProfPhone">+9647700000000</span>
            </div>
            <div id="cDrawerAvatar" style="width:48px;height:48px;border-radius:50%;background:#E5E7EB;color:#374151;display:flex;align-items:center;justify-content:center;font-size:24px;overflow:hidden;flex-shrink:0">👤</div>
          </div>
        </div>
        <div class="c-ditem" id="cMenuHistory"><span>‹</span><span>تاريخ الرحلات 🕒</span></div>
        <div class="c-ditem highlight" id="cMenuEarnings"><span>‹</span><span>المستحقات والارباح 📈</span></div>
        <div class="c-ditem" id="cMenuSettings"><span>‹</span><span>اعدادات الحساب ⚙️</span></div>
        <div class="c-ditem" id="cMenuCustomer"><span>‹</span><span>العودة إلى الرئيسية 🏠</span></div>
        <div style="margin-top:auto;text-align:center;font-size:11px;color:#6B7280">سريع كابتن • إصدار 3.6.0</div>
      </div>
    </div>

    <div class="c-fin-modal" id="cFinModal">
      <div style="padding:16px;display:flex;justify-content:space-between;align-items:center">
        <button type="button" id="cCloseFin" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer">✕</button>
        <span style="background:#27292E;padding:4px 14px;border-radius:99px;font-size:12px;font-weight:800">رصيدك</span>
        <span></span>
      </div>
      <div style="padding:18px 20px;display:flex;justify-content:space-between;align-items:center">
        <button type="button" id="cFinRechargeBtn" style="width:44px;height:44px;border-radius:12px;background:#2563EB;color:#fff;border:none;font-size:24px;font-weight:900;cursor:pointer">+</button>
        <strong style="font-size:28px;font-weight:900" id="cFinMainBal">0 دينار</strong>
      </div>
      <div style="padding:12px 20px;background:#1C1E22;display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#9CA3AF">
        <span id="cFinWithdrawable" style="color:#fff">0 دينار</span>
        <span>الرصيد المتاح للسحب:</span>
      </div>
      <div style="padding:16px 20px 8px;font-size:16px;font-weight:900;text-align:right">قائمة العمليات المالية</div>
      <div id="cTxList"></div>
    </div>
  `;
  document.body.appendChild(capView);
     /* ---------- الخريطة وموقع السيارة ---------- */
  function carIcon() {
    return L.divIcon({
      className: "",
      html: '<div class="c-car-wrap"><div class="c-head"></div><div class="c-car-pin">🚘</div></div>',
      iconSize: [44, 44], iconAnchor: [22, 22]
    });
  }

  let carHeading = 0, carAnim = null;
  function setHeading(deg) {
    carHeading = deg;
    const el = carMarker && carMarker.getElement();
    const h = el && el.querySelector(".c-head");
    if (h) { h.classList.add("on"); h.style.transform = "rotate(" + deg + "deg)"; }
  }
  function bearing(a, b) {
    const r = function (x) { return x * Math.PI / 180; };
    const y = Math.sin(r(b[1] - a[1])) * Math.cos(r(b[0]));
    const x = Math.cos(r(a[0])) * Math.sin(r(b[0])) - Math.sin(r(a[0])) * Math.cos(r(b[0])) * Math.cos(r(b[1] - a[1]));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  // حركة سلسة للسيارة بين قراءتين من GPS
  function moveCar(to) {
    if (!carMarker) return;
    const from = carMarker.getLatLng();
    cancelAnimationFrame(carAnim);
    if (distKm([from.lat, from.lng], to) > 1) { carMarker.setLatLng(to); return; }
    const t0 = performance.now(), dur = 900;
    const dLat = to[0] - from.lat, dLng = to[1] - from.lng;
    (function step(now) {
      const k = Math.min(1, (now - t0) / dur);
      carMarker.setLatLng([from.lat + dLat * k, from.lng + dLng * k]);
      if (k < 1) carAnim = requestAnimationFrame(step);
    })(t0);
  }

  // مسار حقيقي على الطرق (OSRM) مع بديل خط مباشر عند فشل الاتصال
  async function osrmRoute(from, to) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(function () { ctrl.abort(); }, 7000);
      const r = await fetch(OSRM_URL + from[1] + "," + from[0] + ";" + to[1] + "," + to[0] + "?overview=full&geometries=geojson", { signal: ctrl.signal });
      clearTimeout(t);
      const d = await r.json();
      const rt = d && d.routes && d.routes[0];
      if (rt && rt.geometry && rt.geometry.coordinates && rt.geometry.coordinates.length > 1) {
        const pts = rt.geometry.coordinates.map(function (c) { return [c[1], c[0]]; });
        pts.push(to);
        return { pts: pts, km: rt.distance / 1000, min: rt.duration / 60, approx: false };
      }
    } catch (_) {}
    const km = distKm(from, to) * 1.3;
    return { pts: [from, to], km: km, min: km / 25 * 60, approx: true };
  }

  function initCapMap() {
    if (capMap || typeof L === "undefined") return;
    capMap = L.map("capFullMap", { zoomControl: false, attributionControl: false }).setView(capPos, 15);
    let tileErrors = 0, switched = false;
    const primary = L.tileLayer(TILE_PRIMARY, { maxZoom: 19, subdomains: "abc" }).addTo(capMap);
    primary.on("tileerror", function () {
      tileErrors++;
      if (switched || tileErrors < 4) return;
      switched = true;
      capMap.removeLayer(primary);
      L.tileLayer(TILE_FALLBACK, { maxZoom: 19 }).addTo(capMap);
      App.toast("تم التبديل إلى خريطة بديلة");
    });
    L.control.attribution({ prefix: false, position: "bottomleft" }).addAttribution("© OpenStreetMap").addTo(capMap);

    ordersLayer = L.layerGroup().addTo(capMap);
    tripLayer = L.layerGroup().addTo(capMap);
    accCircle = L.circle(capPos, { radius: 30, color: "#0D25E8", weight: 1, fillColor: "#0D25E8", fillOpacity: 0.08 }).addTo(capMap);
    carMarker = L.marker(capPos, { icon: carIcon(), zIndexOffset: 1000 }).addTo(capMap);

    capMap.on("dragstart", function () { setFollow(false); });
  }

  function setFollow(v) {
    follow = v;
    $("cGpsBtn").classList.toggle("following", v);
  }

  function showGpsBanner(msg) {
    $("cGpsBannerTxt").textContent = msg;
    $("cGpsBanner").classList.add("show");
  }
  function hideGpsBanner() { $("cGpsBanner").classList.remove("show"); }

  function onPosition(pos) {
    const prev = capPos.slice();
    capPos = [pos.coords.latitude, pos.coords.longitude];
    try { localStorage.setItem("saree_cap_last_pos", JSON.stringify(capPos)); } catch (e) {}
    hideGpsBanner();
    // اتجاه السيارة: من حساس الجهاز إن توفّر، وإلا من اتجاه الحركة
    const hd = pos.coords.heading;
    if (hd != null && isFinite(hd) && (pos.coords.speed || 0) > 1) setHeading(hd);
    else if (gotFirstFix && distKm(prev, capPos) > 0.008) setHeading(bearing(prev, capPos));
    if (carMarker) { if (gotFirstFix) moveCar(capPos); else carMarker.setLatLng(capPos); }
    if (accCircle) { accCircle.setLatLng(capPos); accCircle.setRadius(Math.max(15, pos.coords.accuracy || 30)); }
    if (capMap && (follow || !gotFirstFix)) {
      if (!gotFirstFix) capMap.setView(capPos, 16); else capMap.panTo(capPos, { animate: true });
    }
    gotFirstFix = true;
    publishLocation();
    tripTick();
    if (Date.now() - lastRender > 4000) renderOrders();
  }

  function onPositionError(err) {
    if (err && err.code === 1) showGpsBanner("تم رفض إذن الموقع. فعّله من إعدادات المتصفح/التطبيق ثم أعد المحاولة");
    else showGpsBanner("تعذر تحديد موقعك الحالي. تأكد من تشغيل GPS");
  }

  function startTracking() {
    if (!navigator.geolocation) { showGpsBanner("جهازك لا يدعم تحديد الموقع"); return; }
    if (watchId !== null) return;
    watchId = navigator.geolocation.watchPosition(onPosition, onPositionError, {
      enableHighAccuracy: true, maximumAge: 3000, timeout: 15000
    });
  }
  function stopTracking() {
    if (watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }

  function publishLocation() {
    if ((!isOnline && !activeTrip) || Date.now() - lastPublish < (activeTrip ? 4000 : 10000)) return;
    const db = getDb();
    if (!db) return;
    lastPublish = Date.now();
    const cap = loadCaptainProfile();
    db.collection("captain_locations").doc(capIdOf(cap)).set({
      lat: capPos[0], lng: capPos[1], ts: Date.now(), online: true, heading: Math.round(carHeading),
      name: (cap && cap.name) || "كابتن سريع", car: (cap && cap.car) || ""
    }, { merge: true }).catch(function () {});
  }
  function markOffline() {
    const db = getDb();
    if (!db) return;
    db.collection("captain_locations").doc(capIdOf(loadCaptainProfile())).set({ online: false, ts: Date.now() }, { merge: true }).catch(function () {});
  }

  /* ---------- فتح/إغلاق الشاشة ---------- */
  /* ---------- تسجيل الكابتن يتم من «الحساب» فقط ---------- */
  function openAccountCapReg() {
    if (typeof App.openAccountScreen === "function") App.openAccountScreen("capreg");
    else App.toast("افتح «الحساب» ثم اختر تسجيل حساب كابتن");
  }
  // رقم عراقي بصيغة 07XXXXXXXXX أو null إن كان غير صالح (الهاتف = معرّف محفظة الكابتن)
  function normPhoneIQ(raw) {
    let d = String(raw || "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[^\d]/g, "");
    if (d.indexOf("964") === 0) d = "0" + d.slice(3);
    else if (d.length === 10 && d[0] === "7") d = "0" + d;
    return /^07\d{9}$/.test(d) ? d : null;
  }

  App.openCaptainScreen = function () {
    // لا تُفتح واجهة الكابتن بدون حساب كابتن مسجّل من «الحساب»
    let regCap = null;
    try { regCap = JSON.parse(localStorage.getItem("saree_cap_data") || "null"); } catch (e) {}
    if (!regCap || !regCap.phone) {
      App.toast("سجّل حساب الكابتن من «الحساب» أولاً");
      openAccountCapReg();
      return;
    }
    loadCaptainProfile();
    App.openOverlay("sareeCaptainScreen");
    initCapMap();
    setTimeout(function () { if (capMap) { capMap.invalidateSize(); if (!activeTrip) capMap.setView(capPos, 16); } }, 150);
    startTracking();
    syncCaptainWallet();
    showPanel(null);
    refreshMsgDot();
    if (activeTrip) enterPhase(); else resumeTrip();
  };

  new MutationObserver(function () {
    if (!capView.classList.contains("active")) {
      if (unsubWallet) { unsubWallet(); unsubWallet = null; }
      if (activeTrip) return; // الرحلة الجارية تستمر بالتتبع ونشر الموقع حتى لو خرج الكابتن من الشاشة
      if (isOnline) return;   // البحث عن الرحلات يبقى يعمل حتى يطفئه الكابتن يدوياً من الزر الأزرق
      stopTracking();
      if (unsubTripChat) { unsubTripChat(); unsubTripChat = null; }
    }
  }).observe(capView, { attributes: true, attributeFilter: ["class"] });
     const oldDriverView = document.getElementById("driverView");
  if (oldDriverView) {
    new MutationObserver(function () {
      if (oldDriverView.classList.contains("active")) {
        oldDriverView.classList.remove("active");
        App.openCaptainScreen();
      }
    }).observe(oldDriverView, { attributes: true, attributeFilter: ["class"] });
  }

  document.addEventListener("click", function (e) {
    if (!e.target || !e.target.closest) return;
    if (e.target.closest("#roleDriverBtn")) setTimeout(App.openCaptainScreen, 200);
    if (e.target.closest("#patchCaptainBtn, #bannerCaptainRegBtn, #accGoCaptainRow")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      // مسجّل ← لوحة الكابتن، غير مسجّل ← نموذج التسجيل داخل الحساب
      if (localStorage.getItem("saree_cap_data")) App.openCaptainScreen(); else openAccountCapReg();
      return;
    }
    // التحقق من الهاتف عند حفظ حساب الكابتن في «الحساب»
    if (e.target.closest("#aSaveCapBtn")) {
      const inp = document.getElementById("aCapPhoneInp");
      if (!inp) return;
      const p = normPhoneIQ(inp.value);
      if (!p) {
        e.preventDefault();
        e.stopImmediatePropagation();
        App.toast("أدخل رقم هاتف عراقي صحيح، مثال: 07701234567");
        return;
      }
      inp.value = p;
    }
  }, true);

  /* ---------- الاتصال / الطلبات القريبة ---------- */
  function goOnline() {
    isOnline = true;
    $("cPowerBtn").classList.add("online");
    App.toast("أنت متصل الآن • جاري البحث عن الطلبات القريبة ✓");
    lastPublish = 0;
    publishLocation();
    listenRides();
  }
  function goOffline(silent) {
    isOnline = false;
    $("cPowerBtn").classList.remove("online");
    if (!silent) App.toast("تم إيقاف استقبال الطلبات");
    if (unsubOrders) { unsubOrders(); unsubOrders = null; }
    allPending = [];
    selectedId = null;
    if (ordersLayer) ordersLayer.clearLayers();
    $("cReqSheet").classList.remove("open");
    $("cNearSheet").classList.remove("open");
    updateNearCount(0);
    markOffline();
  }
  App.stopCaptainSearch = function () {
    if (isOnline) goOffline(true);
    if (!activeTrip) stopTracking();
  };
  $("cPowerBtn").onclick = function () {
    if (activeTrip) { App.toast("لديك رحلة جارية — أنهِها أولاً"); return; }
    if (isOnline) goOffline(); else goOnline();
  };

  function listenRides() {
    const db = getDb();
    if (!db) { App.toast("تعذر الاتصال بالخادم، تحقق من الإنترنت"); return; }
    if (unsubOrders) unsubOrders();
    unsubOrders = db.collection("طلبات_الركوب").where("status", "==", "pending").onSnapshot(function (snap) {
      const list = [];
      snap.forEach(function (d) { list.push(Object.assign({ id: d.id }, d.data())); });
      allPending = list;
      renderOrders();
    }, function (err) {
      console.warn(err);
      App.toast("تعذر جلب الطلبات حالياً");
    });
  }

  function computeNearby() {
    const dest = DEST_PRESETS[prefs.destIdx] || DEST_PRESETS[0];
    const out = [];
    allPending.forEach(function (o) {
      if (skipped.has(o.id)) return;
      const pt = o["إحداثيات العميل"];
      if (!validPt(pt)) return;
      const pickup = [Number(pt[0]), Number(pt[1])];
      const d = distKm(capPos, pickup);
      if (d > prefs.radius) return;
      const cat = o["فئة الرحلة"] || "سوبر";
      if (prefs.cats[cat] === false) return;
      if (dest.lat !== null) {
        const dp = o["إحداثيات نقطة الإسقاط"];
        if (!validPt(dp) || distKm([Number(dp[0]), Number(dp[1])], [dest.lat, dest.lng]) > 4) return;
      }
      out.push({ o: o, pickup: pickup, km: d });
    });
    out.sort(function (a, b) {
      const ra = a.o["مستعجل"] ? 1 : 0, rb = b.o["مستعجل"] ? 1 : 0;
      return rb - ra || a.km - b.km;
    });
    return out;
  }

  function updateNearCount(n) { $("cNearCount").textContent = n; }

  function renderOrders() {
    lastRender = Date.now();
    if (!isOnline || activeTrip) return;
    const near = computeNearby();
    updateNearCount(near.length);

    if (ordersLayer) {
      ordersLayer.clearLayers();
      near.forEach(function (n) {
        const o = n.o;
        const cls = "c-ord-pin" + (o["مستعجل"] ? " rush" : "") + (o.id === selectedId ? " sel" : "");
        const m = L.marker(n.pickup, {
          icon: L.divIcon({ className: "", html: '<span class="' + cls + '">' + Number(o["رقم الأجرة"] || 0).toLocaleString("en-US") + '</span>', iconSize: [0, 0] })
        }).addTo(ordersLayer);
        m.on("click", function () { selectOrder(o.id); });
      });
    }

    if (selectedId && !near.some(function (n) { return n.o.id === selectedId; })) {
      selectedId = null;
      $("cReqSheet").classList.remove("open");
      App.toast("لم يعد الطلب متاحاً");
    }
    if (!selectedId && near.length) showOrder(near[0].o, near[0].km);
    else if (!near.length) $("cReqSheet").classList.remove("open");

    if ($("cNearSheet").classList.contains("open")) renderNearList(near);
  }

  function renderNearList(near) {
    near = near || computeNearby();
    $("cNearTitle").textContent = "الطلبات القريبة (" + near.length + ") • ضمن " + prefs.radius + " كم";
    $("cNearList").innerHTML = near.length ? near.map(function (n) {
      const o = n.o;
      return '<div class="c-near-item" data-id="' + esc(o.id) + '">' +
        '<div style="text-align:right;flex:1;min-width:0">' +
        '<div style="font-weight:900;font-size:13px">' + esc(o["من"] || "") + '</div>' +
        '<div style="font-size:12px;color:#6B7280;margin-top:2px">إلى: ' + esc(o["إلى"] || "") + '</div>' +
        '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><span class="c-chip">' + fmtDist(n.km) + ' • ' + fmtEta(n.km) + '</span>' +
        '<span class="c-chip">' + esc(o["فئة الرحلة"] || "سوبر") + '</span>' +
        (o["مستعجل"] ? '<span class="c-chip warn">⚡ مستعجل</span>' : '') + '</div></div>' +
        '<strong style="color:#059669;font-size:14px;white-space:nowrap">' + App.fmtDinar(o["رقم الأجرة"]) + '</strong></div>';
    }).join("") : '<div class="c-near-empty">' + (isOnline ? "لا توجد طلبات ضمن نطاقك حالياً.<br>جرّب زيادة نطاق البحث من «إعدادات الرحلة»." : "فعّل الزر الأزرق في الأسفل لبدء استقبال الطلبات.") + '</div>';
  }

  $("cNearList").addEventListener("click", function (e) {
    const it = e.target.closest(".c-near-item");
    if (!it) return;
    $("cNearSheet").classList.remove("open");
    selectOrder(it.getAttribute("data-id"));
  });

  function selectOrder(id) {
    const n = computeNearby().find(function (x) { return x.o.id === id; });
    if (!n) return;
    selectedId = id;
    setFollow(false);
    if (capMap) capMap.fitBounds(L.latLngBounds([capPos, n.pickup]), { padding: [60, 60], maxZoom: 16 });
    showOrder(n.o, n.km);
    renderOrders();
  }

  function resetReqActions() {
    $("cTripChatBox").style.display = "none";
    $("cReqActions").innerHTML =
      '<button type="button" id="cAcceptBtn" style="flex:2;background:#0D25E8;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">قبول الرحلة ✓</button>' +
      '<button type="button" id="cSkipBtn" style="flex:1;background:#F3F4F6;color:#374151;border:none;padding:12px;border-radius:12px;font-weight:800;cursor:pointer">تخطي</button>';
  }
    function showOrder(order, km) {
    selectedId = order.id;
    const sheet = $("cReqSheet");
    if (km == null) {
      const pt = order["إحداثيات العميل"];
      km = validPt(pt) ? distKm(capPos, [Number(pt[0]), Number(pt[1])]) : 0;
    }
    resetReqActions();
    $("cReqTitle").textContent = "🔔 طلب (" + (order["فئة الرحلة"] || "سوبر") + ")" + (order["مستعجل"] ? " ⚡ مستعجل" : "");
    $("cReqFare").textContent = App.fmtDinar(order["رقم الأجرة"]);
    $("cReqMeta").innerHTML = '<span class="c-chip">📍 يبعد ' + fmtDist(km) + '</span><span class="c-chip">⏱ ~' + fmtEta(km) + '</span>' +
      '<span class="c-chip">' + esc(order["طريقة الدفع"] || "نقداً") + '</span>';
    $("cReqFrom").textContent = "🟠 من: " + (order["من"] || "");
    $("cReqTo").textContent = "🔵 إلى: " + (order["إلى"] || "");
    sheet.classList.add("open");

    $("cSkipBtn").onclick = function () {
      skipped.add(order.id);
      selectedId = null;
      sheet.classList.remove("open");
      renderOrders();
    };
    $("cAcceptBtn").onclick = function () { acceptOrder(order); };
  }

  /* ---------- مراسلة الزبون ---------- */
  let tripChatInit = false, tripCustCount = 0;
  function attachCaptainTripChat(rideId) {
    if (unsubTripChat) {
      try { unsubTripChat(); } catch (_) {}
      unsubTripChat = null;
    }
    tripChatInit = false; tripCustCount = 0;
    const db = getDb();
    const msgsEl = $("cTripChatMsgs");
    if (!db || !rideId || !msgsEl) return;
    msgsEl.innerHTML = '<div style="color:#64748B;text-align:center;font-weight:700">المراسلة المباشرة مع الزبون مفعّلة</div>';
    try {
      unsubTripChat = db.collection("rides").doc(rideId).collection("messages").orderBy("createdAt", "asc").onSnapshot(function (snap) {
        let cust = 0;
        if (!snap.empty) {
          msgsEl.innerHTML = "";
          snap.forEach(function (d) {
            const m = d.data() || {};
            if (m.sender !== "captain") cust++;
            const row = document.createElement("div");
            row.style.cssText = "padding:5px 8px;border-radius:8px;margin-bottom:5px;font-weight:700;background:" + (m.sender === "captain" ? "#EFF6FF" : "#F3F4F6");
            row.textContent = (m.sender === "captain" ? "أنت: " : "الزبون: ") + (m.text || "");
            msgsEl.appendChild(row);
          });
          msgsEl.scrollTop = msgsEl.scrollHeight;
        }
        if (tripChatInit && cust > tripCustCount && $("cTripChatBox").style.display === "none") App.toast("رسالة جديدة من الزبون 💬");
        tripChatInit = true; tripCustCount = cust;
      });
    } catch (_) {}
  }

  /* =====================================================================
     الرحلة الجارية — مرحلتان:
       toPickup : بعد القبول → موقع الزبون + مسار أزرق من سيارتك إليه
       inTrip   : بعد «بدأت الرحلة» → نقطة الانطلاق والوصول + مسار برتقالي
     ===================================================================== */
  let tripPhase = null;
  let tripRouteLine = null, tripRouteAt = 0, tripRoutePos = null, tripRouteSeq = 0, tripFitted = false;
  let tripArrivedToast = false, unsubTripDoc = null;

  function tripTargets(order) {
    const pt = order && order["إحداثيات العميل"], dp = order && order["إحداثيات نقطة الإسقاط"];
    return {
      pickup: validPt(pt) ? [Number(pt[0]), Number(pt[1])] : null,
      dropoff: validPt(dp) ? [Number(dp[0]), Number(dp[1])] : null
    };
  }

  function tripPin(cls, emoji) {
    return L.divIcon({ className: "", html: '<div class="' + cls + '">' + emoji + '</div>', iconSize: [38, 38], iconAnchor: [19, 19] });
  }

  function drawTripMarkers() {
    if (!tripLayer || !activeTrip) return;
    tripLayer.clearLayers();
    const t = tripTargets(activeTrip);
    const tip = { permanent: true, direction: "top", offset: [0, -18], className: "c-tip" };
    if (t.pickup) {
      L.marker(t.pickup, { icon: tripPin("c-cust-pin", tripPhase === "toPickup" ? "🧍" : "🟠") })
        .addTo(tripLayer).bindTooltip(tripPhase === "toPickup" ? "موقع الزبون" : "نقطة الانطلاق", tip);
    }
    if (tripPhase === "inTrip" && t.dropoff) {
      L.marker(t.dropoff, { icon: tripPin("c-flag-pin", "🏁") }).addTo(tripLayer).bindTooltip("نقطة الوصول", tip);
    }
  }

  function placeGpsBtn() {
    const g = $("cGpsBtn"), sh = $("cReqSheet");
    g.style.bottom = (activeTrip && sh.classList.contains("open")) ? (sh.offsetHeight + 90) + "px" : "";
  }

  function fitTripView(pts) {
    if (!capMap || !activeTrip) return;
    const sh = $("cReqSheet");
    const bottom = (sh.classList.contains("open") ? sh.offsetHeight : 0) + 100;
    const b = L.latLngBounds(pts);
    b.extend(capPos);
    const t = tripTargets(activeTrip);
    if (t.pickup) b.extend(t.pickup);
    if (tripPhase === "inTrip" && t.dropoff) b.extend(t.dropoff);
    setFollow(false);
    capMap.fitBounds(b, { paddingTopLeft: [40, 100], paddingBottomRight: [40, bottom], maxZoom: 17 });
  }

  function updateTripRoute(force) {
    if (!activeTrip || !capMap || !tripPhase) return;
    const t = tripTargets(activeTrip);
    const target = tripPhase === "toPickup" ? t.pickup : t.dropoff;
    if (!target) return;
    const moved = !tripRoutePos || distKm(tripRoutePos, capPos) > 0.05;
    if (!force && (!moved || Date.now() - tripRouteAt < 10000)) return;
    tripRouteAt = Date.now();
    tripRoutePos = capPos.slice();
    const my = ++tripRouteSeq, phase = tripPhase;
    osrmRoute(capPos, target).then(function (r) {
      if (my !== tripRouteSeq || !activeTrip || phase !== tripPhase || !capMap) return;
      if (tripRouteLine) capMap.removeLayer(tripRouteLine);
      const opts = phase === "inTrip"
        ? { color: "#FF6B00", weight: 6, opacity: 0.95 }   // المسار البرتقالي للرحلة
        : { color: "#0D25E8", weight: 5, opacity: 0.9 };   // مسار الوصول للزبون
      opts.lineCap = "round"; opts.lineJoin = "round";
      if (r.approx) opts.dashArray = "8 10";
      tripRouteLine = L.polyline(r.pts, opts).addTo(capMap);
      const d = $("cTripDist"), e = $("cTripEta");
      if (d) d.textContent = "📍 " + (phase === "inTrip" ? "المتبقي " : "يبعد ") + fmtDist(r.km);
      if (e) e.textContent = "⏱ " + (r.approx ? "≈" : "") + Math.max(1, Math.round(r.min)) + " د";
      if (!tripFitted) { tripFitted = true; fitTripView(r.pts); }
    });
  }

  // يُستدعى مع كل قراءة GPS
  function tripTick() {
    if (!activeTrip || !tripPhase) return;
    updateTripRoute(false);
    const t = tripTargets(activeTrip);
    if (tripArrivedToast) return;
    if (tripPhase === "toPickup" && t.pickup && distKm(capPos, t.pickup) < 0.08) {
      tripArrivedToast = true;
      App.toast("وصلت إلى موقع الزبون 📍 اضغط «بدأت الرحلة» عند ركوبه");
    } else if (tripPhase === "inTrip" && t.dropoff && distKm(capPos, t.dropoff) < 0.1) {
      tripArrivedToast = true;
      App.toast("وصلت إلى نقطة الوصول 🏁 يمكنك إنهاء الرحلة");
    }
  }
    function renderTripSheet() {
    const o = activeTrip, inTrip = tripPhase === "inTrip";
    if (!o) return;
    const t = tripTargets(o);
    $("cReqSheet").classList.add("open");
    $("cReqTitle").textContent = inTrip ? "🟠 الرحلة جارية — توجه إلى الوجهة" : "🚖 في الطريق إلى الزبون";
    $("cReqFare").textContent = App.fmtDinar(o["رقم الأجرة"]);
    $("cReqMeta").innerHTML = '<span class="c-chip" id="cTripDist">📍 جاري الحساب...</span><span class="c-chip warn" id="cTripEta">⏱ --</span>' +
      '<span class="c-chip">' + esc(o["طريقة الدفع"] || "نقداً") + '</span>';
    $("cReqFrom").textContent = "🟠 من: " + (o["من"] || "");
    $("cReqTo").textContent = "🔵 إلى: " + (o["إلى"] || "");
    $("cTripChatBox").style.display = "none";
    $("cReqActions").innerHTML =
      '<button type="button" id="cChatToggle" style="flex:none;width:46px;background:#EEF2FF;color:#0D25E8;border:none;border-radius:12px;font-size:18px;cursor:pointer">💬</button>' +
      '<button type="button" id="cNavMapBtn" style="flex:none;width:46px;background:#EFF6FF;color:#1D4ED8;border:none;border-radius:12px;font-size:18px;cursor:pointer" title="توجيه">🧭</button>' +
      (inTrip
        ? '<button type="button" id="cDoneTrip" style="flex:1;background:#059669;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">إنهاء الرحلة واستلام ' + App.fmtDinar(o["رقم الأجرة"]) + ' ✅</button>'
        : '<button type="button" id="cStartTrip" style="flex:1;background:#0D25E8;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">▶️ بدأت الرحلة</button>');

    $("cChatToggle").onclick = function () {
      const b = $("cTripChatBox");
      b.style.display = b.style.display === "none" ? "block" : "none";
      placeGpsBtn();
    };
    $("cNavMapBtn").onclick = function () {
      const tg = inTrip ? t.dropoff : t.pickup;
      if (tg) window.open("https://www.google.com/maps/dir/?api=1&destination=" + tg[0] + "," + tg[1], "_blank");
      else App.toast("لا توجد إحداثيات للتوجيه");
    };
    if (inTrip) $("cDoneTrip").onclick = finishTrip; else $("cStartTrip").onclick = startTrip;
    setTimeout(placeGpsBtn, 0);
  }

  // دخول مرحلة جديدة (أو إعادة رسم الحالية)
  function enterPhase() {
    if (!activeTrip || !tripPhase) return;
    tripRouteSeq++; tripRoutePos = null; tripRouteAt = 0; tripFitted = false; tripArrivedToast = false;
    if (tripRouteLine && capMap) { capMap.removeLayer(tripRouteLine); tripRouteLine = null; }
    $("cBalExp").classList.remove("open");
    $("cNearSheet").classList.remove("open");
    $("cNearBtn").style.display = "none";
    document.querySelector(".c-float-pills").style.display = "none";
    drawTripMarkers();
    renderTripSheet();
    updateTripRoute(true);
  }

  function clearTripUI() {
    if (unsubTripDoc) { try { unsubTripDoc(); } catch (_) {} unsubTripDoc = null; }
    if (unsubTripChat) { try { unsubTripChat(); } catch (_) {} unsubTripChat = null; }
    activeTrip = null; tripPhase = null; tripRouteSeq++;
    if (tripRouteLine && capMap) capMap.removeLayer(tripRouteLine);
    tripRouteLine = null;
    if (tripLayer) tripLayer.clearLayers();
    try { localStorage.removeItem(TRIP_KEY); } catch (_) {}
    $("cReqSheet").classList.remove("open");
    resetReqActions();
    placeGpsBtn();
    $("cNearBtn").style.display = "flex";
    document.querySelector(".c-float-pills").style.display = "flex";
    setFollow(true);
    if (capMap) capMap.setView(capPos, 16);
    renderOrders();
  }

  // مراقبة الطلب: إذا ألغاه الزبون تُغلق الرحلة عند الكابتن
  function watchTripDoc(id) {
    if (unsubTripDoc) { try { unsubTripDoc(); } catch (_) {} unsubTripDoc = null; }
    const db = getDb();
    if (!db) return;
    unsubTripDoc = db.collection("طلبات_الركوب").doc(id).onSnapshot(function (doc) {
      if (!activeTrip || activeTrip.id !== id || !doc.exists) return;
      const d = doc.data() || {};
      if (d.status === "cancelled") {
        const why = d.cancelReason ? " — السبب: " + d.cancelReason : "";
        App.toast("ألغى الزبون الرحلة" + why);
        pushInbox("ألغى الزبون الرحلة" + why);
        clearTripUI();
      }
    }, function () {});
  }

  async function startTrip() {
    if (!activeTrip || tripPhase !== "toPickup") return;
    const t = tripTargets(activeTrip);
    if (t.pickup && distKm(capPos, t.pickup) > 0.35 && !confirm("أنت بعيد عن موقع الزبون. هل ركب الزبون فعلاً وتريد بدء الرحلة؟")) return;
    const db = getDb();
    if (!db) { App.toast("تعذر الاتصال بالخادم"); return; }
    const id = activeTrip.id;
    try {
      await db.collection("طلبات_الركوب").doc(id).update({ "الحالة": "بدأت", status: "started", "المرحلة": "started", startedAt: Date.now() });
      db.collection("rides").doc(id).set({ status: "started", updatedAt: Date.now() }, { merge: true }).catch(function () {});
    } catch (e) { App.toast("تعذر بدء الرحلة، حاول مجدداً"); return; }
    tripPhase = "inTrip";
    App.toast("بدأت الرحلة ✓ المسار البرتقالي نحو الوجهة");
    pushInbox("بدأت الرحلة من " + (activeTrip["من"] || "") + " إلى " + (activeTrip["إلى"] || ""));
    enterPhase();
  }

  async function finishTrip() {
    if (!activeTrip || tripPhase !== "inTrip") return;
    const order = activeTrip, db = getDb();
    if (!db) { App.toast("تعذر الاتصال بالخادم"); return; }
    const capId = capIdOf(loadCaptainProfile());
    const fare = Number(order["رقم الأجرة"] || 0);
    try {
      await db.collection("طلبات_الركوب").doc(order.id).update({ "الحالة": "مكتمل", status: "completed", "المرحلة": "completed", completedAt: Date.now() });
      await db.collection("rides").doc(order.id).set({ status: "completed", updatedAt: Date.now() }, { merge: true }).catch(function () {});
      await db.collection("wallets").doc(capId).set({ balance: firebase.firestore.FieldValue.increment(fare) }, { merge: true });
      await db.collection("captain_transactions").add({
        capId: capId, type: "in", amount: fare, note: "للرحلة SRY-" + order.id.slice(0, 6).toUpperCase(),
        date: new Date().toLocaleString("ar-IQ"), ts: Date.now()
      });
    } catch (e) { App.toast("تعذر إنهاء الرحلة، حاول مجدداً"); return; }
    clearTripUI();
    App.toast("تم إتمام الرحلة وإضافة الأجرة لحسابك ✓");
    pushInbox("اكتملت الرحلة وأُضيف " + App.fmtDinar(fare) + " إلى رصيدك");
  }

  // استرجاع الرحلة الجارية بعد إعادة فتح التطبيق
  async function resumeTrip() {
    if (activeTrip) return;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(TRIP_KEY) || "null"); } catch (_) {}
    if (!saved || !saved.id) return;
    const db = getDb();
    if (!db) return;
    try {
      const snap = await db.collection("طلبات_الركوب").doc(saved.id).get();
      const d = snap.exists ? snap.data() : null;
      if (!d || d.captainId !== capIdOf(loadCaptainProfile()) || (d.status !== "accepted" && d.status !== "started")) {
        localStorage.removeItem(TRIP_KEY);
        return;
      }
      activeTrip = Object.assign({ id: saved.id }, d);
      tripPhase = d.status === "started" ? "inTrip" : "toPickup";
      if (ordersLayer) ordersLayer.clearLayers();
      attachCaptainTripChat(saved.id);
      watchTripDoc(saved.id);
      enterPhase();
      App.toast("تم استرجاع رحلتك الجارية");
    } catch (_) {}
  }
    /* ---------- قبول الرحلة ---------- */
  async function acceptOrder(order) {
    const db = getDb();
    if (!db) { App.toast("تعذر الاتصال بالخادم"); return; }
    const cap = loadCaptainProfile() || { name: "كابتن سريع", phone: "07700000000", car: "مركبة سريع", color: "غير محدد", plate: "غير محدد", avatarUrl: "" };
    const capId = capIdOf(cap);
    const carType = cap.car || cap.carType || "مركبة سريع";
    const carColor = cap.color || cap.carColor || "غير محدد";
    const plateNumber = cap.plate || cap.plateNumber || "غير محدد";
    const avatarUrl = cap.avatarUrl || cap.photoURL || cap.photo || cap.image || "";

    const ref = db.collection("طلبات_الركوب").doc(order.id);
    try {
      await db.runTransaction(async function (tx) {
        const snap = await tx.get(ref);
        if (!snap.exists || snap.data().status !== "pending") throw new Error("taken");
        tx.update(ref, {
          "الحالة": "مقبول", status: "accepted", "المرحلة": "accepted",
          captainId: capId,
          captainName: cap.name,
          captainPhone: cap.phone,
          captainCar: carType,
          carType: carType,
          carColor: carColor,
          plateNumber: plateNumber,
          avatarUrl: avatarUrl
        });
      });
      try {
        await db.collection("rides").doc(order.id).set({
          rideId: order.id,
          status: "accepted",
          captainAccepted: true,
          captainId: capId,
          captainName: cap.name,
          captainPhone: cap.phone,
          carType: carType,
          carColor: carColor,
          plateNumber: plateNumber,
          avatarUrl: avatarUrl,
          updatedAt: Date.now()
        }, { merge: true });
      } catch (_) {}
    } catch (e) {
      App.toast(e.message === "taken" ? "سبقك كابتن آخر لهذا الطلب" : "تعذر قبول الرحلة، حاول مجدداً");
      return;
    }
    activeTrip = order;
    tripPhase = "toPickup";
    selectedId = null;
    try { localStorage.setItem(TRIP_KEY, JSON.stringify({ id: order.id })); } catch (_) {}
    if (ordersLayer) ordersLayer.clearLayers();
    updateNearCount(0);
    App.toast("تم قبول الرحلة ✓ موقع الزبون ظاهر على الخريطة");
    pushInbox("تم قبول رحلة من " + (order["من"] || "") + " إلى " + (order["إلى"] || ""));
    attachCaptainTripChat(order.id);
    watchTripDoc(order.id);
    enterPhase();
  }

  $("cTripChatSend").onclick = async function () {
    const inp = $("cTripChatInp");
    const text = inp ? inp.value.trim() : "";
    if (!text || !activeTrip) return;
    inp.value = "";
    const db = getDb();
    if (!db) return;
    try {
      await db.collection("rides").doc(activeTrip.id).collection("messages").add({
        sender: "captain",
        text: text,
        createdAt: Date.now()
      });
    } catch (_) {}
  };

  /* ---------- المحفظة والسجل المالي ---------- */
  function syncCaptainWallet() {
    const db = getDb();
    if (!db) return;
    const capId = capIdOf(loadCaptainProfile());
    if (unsubWallet) unsubWallet();
    unsubWallet = db.collection("wallets").doc(capId).onSnapshot(function (doc) {
      capBalance = doc.exists ? Number(doc.data().balance || 0) : 0;
      const isNeg = capBalance < 0;
      const topEl = $("cTopBalVal");
      topEl.textContent = App.fmtDinar(capBalance);
      topEl.style.color = isNeg ? "#DC2626" : "#059669";
      $("cBalBubble").textContent = capBalance.toLocaleString("en-US");
      $("cBalBubble").classList.toggle("neg", isNeg);
      $("cBalFill").classList.toggle("neg", isNeg);
      $("cFinMainBal").textContent = App.fmtDinar(capBalance);
      $("cFinWithdrawable").textContent = App.fmtDinar(Math.max(0, capBalance));
    });
  }

  async function openFinHistory() {
    $("cDrawerBg").classList.remove("open");
    $("cFinModal").classList.add("open");
    const listEl = $("cTxList");
    listEl.innerHTML = '<p style="padding:16px;color:#9CA3AF;font-size:13px;text-align:center">جاري تحميل العمليات المالية...</p>';
    const db = getDb();
    if (!db) return;
    const capId = capIdOf(loadCaptainProfile());
    try {
      const snap = await db.collection("captain_transactions").where("capId", "==", capId).get();
      const rows = [];
      snap.forEach(function (d) { rows.push(d.data()); });
      rows.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      listEl.innerHTML = rows.length ? rows.map(function (r) {
        return '<div class="c-tx-row"><span style="font-size:12px;color:#9CA3AF">' + esc(r.date || "") + '</span><div style="text-align:right"><div><strong style="font-size:14px">' + App.fmtDinar(r.amount) + '</strong> <span class="' + (r.type === "in" ? "c-badge-in" : "c-badge-out") + '">' + (r.type === "in" ? "تزويد" : "سحب") + '</span></div><div style="font-size:11px;color:#9CA3AF;margin-top:3px">' + esc(r.note || "") + '</div></div></div>';
      }).join("") : '<p style="padding:24px;text-align:center;color:#9CA3AF;font-size:13px">لا توجد عمليات مالية مسجلة حتى الآن</p>';
    } catch (e) {
      listEl.innerHTML = '<p style="padding:24px;text-align:center;color:#F87171;font-size:13px">تعذر تحميل العمليات</p>';
    }
  }

  /* ---------- الرسائل (صندوق وارد محلي) ---------- */
  function getInbox() {
    try { return JSON.parse(localStorage.getItem("saree_cap_inbox") || "[]"); } catch (e) { return []; }
  }
  function pushInbox(text) {
    const arr = getInbox();
    arr.unshift({ text: text, time: new Date().toLocaleString("ar-IQ"), read: capView.classList.contains("active") && $("cMsgPanel").classList.contains("open") });
    localStorage.setItem("saree_cap_inbox", JSON.stringify(arr.slice(0, 50)));
    refreshMsgDot();
  }
  function refreshMsgDot() {
    const n = getInbox().filter(function (m) { return !m.read; }).length;
    const dot = $("cMsgDot");
    dot.textContent = n;
    dot.classList.toggle("show", n > 0);
  }
  function renderMessages() {
    let arr = getInbox();
    if (!arr.length) {
      arr = [{ text: "مرحباً بك في سريع كابتن 👋 فعّل الزر الأزرق لبدء استقبال الطلبات القريبة منك.", time: "رسالة ترحيبية", read: true }];
    }
    $("cMsgList").innerHTML = arr.map(function (m) {
      return '<div class="c-card c-msg"><div style="font-size:13px;font-weight:700;line-height:1.7">' + esc(m.text) + '</div><small>' + esc(m.time) + '</small></div>';
    }).join("");
    const all = getInbox().map(function (m) { m.read = true; return m; });
    localStorage.setItem("saree_cap_inbox", JSON.stringify(all));
    refreshMsgDot();
  }

  /* ---------- التنقل السفلي (الدعم / الرسائل / المنزل) ---------- */
  function setActiveNav(id) {
    ["cNavSupport", "cNavBonus", "cNavMsgs", "cNavHome"].forEach(function (k) {
      $(k).classList.toggle("active", k === id);
    });
  }
  function showPanel(which) {
    $("cMsgPanel").classList.toggle("open", which === "msgs");
    $("cSupportPanel").classList.toggle("open", which === "support");
    setActiveNav(which === "msgs" ? "cNavMsgs" : which === "support" ? "cNavSupport" : "cNavHome");
    if (which === "msgs") renderMessages();
    const hide = which !== null;
    ["cGpsBtn", "cNearBtn"].forEach(function (k) { $(k).style.display = hide ? "none" : "flex"; });
    document.querySelector(".c-float-pills").style.display = hide ? "none" : "flex";
    if (hide) { $("cReqSheet").classList.remove("open"); $("cNearSheet").classList.remove("open"); }
  }

  $("cNavSupport").onclick = function () { showPanel("support"); };
  $("cNavMsgs").onclick = function () { showPanel("msgs"); };
  $("cNavHome").onclick = function () {
    showPanel(null);
    setFollow(true);
    if (capMap) { capMap.invalidateSize(); capMap.setView(capPos, 16); }
    if (isOnline && !activeTrip) renderOrders();
    if (activeTrip) {
      $("cNearBtn").style.display = "none";
      document.querySelector(".c-float-pills").style.display = "none";
      renderTripSheet(); updateTripRoute(true);
    }
  };
  $("cSupCall").onclick = function () { window.location.href = "tel:" + SUPPORT_PHONE; };
  $("cSupWa").onclick = function () { window.open("https://wa.me/" + SUPPORT_WHATSAPP, "_blank"); };

  /* ---------- أزرار الخريطة ---------- */
  $("cGpsBtn").onclick = function () {
    setFollow(true);
    if (watchId === null) startTracking();
    if (capMap) capMap.setView(capPos, 16);
    App.toast(gotFirstFix ? "تم تحديد موقعك الحالي ✓" : "جاري تحديد موقعك...");
  };
  $("cGpsRetry").onclick = function () { stopTracking(); startTracking(); App.toast("جاري إعادة تحديد الموقع..."); };

  $("cNearBtn").onclick = function () {
    const sheet = $("cNearSheet");
    sheet.classList.toggle("open");
    if (sheet.classList.contains("open")) { $("cReqSheet").classList.remove("open"); renderNearList(); }
    else if (selectedId) { const n = computeNearby().find(function (x) { return x.o.id === selectedId; }); if (n) showOrder(n.o, n.km); }
  };
  $("cNearClose").onclick = function () { $("cNearSheet").classList.remove("open"); };

  $("cToggleBal").onclick = function () { $("cBalExp").classList.toggle("open"); };

  /* ---------- إعدادات الرحلة ---------- */
  function renderSettings() {
    $("cRadiusSeg").innerHTML = [2, 5, 10, 20].map(function (r) {
      return '<button type="button" data-r="' + r + '" class="' + (prefs.radius === r ? "on" : "") + '">' + r + ' كم</button>';
    }).join("");
    $("cCatSeg").innerHTML = ["توفير", "سوبر", "بلس"].map(function (c) {
      return '<button type="button" data-c="' + c + '" class="' + (prefs.cats[c] !== false ? "on" : "") + '">' + c + '</button>';
    }).join("");
    $("cDestSel").innerHTML = DEST_PRESETS.map(function (d, i) {
      return '<option value="' + i + '"' + (prefs.destIdx === i ? " selected" : "") + '>' + d.name + '</option>';
    }).join("");
  }
  function refreshPillStates() {
    $("cIntercityBtn").classList.toggle("on", !!prefs.intercity);
    $("cDestFilterBtn").classList.toggle("on", prefs.destIdx > 0);
    $("cDestFilterBtn").textContent = prefs.destIdx > 0 ? "⭐ نحو: " + DEST_PRESETS[prefs.destIdx].name : "⭐ اختيار نقطة الوصول";
  }
  $("cRadiusSeg").addEventListener("click", function (e) {
    const b = e.target.closest("button[data-r]"); if (!b) return;
    prefs.radius = Number(b.getAttribute("data-r")); renderSettings();
  });
  $("cCatSeg").addEventListener("click", function (e) {
    const b = e.target.closest("button[data-c]"); if (!b) return;
    const c = b.getAttribute("data-c");
    prefs.cats[c] = prefs.cats[c] === false;
    if (!Object.values(prefs.cats).some(Boolean)) prefs.cats[c] = true;
    renderSettings();
  });
  function openSettings() { renderSettings(); $("cSetModal").classList.add("open"); }
  $("cTripSettingsBtn").onclick = openSettings;
  $("cDestFilterBtn").onclick = openSettings;
  $("cSetSave").onclick = function () {
    prefs.destIdx = Number($("cDestSel").value) || 0;
    savePrefs(); refreshPillStates();
    $("cSetModal").classList.remove("open");
    App.toast("تم حفظ الإعدادات ✓");
    selectedId = null; if (!activeTrip) $("cReqSheet").classList.remove("open");
    renderOrders();
  };
  $("cSetModal").addEventListener("click", function (e) { if (e.target === $("cSetModal")) $("cSetModal").classList.remove("open"); });
  $("cIntercityBtn").onclick = function () {
    prefs.intercity = !prefs.intercity; savePrefs(); refreshPillStates();
    App.toast(prefs.intercity ? "تم تفعيل استقبال طلبات بين المحافظات ✓" : "تم إيقاف طلبات بين المحافظات");
  };
  refreshPillStates();

  /* ---------- القائمة الجانبية والمالية ---------- */
  $("cOpenMenuBtn").onclick = function () { $("cDrawerBg").classList.add("open"); };
  $("cCloseDrawer").onclick = function () { $("cDrawerBg").classList.remove("open"); };
  $("cDrawerBg").addEventListener("click", function (e) { if (e.target === $("cDrawerBg")) $("cDrawerBg").classList.remove("open"); });
  $("cMenuEarnings").onclick = openFinHistory;
  $("cMenuHistory").onclick = openFinHistory;
  $("cStatBtn").onclick = openFinHistory;
  $("cNavBonus").onclick = openFinHistory;
  $("cMenuSettings").onclick = function () {
    $("cDrawerBg").classList.remove("open");
    if (typeof App.openAccountScreen === "function") App.openAccountScreen("main", "captain");
    else openSettings();
  };
  $("cCloseFin").onclick = function () { $("cFinModal").classList.remove("open"); };

  $("cTopUpBtn").onclick = function () {
    if (typeof App.openAccountScreen === "function") App.openAccountScreen("cards"); else App.closeAllOverlays();
  };
  $("cFinRechargeBtn").onclick = function () {
    $("cFinModal").classList.remove("open");
    if (typeof App.openAccountScreen === "function") App.openAccountScreen("cards"); else App.closeAllOverlays();
  };
  $("cMenuCustomer").onclick = function () {
    $("cDrawerBg").classList.remove("open");
    App.closeAllOverlays();
    var homeBtn = document.getElementById("pNavHome");
    if (homeBtn) homeBtn.click();
    else if (typeof goHomeView === "function") goHomeView();
  };
  /* =====================================================================
     إضافات: (1) حذف تسجيل الكابتن القديم من واجهة الكابتن
             (2) طلب كرت رصيد رحلات ← الأدمن يؤكد الدفع ويشحن يدوياً
     Firestore: topup_requests  (الأدمن يعالجها عبر saree-admin.js)
     ===================================================================== */
  (function srTopupAndRegistration() {
    const REQ = {
      COL: "topup_requests",
      TIERS: [5000, 10000, 15000, 25000], // فئات كرت رصيد الرحلات (د.ع)
      MAX_PENDING: 3,                     // أقصى عدد طلبات معلّقة لكل كابتن
      PAY_INFO: ""                        // ← ضع حساب الإدارة، مثال: "زين كاش: 07XXXXXXXXX"
    };
    const readCap = () => { try { return JSON.parse(localStorage.getItem("saree_cap_data") || "null"); } catch (e) { return null; } };
    const hasCap = () => { const c = readCap(); return !!(c && c.phone); };
    const fmt = (n) => App.fmtDinar(n);
    const nowStr = () => new Date().toLocaleString("ar-IQ");

    /* ---------- (1) حذف شاشتي التسجيل القديمتين ---------- */
    const css = document.createElement("style");
    css.textContent = "#captainRegisterView,#sareeCaptainRegPatch{display:none!important}.sr-hide{display:none!important}";
    document.head.appendChild(css);

    function goHomeBehind() {
      const h = document.getElementById("pNavHome");
      if (h) h.click(); else if (typeof goHomeView === "function") goHomeView();
    }
    // نحذف الحقول والأزرار ونُبقي هيكلاً فارغاً حتى لا تنكسر دوال التنقل القديمة؛ أي محاولة لفتحه تُعاد إلى الحساب
    ["captainRegisterView", "sareeCaptainRegPatch"].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.replaceChildren();
      new MutationObserver(function () {
        if (el.classList.contains("active")) {
          el.classList.remove("active");
          goHomeBehind();
          openAccountCapReg();
        }
      }).observe(el, { attributes: true, attributeFilter: ["class"] });
    });
    // دالة index.html القديمة (زر الحساب القديم + زر الدور)
    window.openCaptainSection = function () {
      if (hasCap()) App.openCaptainScreen(); else openAccountCapReg();
    };

    // تلميح داخل نموذج تسجيل الكابتن في «الحساب»
    function decorateCapForm() {
      const sec = document.getElementById("aSectionCapReg");
      const btn = document.getElementById("aSaveCapBtn");
      if (!sec || !btn || sec.querySelector(".sr-cap-hint")) return;
      const hint = document.createElement("div");
      hint.className = "sr-cap-hint";
      hint.style.cssText = "font-size:12px;color:#6B7280;line-height:1.7;margin:2px 0 10px;";
      hint.textContent = "رقم هاتفك هو معرّف محفظتك لدى الإدارة، وبه يتم شحن رصيد رحلاتك.";
      btn.parentNode.insertBefore(hint, btn);
    }

    /* ---------- (2) طلب كرت رصيد الرحلات ---------- */
    const FIELD = "width:100%;box-sizing:border-box;border:1.5px solid #E5E7EB;border-radius:14px;padding:14px;font:inherit;font-size:14px;background:#fff;margin-bottom:10px;direction:rtl;";
    const STATUS = {
      pending: ["بانتظار الدفع والتأكيد", "#FFF4EC", "#C2570C"],
      approved: ["تم شحن الرصيد ✓", "#ECFDF5", "#16A34A"],
      rejected: ["مرفوض", "#FEF2F2", "#DC2626"]
    };

    function buildRequestCard() {
      const card = document.createElement("div");
      card.className = "sr-req-card";
      card.style.cssText = "background:#fff;border-radius:20px;padding:18px;margin-top:14px;border:1px solid #E5E7EB;direction:rtl;text-align:right;";
      const steps =
        "١) اختر الفئة وأرسل الطلب للإدارة.<br>" +
        "٢) حوّل المبلغ إلى حساب الإدارة" + (REQ.PAY_INFO ? " (<b>" + esc(REQ.PAY_INFO) + "</b>)" : "") + " واذكر رقم طلبك.<br>" +
        "٣) بعد تأكيد الإدارة للدفع يُضاف المبلغ إلى رصيد رحلاتك.";
      card.innerHTML =
        '<strong style="font-size:15px;display:block;margin-bottom:10px">🎫 طلب كرت رصيد رحلات</strong>' +
        '<select class="sr-tier" style="' + FIELD + '">' +
        REQ.TIERS.map(function (v) { return '<option value="' + v + '">كرت ' + v.toLocaleString("en-US") + " دينار</option>"; }).join("") +
        "</select>" +
        '<input class="sr-ref" type="text" placeholder="رقم عملية التحويل (اختياري)" style="' + FIELD + 'text-align:center;">' +
        '<button type="button" class="sr-send" style="width:100%;border:1.5px solid #0D25E8;background:#fff;color:#0D25E8;border-radius:16px;padding:15px;font:inherit;font-size:15px;font-weight:900;cursor:pointer;">إرسال الطلب للإدارة</button>' +
        '<div style="font-size:12px;color:#6B7280;line-height:1.9;margin-top:12px;background:#F9FAFB;border-radius:12px;padding:10px 12px;">' + steps + "</div>" +
        '<div class="sr-list" style="margin-top:12px"></div>';
      card.querySelector(".sr-send").onclick = function () { submitRequest(card); };
      return card;
    }

    async function submitRequest(card) {
      const cap = readCap();
      if (!cap) { App.toast("سجّل حساب الكابتن أولاً"); openAccountCapReg(); return; }
      const phone = normPhoneIQ(cap.phone);
      if (!phone) { App.toast("رقم هاتفك غير صالح، عدّله من «الحساب»"); return; }
      const db = getDb();
      if (!db) { App.toast("تعذر الاتصال بالسحابة، حاول لاحقاً"); return; }

      const btn = card.querySelector(".sr-send");
      const amount = Number(card.querySelector(".sr-tier").value);
      const payRef = card.querySelector(".sr-ref").value.trim();
      const capId = capIdOf({ phone: phone });
      btn.disabled = true; btn.textContent = "جاري الإرسال...";
      try {
        const old = await db.collection(REQ.COL).where("capId", "==", capId).get();
        let pending = 0;
        old.forEach(function (x) { if ((x.data() || {}).status === "pending") pending++; });
        if (pending >= REQ.MAX_PENDING) { App.toast("لديك " + pending + " طلبات قيد المعالجة، انتظر تأكيد الإدارة"); return; }

        const ref = db.collection(REQ.COL).doc();
        const code = "RQ-" + ref.id.slice(0, 6).toUpperCase();
        await ref.set({
          code: code, capId: capId, capName: cap.name || "", capPhone: phone,
          amount: amount, payRef: payRef, status: "pending",
          createdAt: Date.now(), createdAtStr: nowStr()
        });
        card.querySelector(".sr-ref").value = "";
        App.toast("تم إرسال طلبك " + code + " — حوّل المبلغ للإدارة ثم انتظر التأكيد ✓");
      } catch (err) {
        App.toast("تعذر إرسال الطلب: " + ((err && err.message) || ""));
      } finally {
        btn.disabled = false; btn.textContent = "إرسال الطلب للإدارة";
      }
    }

    // قائمة طلباتي + إشعار عند الشحن
    let listenCapId = null, unsubReq = null, firstSnap = true;
    function renderMyRequests(rows) {
      const html = rows.slice(0, 5).map(function (r) {
        const s = STATUS[r.status] || STATUS.pending;
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-top:1px solid #F3F4F6;">' +
          '<span style="font-size:11px;font-weight:800;padding:4px 9px;border-radius:999px;background:' + s[1] + ";color:" + s[2] + '">' + s[0] + "</span>" +
          '<div style="text-align:right"><div style="font-weight:900;font-size:14px">' + fmt(r.amount) + "</div>" +
          '<div style="font-size:11px;color:#9CA3AF">' + esc(r.code || "") + " • " + esc(r.createdAtStr || "") + "</div>" +
          (r.status === "rejected" && r.rejectReason ? '<div style="font-size:11px;color:#DC2626">' + esc(r.rejectReason) + "</div>" : "") +
          "</div></div>";
      }).join("");
      document.querySelectorAll(".sr-req-card .sr-list").forEach(function (el) {
        el.innerHTML = rows.length ? '<div style="font-size:13px;font-weight:900;margin-bottom:2px">طلباتي</div>' + html : "";
      });
    }
    function ensureListener() {
      const cap = readCap();
      const phone = cap && normPhoneIQ(cap.phone);
      const id = phone ? capIdOf({ phone: phone }) : null;
      if (id === listenCapId) return;
      if (unsubReq) { unsubReq(); unsubReq = null; }
      listenCapId = id; firstSnap = true;
      renderMyRequests([]);
      const db = getDb();
      if (!id || !db) { listenCapId = null; return; }
      unsubReq = db.collection(REQ.COL).where("capId", "==", id).onSnapshot(function (snap) {
        const rows = [];
        snap.forEach(function (x) { rows.push(Object.assign({ id: x.id }, x.data())); });
        rows.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
        renderMyRequests(rows);
        if (!firstSnap) {
          snap.docChanges().forEach(function (c) {
            const r = c.doc.data() || {};
            if (c.type === "modified" && r.status === "approved") App.toast("تم شحن " + fmt(r.amount) + " في رصيد رحلاتك ✓");
            if (c.type === "modified" && r.status === "rejected") App.toast("تم رفض طلب الكرت " + (r.code || ""));
          });
        }
        firstSnap = false;
      }, function () {});
    }

    // نضيف بجانب بطاقة «شراء وإصدار الكرت» بطاقة الطلب، ونبدّل بينهما حسب وضع الحساب (كابتن/زبون)
    function isRendered(el) { return !!(el && el.getClientRects().length); }
    const tracked = new Set();
    function scanWallet() {
      decorateCapForm();
      const btns = new Set(document.querySelectorAll("#aBuyCardBtn, #buyCaptainVoucherBtn"));
      document.querySelectorAll(".saree-overlay-screen button, #sareeCardsPatch button").forEach(function (b) {
        if (/شراء وإصدار الكرت/.test(b.textContent || "")) btns.add(b);
      });
      btns.forEach(function (btn) {
        const orig = btn.closest(".a-card, .saree-panel, .content-card") || btn.parentElement;
        if (!orig || tracked.has(orig) || !orig.parentNode) return;
        const next = orig.nextElementSibling;
        orig.__srCard = (next && next.classList.contains("sr-req-card")) ? next : buildRequestCard();
        if (orig.__srCard !== next) orig.parentNode.insertBefore(orig.__srCard, orig.nextSibling);
        orig.__srAlwaysCap = btn.id === "buyCaptainVoucherBtn";
        orig.__srCard.classList.add("sr-hide");
        tracked.add(orig);
      });
      // القرار فقط عندما تكون الشاشة نفسها ظاهرة (البطاقة الأصلية المخفية لا تُعتبر ظاهرة)
      tracked.forEach(function (orig) {
        if (!orig.isConnected) { tracked.delete(orig); return; }
        if (!isRendered(orig.parentElement)) return;
        const overlay = orig.closest(".saree-overlay-screen") || document.body;
        const isCaptainWallet = orig.__srAlwaysCap || /الكابتن/.test(overlay.innerText || "");
        const wantMine = isCaptainWallet && hasCap();
        orig.classList.toggle("sr-hide", wantMine);
        orig.__srCard.classList.toggle("sr-hide", !wantMine);
        if (wantMine) ensureListener();
      });
    }
    let scanTimer = null;
    new MutationObserver(function () { clearTimeout(scanTimer); scanTimer = setTimeout(scanWallet, 200); })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    scanWallet();
  })();
}); 
