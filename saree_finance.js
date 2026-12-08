/* =====================================================================
   تكسي سريع - النظام المالي الموحد (Firebase Firestore)
   ===================================================================== */
(function () {
  "use strict";

  const CFG = {
    COMMISSION_RATE: 0.15,     // نسبة عمولة الشركة (15%)
    ROUND_TO: 50,              // تقريب العمولة لأقرب 50 دينار
    MAX_NEGATIVE: 5000,        // أقصى رصيد سالب مسموح للكابتن
    MAX_BALANCE: 15000,        // سقف الشحن
    MIN_TOPUP: 1000,           // أقل مبلغ للشحن
    FUNCTIONS_BASE: "https://cloudfunctions.net"
  };

  const App = window.SareeApp || {};
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n || 0).toLocaleString("en-US") + " دينار";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
  const toast = (m) => (App.toast ? App.toast(m) : alert(m));

  let balance = null;
  let wasBlocked = false;
  let busy = false;
  let selectedAmount = 0;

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

  function roundTo(n, step) {
    return Math.round(n / step) * step;
  }

  function commissionOf(fare) {
    fare = Number(fare) || 0;
    return fare <= 0 ? 0 : Math.max(0, roundTo(fare * CFG.COMMISSION_RATE, CFG.ROUND_TO));
  }

  function isBlocked(b) {
    return b !== null && b < -CFG.MAX_NEGATIVE;
  }

  function maxTopup() {
    return Math.max(0, CFG.MAX_BALANCE - (balance === null ? 0 : balance));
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
    .fin-chip.ok { background:#D1FAE5; color:#065F46; }
    .fin-chip.warn { background:#FEF3C7; color:#92400E; }
    .fin-chip.stop { background:#FEE2E2; color:#991B1B; }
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
    .fin-row .amt { font-weight:900; font-size:14px; }
    .fin-row .amt.in { color:#059669; }
    .fin-row .amt.out { color:#DC2626; }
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
        <strong style="font-size:16px">محفظة الكابتن والسجل المالي</strong>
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
        • تُخصم عمولة الشركة (${Math.round(CFG.COMMISSION_RATE * 100)}%) تلقائياً بعد كل رحلة.<br>
        • الحد الأقصى للرصيد السالب هو <b>-${CFG.MAX_NEGATIVE.toLocaleString("en-US")}</b> دينار، وبعده يتوقف استقبال الطلبات.<br>
        • يمكنك شحن محفظتك عبر زين كاش أو كرتات الشحن في أي وقت.
      </div>
      <div class="fin-sub">شحن الرصيد عبر زين كاش</div>
      <div class="fin-chips" id="finChips"></div>
      <input class="fin-input" id="finAmount" type="number" inputmode="numeric" placeholder="أو اكتب المبلغ" min="0">
      <div class="fin-hint" id="finHint"></div>
      <button type="button" class="fin-pay" id="finPayBtn" disabled>ادفع عبر زين كاش</button>
      <div class="fin-sub">سجل العمليات المالية</div>
      <div id="finLedger"><p style="text-align:center;color:#9CA3AF;font-size:13px">جاري التحميل...</p></div>
    </div>`;
  document.body.appendChild(bg);

  const bar = document.createElement("div");
  bar.id = "finBlockedBar";
  bar.textContent = "⛔ استقبال الرحلات متوقف مؤقتاً — اضغط لتسديد المستحق";
  document.body.appendChild(bar);
  function renderChips() {
    const max = maxTopup();
    const list = [];
    if (balance !== null && balance < 0) {
      list.push({ v: Math.abs(balance), t: "سدّد المستحق " + Math.abs(balance).toLocaleString("en-US") });
    }
    [5000, 10000, 15000].forEach((v) => list.push({ v, t: v.toLocaleString("en-US") }));
    list.push({ v: max, t: "الحد الأقصى " + max.toLocaleString("en-US") });

    const seen = new Set();
    $("finChips").innerHTML = list
      .filter((x) => x.v >= CFG.MIN_TOPUP && x.v <= max && !seen.has(x.v) && seen.add(x.v))
      .map((x) => `<button type="button" class="fin-amt${x.v === selectedAmount ? " sel" : ""}" data-v="${x.v}">${esc(x.t)}</button>`)
      .join("");

    $("finChips").querySelectorAll(".fin-amt").forEach((b) => {
      b.onclick = () => {
        selectedAmount = Number(b.dataset.v);
        $("finAmount").value = selectedAmount;
        validateAmount();
        renderChips();
      };
    });
  }

  function validateAmount() {
    const v = Math.floor(Number($("finAmount").value) || 0);
    selectedAmount = v;
    const max = maxTopup();
    const hint = $("finHint");
    const btn = $("finPayBtn");
    hint.classList.remove("err");
    let ok = false;

    if (max < CFG.MIN_TOPUP) {
      hint.textContent = `رصيدك وصل للحد الأقصى (${CFG.MAX_BALANCE.toLocaleString("en-US")})`;
    } else if (!v) {
      hint.textContent = `يمكنك شحن من ${CFG.MIN_TOPUP.toLocaleString("en-US")} حتى ${max.toLocaleString("en-US")} دينار`;
    } else if (v < CFG.MIN_TOPUP) {
      hint.textContent = `أقل مبلغ للشحن ${CFG.MIN_TOPUP.toLocaleString("en-US")} دينار`;
      hint.classList.add("err");
    } else if (v > max) {
      hint.textContent = `أقصى مبلغ للشحن الآن ${max.toLocaleString("en-US")} دينار`;
      hint.classList.add("err");
    } else {
      hint.textContent = "رصيدك بعد الشحن: " + fmt((balance || 0) + v);
      ok = true;
    }
    btn.disabled = !ok || busy;
  }

  $("finAmount").addEventListener("input", () => {
    validateAmount();
    renderChips();
  });

  function onBalance(b) {
    if (b !== null && b !== undefined) balance = Number(b) || 0;
    if (balance === null) return;

    const span = CFG.MAX_NEGATIVE + CFG.MAX_BALANCE;
    const pct = Math.max(0, Math.min(100, ((balance + CFG.MAX_NEGATIVE) / span) * 100));
    $("finMark").style.left = pct + "%";
    $("finBal").textContent = fmt(balance);
    $("finBal").style.color = balance < 0 ? "#DC2626" : "#059669";

    const f = $("cBalFill");
    if (f) {
      f.style.width = Math.max(4, Math.min(100, pct)) + "%";
      f.classList.toggle("neg", balance < 0);
    }

    const blocked = isBlocked(balance);
    const stEl = $("finStatus");
    if (blocked) {
      stEl.textContent = "الحساب متوقف مؤقتاً";
      stEl.className = "fin-chip stop";
    } else if (balance < -CFG.MAX_NEGATIVE * 0.7) {
      stEl.textContent = "اقتربت من حد الرصيد السالب";
      stEl.className = "fin-chip warn";
    } else {
      stEl.textContent = "الحساب فعّال";
      stEl.className = "fin-chip ok";
    }

    const al = $("finAlert");
    if (blocked) {
      al.innerHTML = `تجاوز رصيدك السالب ${CFG.MAX_NEGATIVE.toLocaleString("en-US")} دينار.<br>سدّد ${fmt(Math.abs(balance))} للعودة للعمل.`;
      al.classList.add("show");
    } else {
      al.classList.remove("show");
    }

    const capScreen = document.getElementById("sareeCaptainScreen");
    bar.classList.toggle("show", blocked && capScreen && capScreen.classList.contains("active"));

    if (blocked && !wasBlocked) {
      if (App.stopCaptainSearch) App.stopCaptainSearch();
      toast("تجاوز رصيدك السالب الحد المسموح — تم إيقاف استقبال الرحلات");
    }
    if (!blocked && wasBlocked) {
      toast("تم تفعيل حسابك من جديد ✓");
    }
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
    if (!d) {
      el.innerHTML = '<p style="text-align:center;color:#9CA3AF;font-size:13px">تعذر الاتصال بالخادم</p>';
      return;
    }
    try {
      const snap = await d.collection("captain_transactions").where("capId", "==", capId()).get();
      const rows = [];
      snap.forEach((x) => rows.push(x.data()));
      rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const shown = rows.slice(0, limit || 30);

      el.innerHTML = shown.length ? shown.map((r) => {
        const k = KIND[r.kind] || { t: r.type === "in" ? "تزويد" : "سحب", c: r.type === "in" ? "in" : "out" };
        const sign = k.c === "in" ? "+" : "-";
        return `<div class="fin-row"><div class="amt ${k.c}">${sign}${Number(r.amount || 0).toLocaleString("en-US")}</div>` +
          `<div style="text-align:right"><div style="font-weight:800;font-size:13px">${esc(k.t)}</div><small>` +
          `${esc(r.note || "")} • ${esc(r.date || "")}</small></div></div>`;
      }).join("") : '<p style="text-align:center;color:#9CA3AF;font-size:13px">لا توجد عمليات مسجلة بعد</p>';
    } catch (e) {
      el.innerHTML = '<p style="text-align:center;color:#DC2626;font-size:13px">تعذر تحميل العمليات</p>';
    }
  }

  async function completeTrip(order, cid) {
    const d = db();
    if (!d) throw new Error("no-db");

    const fare = Number(order["رقم الأجرة"] || 0);
    const comm = commissionOf(fare);
    const isWallet = order["طريقة الدفع"] === "المحفظة";
    const netDelta = isWallet ? (fare - comm) : -comm;
    const activeCapId = cid || capId();

    await d.collection("طلبات_الركوب").doc(order.id).update({
      "الحالة": "مكتمل",
      status: "completed",
      "المرحلة": "completed",
      completedAt: Date.now(),
      commission: comm,
      captainNet: netDelta,
      financeApplied: true
    });

    await d.collection("rides").doc(order.id).set({
      status: "completed",
      updatedAt: Date.now()
    }, { merge: true }).catch(() => {});

    await d.collection("wallets").doc(activeCapId).set({
      balance: firebase.firestore.FieldValue.increment(netDelta)
    }, { merge: true });

    await d.collection("captain_transactions").add({
      capId: activeCapId,
      kind: isWallet ? "trip_wallet" : "commission",
      type: netDelta >= 0 ? "in" : "out",
      amount: Math.abs(netDelta),
      note: `رحلة SRY-${order.id.slice(0, 6).toUpperCase()} (${isWallet ? "محفظة" : "نقدي"})`,
      date: new Date().toLocaleString("ar-IQ"),
      ts: Date.now()
    });

    const message = isWallet
      ? `تم إتمام الرحلة ✓ أُضيف ${fmt(netDelta)} لمحفظتك بعد خصم عمولة ${fmt(comm)}`
      : `تم إتمام الرحلة ✓ حصّلت ${fmt(fare)} نقداً وخُصمت عمولة ${fmt(comm)} من محفظتك`;

    return { commission: comm, netDelta, message };
  }

  async function startZainCash() {
    if (busy) return;
    const amount = Math.floor(Number($("finAmount").value) || 0);
    if (amount < CFG.MIN_TOPUP || amount > maxTopup()) return validateAmount();

    const p = profile();
    if (!p) return toast("سجّل بيانات الكابتن أولاً");

    busy = true;
    $("finPayBtn").disabled = true;
    $("finPayBtn").textContent = "جاري تحويلك إلى زين كاش...";

    try {
      const res = await fetch(CFG.FUNCTIONS_BASE + "/createZainCashTopup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          capId: capId(),
          phone: p.phone,
          amount,
          returnUrl: location.origin + location.pathname
        })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.redirectUrl) throw new Error(j.error || "init-failed");
      location.href = j.redirectUrl;
    } catch (e) {
      busy = false;
      $("finPayBtn").textContent = "ادفع عبر زين كاش";
      toast("تعذر بدء الدفع عبر زين كاش، حاول لاحقاً");
      validateAmount();
    }
  }

  $("finPayBtn").onclick = startZainCash;

  function openTopup() {
    selectedAmount = 0;
    $("finAmount").value = "";
    bg.classList.add("open");
    onBalance(balance);
    renderLedger();
  }

  function closeTopup() {
    bg.classList.remove("open");
  }

  $("finClose").onclick = closeTopup;
  bg.addEventListener("click", (e) => { if (e.target === bg) closeTopup(); });
  bar.onclick = openTopup;

  window.SareeFinance = {
    config: CFG,
    onBalance,
    canWork: () => !isBlocked(balance),
    showBlocked: () => {
      toast(`تجاوز رصيدك السالب ${CFG.MAX_NEGATIVE.toLocaleString("en-US")} دينار — سدّد المستحق للعودة للعمل`);
      openTopup();
    },
    completeTrip,
    commissionOf,
    renderLedger,
    openTopup
  };
  App.finance = window.SareeFinance;

  window.addEventListener("load", loadRemoteSettings);
})();
