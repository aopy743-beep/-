/* =========================================================
   تكسي سريع - النظام المالي الكامل (Supabase + زين كاش + الكرتات)
========================================================= */
(function () {
  if (window.__SAREE_FINANCE_LOADED__) return;
  window.__SAREE_FINANCE_LOADED__ = true;

  const CFG = {
    COMMISSION_RATE: 0.15,
    ROUND_TO: 50,
    MAX_NEGATIVE: 5000,
    MAX_BALANCE: 15000,
    MIN_TOPUP: 1000,
    SUPABASE_URL: "https://supabase.co",
    SUPABASE_KEY: "sb_publishable_mN8oduZW8AQuJUWoxCXDxw_L-frhRE7"
  };

  let balance = 0;
  let busy = false;
  let mode = "topup";

  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Math.round(Number(n) || 0).toLocaleString("en-US") + " د.ع";
  const commissionOf = (fare) => Math.round(((Number(fare) || 0) * CFG.COMMISSION_RATE) / CFG.ROUND_TO) * CFG.ROUND_TO;
  const maxTopup = () => Math.max(0, CFG.MAX_BALANCE - balance);
  const isBlocked = () => balance <= -CFG.MAX_NEGATIVE;

  function walletId() {
    const p = (window.captainPhone || localStorage.getItem("saree_cap_phone") || "07700000000").replace(/\s+/g, "");
    return "cap_" + p;
  }

  function toast(msg) {
    if (typeof window.showToast === "function") return window.showToast(msg);
    let t = $("finToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "finToast";
      t.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:10px 18px;border-radius:12px;font-size:13px;z-index:99999;box-shadow:0 8px 24px rgba(0,0,0,.35);border:1px solid #334155;direction:rtl";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(t._tm);
    t._tm = setTimeout(() => { t.style.display = "none"; }, 3500);
  }
  function injectStyles() {
    if ($("finStyles")) return;
    const st = document.createElement("style");
    st.id = "finStyles";
    st.textContent = `
      #finBtn{position:fixed;top:64px;right:14px;z-index:9998;background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;border:1.5px solid #334155;border-radius:14px;padding:7px 12px;display:flex;align-items:center;gap:8px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer;font-family:inherit;direction:rtl}
      #finBtn .dot{width:8px;height:8px;border-radius:50%;background:#10b981}
      #finBtn.blocked .dot{background:#ef4444}
      #finBtn .lbl{font-size:10px;color:#94a3b8;display:block;line-height:1.1}
      #finBtn .val{font-size:13px;font-weight:800;color:#fff;direction:ltr;display:inline-block}
      #finBtn .val.neg{color:#f87171}
      #finModal{display:none;position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,.8);backdrop-filter:blur(4px);align-items:flex-end;justify-content:center;direction:rtl;font-family:inherit}
      #finModal.open{display:flex}
      #finSheet{background:#0f172a;color:#f1f5f9;width:100%;max-width:480px;max-height:92vh;border-radius:22px 22px 0 0;border-top:2px solid #f59e0b;display:flex;flex-direction:column;overflow:hidden}
      .fin-hdr{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #1e293b}
      .fin-hdr h3{margin:0;font-size:16px;font-weight:800;color:#fff}
      .fin-x{background:#1e293b;border:none;color:#cbd5e1;width:32px;height:32px;border-radius:10px;font-size:18px;cursor:pointer}
      .fin-body{padding:14px 18px 24px;overflow-y:auto}
      .fin-card{background:linear-gradient(135deg,#1e293b,#0f172a);border:1px solid #334155;border-radius:16px;padding:14px;margin-bottom:12px}
      .fin-bal{font-size:28px;font-weight:900;margin:4px 0;direction:ltr;display:inline-block}
      .fin-bal.pos{color:#34d399}.fin-bal.neg{color:#f87171}
      .fin-note{font-size:11px;color:#94a3b8;line-height:1.5}
      .fin-alert{background:rgba(239,68,68,.15);border:1px solid #ef4444;color:#fecaca;border-radius:12px;padding:10px 12px;font-size:12px;margin-bottom:12px;display:none}
      .fin-alert.show{display:block}
      .fin-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px}
      .fin-tab{background:#1e293b;border:1px solid #334155;color:#cbd5e1;border-radius:10px;padding:8px 4px;font-size:12px;font-weight:700;cursor:pointer}
      .fin-tab.active{background:#f59e0b;color:#0f172a;border-color:#f59e0b}
      .fin-inp{width:100%;box-sizing:border-box;background:#020617;border:1.5px solid #334155;color:#fff;border-radius:12px;padding:11px 12px;font-size:14px;margin-bottom:10px;outline:none}
      .fin-inp:focus{border-color:#f59e0b}
      .fin-chips{display:flex;gap:6px;margin-bottom:10px}
      .fin-chip{flex:1;background:#1e293b;border:1px solid #334155;color:#e2e8f0;border-radius:10px;padding:7px;font-size:12px;font-weight:700;cursor:pointer}
      .fin-act{width:100%;background:linear-gradient(135deg,#059669,#10b981);color:#fff;border:none;border-radius:12px;padding:12px;font-size:14px;font-weight:800;cursor:pointer}
      .fin-act:disabled{opacity:.45;cursor:not-allowed}
      .fin-issued{background:#020617;border:1px dashed #f59e0b;border-radius:12px;padding:10px;margin-top:10px;text-align:center;display:none}
      .fin-issued code{font-size:16px;font-weight:900;color:#fbbf24;letter-spacing:1px;display:block;margin:4px 0}
      .fin-sec{font-size:12px;font-weight:700;color:#cbd5e1;margin:14px 0 8px}
      .fin-row{display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid #1e293b;font-size:12px}
      .fin-row:last-child{border-bottom:none}
      .fin-row .in{color:#34d399;font-weight:800}.fin-row .out{color:#f87171;font-weight:800}
      .fin-row small{display:block;color:#64748b;font-size:10px;margin-top:2px}
    `;
    document.head.appendChild(st);
  }

  function buildUI() {
    if ($("finBtn")) return;
    injectStyles();

    const btn = document.createElement("button");
    btn.id = "finBtn";
    btn.type = "button";
    btn.innerHTML = `<span class="dot"></span><span><span class="lbl">محفظة الكابتن</span><span class="val" id="finTopVal">0 د.ع</span></span>`;
    btn.onclick = openModal;
    document.body.appendChild(btn);

    const m = document.createElement("div");
    m.id = "finModal";
    m.innerHTML = `
      <div id="finSheet">
        <div class="fin-hdr"><h3>النظام المالي والمحفظة</h3><button class="fin-x" id="finClose">&times;</button></div>
        <div class="fin-body">
          <div class="fin-alert" id="finBlockAlert">رصيدك وصل للحد الأدنى (-5,000 د.ع). يرجى شحن المحفظة لاستقبال الطلبات.</div>
          <div class="fin-card">
            <div class="fin-note">الرصيد المتاح</div>
            <div class="fin-bal pos" id="finBalVal">0 د.ع</div>
            <div class="fin-note">العمولة: <b>15%</b> (تُقرّب لأقرب 50) &bull; حد السالب: <b>-5,000 د.ع</b> &bull; السقف: <b>15,000 د.ع</b></div>
          </div>

          <div class="fin-tabs">
            <button type="button" class="fin-tab active" data-m="topup">زين كاش</button>
            <button type="button" class="fin-tab" data-m="redeem">تعبئة كرت</button>
            <button type="button" class="fin-tab" data-m="issue">إصدار كرت</button>
          </div>

          <div id="finPaneTopup">
            <div class="fin-chips">
              <button type="button" class="fin-chip" data-a="5000">5,000</button>
              <button type="button" class="fin-chip" data-a="10000">10,000</button>
              <button type="button" class="fin-chip" data-a="15000">15,000</button>
            </div>
            <input type="number" id="finAmount" class="fin-inp" placeholder="أدخل مبلغ الشحن (1,000 - 15,000)" />
            <div class="fin-note" id="finHint" style="margin-bottom:8px"></div>
            <button type="button" id="finPayBtn" class="fin-act">ادفع عبر زين كاش</button>
          </div>

          <div id="finPaneRedeem" style="display:none">
            <input type="text" id="finCardCode" class="fin-inp" placeholder="أدخل رمز الكرت (مثال: SR-XXXX-XXXX-XXXX)" style="text-transform:uppercase;direction:ltr" />
            <button type="button" id="finRedeemBtn" class="fin-act">تفعيل الكرت وإضافة الرصيد</button>
          </div>

          <div id="finPaneIssue" style="display:none">
            <div class="fin-chips">
              <button type="button" class="fin-chip fin-ic" data-a="5000">5,000</button>
              <button type="button" class="fin-chip fin-ic" data-a="10000">10,000</button>
              <button type="button" class="fin-chip fin-ic" data-a="15000">15,000</button>
            </div>
            <input type="number" id="finIssueAmt" class="fin-inp" placeholder="قيمة الكرت المراد إصداره من رصيدك" />
            <button type="button" id="finIssueBtn" class="fin-act">إصدار كرت شحن جديد</button>
            <div class="fin-issued" id="finIssuedBox">
              <div class="fin-note">تم إصدار الكرت بنجاح (انسخ الرمز):</div>
              <code id="finIssuedCode"></code>
            </div>
          </div>

          <div class="fin-sec">سجل الحركات المالية</div>
          <div id="finLedger"><div class="fin-note">جاري التحميل...</div></div>
        </div>
      </div>
    `;
    document.body.appendChild(m);

    $("finClose").onclick = closeModal;
    m.onclick = (e) => { if (e.target === m) closeModal(); };
    document.querySelectorAll(".fin-tab").forEach((t) => { t.onclick = () => switchMode(t.dataset.m); });
    document.querySelectorAll("#finPaneTopup .fin-chip").forEach((c) => { c.onclick = () => { $("finAmount").value = c.dataset.a; validateAmount(); }; });
    document.querySelectorAll(".fin-ic").forEach((c) => { c.onclick = () => { $("finIssueAmt").value = c.dataset.a; }; });
    $("finAmount").oninput = validateAmount;
    $("finPayBtn").onclick = startZainCash;
    $("finRedeemBtn").onclick = redeemCard;
    $("finIssueBtn").onclick = issueCard;
  }
  function switchMode(m) {
    mode = m;
    document.querySelectorAll(".fin-tab").forEach((t) => t.classList.toggle("active", t.dataset.m === m));
    $("finPaneTopup").style.display = m === "topup" ? "block" : "none";
    $("finPaneRedeem").style.display = m === "redeem" ? "block" : "none";
    $("finPaneIssue").style.display = m === "issue" ? "block" : "none";
  }

  function updateUI() {
    const blocked = isBlocked();
    if ($("finTopVal")) {
      $("finTopVal").textContent = fmt(balance);
      $("finTopVal").className = "val" + (balance < 0 ? " neg" : "");
    }
    if ($("finBtn")) $("finBtn").classList.toggle("blocked", blocked);
    if ($("finBalVal")) {
      $("finBalVal").textContent = fmt(balance);
      $("finBalVal").className = "fin-bal " + (balance < 0 ? "neg" : "pos");
    }
    if ($("finBlockAlert")) $("finBlockAlert").classList.toggle("show", blocked);

    window.captainBalance = balance;
    window.captainBlockedByBalance = blocked;
    validateAmount();
  }

  function validateAmount() {
    const amt = Math.floor(Number($("finAmount")?.value) || 0);
    const max = maxTopup();
    const ok = amt >= CFG.MIN_TOPUP && amt <= max && !busy;
    if ($("finPayBtn")) $("finPayBtn").disabled = !ok;
    if ($("finHint")) {
      $("finHint").textContent = max < CFG.MIN_TOPUP
        ? "رصيدك عند السقف الأعلى (15,000 د.ع)."
        : "الحد الأقصى للشحن حالياً: " + fmt(max);
    }
  }

  async function fetchSupabaseBalance() {
    try {
      const res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/wallets?user_id=eq.${encodeURIComponent(walletId())}&select=balance`, {
        headers: { "apikey": CFG.SUPABASE_KEY, "Authorization": `Bearer ${CFG.SUPABASE_KEY}` }
      });
      const rows = await res.json();
      balance = (Array.isArray(rows) && rows.length) ? Number(rows[0].balance) : 0;
    } catch (_) {}
    updateUI();
  }

  async function renderLedger() {
    const box = $("finLedger");
    if (!box) return;
    try {
      const res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/wallet_transactions?user_id=eq.${encodeURIComponent(walletId())}&order=created_at.desc&limit=20`, {
        headers: { "apikey": CFG.SUPABASE_KEY, "Authorization": `Bearer ${CFG.SUPABASE_KEY}` }
      });
      const rows = await res.json();
      if (!Array.isArray(rows) || !rows.length) {
        box.innerHTML = `<div class="fin-note">لا توجد حركات مالية مسجلة بعد.</div>`;
        return;
      }
      const labels = {
        TOPUP: "شحن زين كاش",
        RIDE_EARNING: "أرباح رحلة محفظة",
        RIDE_COMMISSION: "عمولة رحلة نقدية",
        ISSUE_CARD: "إصدار كرت شحن",
        CARD_TOPUP: "تعبئة كرت شحن"
      };
      box.innerHTML = rows.map((r) => {
        const amt = Number(r.amount) || 0;
        const isIn = amt >= 0;
        const dt = new Date(r.created_at).toLocaleString("ar-IQ");
        return `<div class="fin-row"><div><b>${labels[r.type] || r.type}</b>${r.reference_id ? " (" + r.reference_id + ")" : ""}<small>${dt}</small></div><div class="${isIn ? "in" : "out"}">${isIn ? "+" : ""}${fmt(amt)}</div></div>`;
      }).join("");
    } catch (_) {
      box.innerHTML = `<div class="fin-note">تعذر تحميل السجل.</div>`;
    }
  }
  async function startZainCash() {
    if (busy) return;
    const amount = Math.floor(Number($("finAmount").value) || 0);
    if (amount < CFG.MIN_TOPUP || amount > maxTopup()) return validateAmount();

    busy = true;
    $("finPayBtn").disabled = true;
    $("finPayBtn").textContent = "جاري الشحن عبر زين كاش...";
    try {
      const res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/rpc/test_zaincash_topup`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": CFG.SUPABASE_KEY, "Authorization": `Bearer ${CFG.SUPABASE_KEY}` },
        body: JSON.stringify({ p_wallet_id: walletId(), p_amount: amount })
      });
      if (!res.ok) throw new Error("failed");
      $("finAmount").value = "";
      await fetchSupabaseBalance();
      await renderLedger();
      toast("تم شحن " + fmt(amount) + " عبر زين كاش (تجريبي) ✓");
    } catch (_) {
      toast("تعذر إتمام الشحن التجريبي");
    }
    busy = false;
    $("finPayBtn").textContent = "ادفع عبر زين كاش";
    validateAmount();
  }

  async function redeemCard() {
    if (busy) return;
    const code = ($("finCardCode").value || "").trim().toUpperCase();
    if (!code) return toast("أدخل رمز الكرت أولاً");

    busy = true;
    $("finRedeemBtn").disabled = true;
    try {
      const res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/rpc/redeem_recharge_card`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": CFG.SUPABASE_KEY, "Authorization": `Bearer ${CFG.SUPABASE_KEY}` },
        body: JSON.stringify({ p_code: code, p_wallet_id: walletId() })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "كرت غير صالح");
      $("finCardCode").value = "";
      await fetchSupabaseBalance();
      await renderLedger();
      toast("تمت تعبئة " + fmt(data.amount) + " في محفظتك ✓");
    } catch (e) {
      toast(e.message);
    }
    busy = false;
    $("finRedeemBtn").disabled = false;
  }

  async function issueCard() {
    if (busy) return;
    const amount = Math.floor(Number($("finIssueAmt").value) || 0);
    if (amount < 1000) return toast("أقل قيمة لإصدار كرت هي 1,000 د.ع");

    busy = true;
    $("finIssueBtn").disabled = true;
    try {
      const res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/rpc/issue_recharge_card`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": CFG.SUPABASE_KEY, "Authorization": `Bearer ${CFG.SUPABASE_KEY}` },
        body: JSON.stringify({ p_wallet_id: walletId(), p_amount: amount })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "تعذر إصدار الكرت");
      $("finIssueAmt").value = "";
      $("finIssuedCode").textContent = data.code;
      $("finIssuedBox").style.display = "block";
      await fetchSupabaseBalance();
      await renderLedger();
      toast("تم إصدار الكرت بنجاح ✓");
    } catch (e) {
      toast(e.message);
    }
    busy = false;
    $("finIssueBtn").disabled = false;
  }

  async function completeTrip(order) {
    const fare = Number(order["رقم الأجرة"] || order.fare || 0);
    const payMethod = (order["طريقة الدفع"] === "محفظة" || order.paidBy === "wallet") ? "WALLET" : "CASH";
    await fetch(`${CFG.SUPABASE_URL}/rest/v1/rpc/settle_ride_rpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": CFG.SUPABASE_KEY, "Authorization": `Bearer ${CFG.SUPABASE_KEY}` },
      body: JSON.stringify({ p_wallet_id: walletId(), p_fare: fare, p_pay_method: payMethod })
    });
    await fetchSupabaseBalance();
    const comm = commissionOf(fare);
    return {
      commission: comm,
      message: payMethod === "WALLET"
        ? "تم إتمام الرحلة ✓ أُضيف " + fmt(fare - comm) + " لمحفظتك بعد عمولة " + fmt(comm)
        : "تم إتمام الرحلة ✓ حصّلت " + fmt(fare) + " نقداً وخُصمت عمولة " + fmt(comm) + " من محفظتك"
    };
  }

  function openModal() {
    buildUI();
    $("finModal").classList.add("open");
    fetchSupabaseBalance();
    renderLedger();
  }

  function closeModal() {
    $("finModal")?.classList.remove("open");
  }

  window.SareeFinance = {
    open: openModal,
    close: closeModal,
    calcCommission: commissionOf,
    completeTrip: completeTrip,
    canAcceptRide: () => !isBlocked(),
    getBalance: () => balance,
    refresh: fetchSupabaseBalance
  };

  function boot() {
    buildUI();
    fetchSupabaseBalance();
    setInterval(fetchSupabaseBalance, 15000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
