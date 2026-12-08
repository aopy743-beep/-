/* =========================================================
   تكسي سريع - الجسر المالي المستقل (يربط واجهتك بـ Supabase)
========================================================= */
(function () {
  const SUPA_URL = "https://irbkukqbcgfjiyasmofr.supabase.co";
  const SUPA_KEY = "sb_publishable_mN8oduZW8AQuJUWoxCXDxw_L-frhRE7";

  const headers = {
    "Content-Type": "application/json",
    "apikey": SUPA_KEY,
    "Authorization": "Bearer " + SUPA_KEY
  };

  const fmt = (n) => Number(n || 0).toLocaleString("en-US") + " دينار";
  const toast = (m) => (window.SareeApp && window.SareeApp.toast ? window.SareeApp.toast(m) : alert(m));

  function getActiveWalletId() {
    // إذا كان الكابتن مسجلاً، نربط محفظته برقم هاتفه أو بمعرّف المستخدم الظاهر في الشاشة
    const uidEl = document.getElementById("aWalletUid");
    if (uidEl && uidEl.textContent.includes("usr_")) {
      return uidEl.textContent.split(":")[1].trim();
    }
    return localStorage.getItem("saree_user_uid") || "usr_default";
  }

  async function refreshUserWallet() {
    const uid = getActiveWalletId();
    try {
      const res = await fetch(`${SUPA_URL}/rest/v1/wallets?user_id=eq.${encodeURIComponent(uid)}&select=balance`, { headers });
      const rows = await res.json();
      const bal = (Array.isArray(rows) && rows.length) ? Number(rows[0].balance) : 0;
      const balEl = document.getElementById("aWalletBal");
      if (balEl) balEl.textContent = fmt(bal);
      return bal;
    } catch (_) { return 0; }
  }
  function enhanceAccountWalletScreen() {
    const cardsSec = document.getElementById("aSectionCards");
    if (!cardsSec || cardsSec.dataset.supaBound) return;
    cardsSec.dataset.supaBound = "1";

    // 1. حقن بطاقة شحن زين كاش التجريبي داخل نفس تصميم شاشتك
    const zcCard = document.createElement("div");
    zcCard.className = "a-card";
    zcCard.innerHTML = `
      <strong style="font-size:14px;display:block;margin-bottom:8px">💳 شحن المحفظة عبر زين كاش (تجريبي)</strong>
      <div style="display:flex;gap:6px;margin-bottom:10px">
        <button type="button" class="a-obtn zc-chip" data-v="5000" style="padding:8px">5,000</button>
        <button type="button" class="a-obtn zc-chip" data-v="10000" style="padding:8px">10,000</button>
        <button type="button" class="a-obtn zc-chip" data-v="15000" style="padding:8px">15,000</button>
      </div>
      <input type="number" id="supaZcInp" class="a-inp" placeholder="أدخل مبلغ الشحن (دينار)" style="text-align:center">
      <button type="button" class="a-btn" id="supaZcBtn" style="background:#059669">شحن فوري عبر زين كاش ✓</button>
    `;
    cardsSec.insertBefore(zcCard, cardsSec.children[1]);

    zcCard.querySelectorAll(".zc-chip").forEach((b) => {
      b.onclick = () => { document.getElementById("supaZcInp").value = b.dataset.v; };
    });

    // تفعيل زر شحن زين كاش
    document.getElementById("supaZcBtn").onclick = async function () {
      const amt = Number(document.getElementById("supaZcInp").value || 0);
      if (amt < 1000) return toast("أقل مبلغ للشحن 1,000 دينار");
      this.disabled = true;
      this.textContent = "جاري الشحن...";
      try {
        await fetch(`${SUPA_URL}/rest/v1/rpc/test_zaincash_topup`, {
          method: "POST", headers,
          body: JSON.stringify({ p_wallet_id: getActiveWalletId(), p_amount: amt })
        });
        document.getElementById("supaZcInp").value = "";
        await refreshUserWallet();
        toast("تم شحن " + fmt(amt) + " عبر زين كاش بنجاح ✓");
      } catch (_) { toast("تعذر الشحن"); }
      this.disabled = false;
      this.textContent = "شحن فوري عبر زين كاش ✓";
    };

    // 2. ربط زر "تفعيل الكرت وإضافة الرصيد" الموجود في شاشتك بـ Supabase
    const redeemBtn = document.getElementById("aRedeemBtn");
    if (redeemBtn) {
      redeemBtn.onclick = async function () {
        const code = (document.getElementById("aVoucherInp").value || "").trim().toUpperCase();
        if (!code) return toast("أدخل رمز الكرت أولاً");
        const res = await fetch(`${SUPA_URL}/rest/v1/rpc/redeem_recharge_card`, {
          method: "POST", headers,
          body: JSON.stringify({ p_code: code, p_wallet_id: getActiveWalletId() })
        });
        const data = await res.json();
        if (!data.success) return toast(data.error || "الكرت غير صالح");
        document.getElementById("aVoucherInp").value = "";
        await refreshUserWallet();
        toast("تمت إضافة " + fmt(data.amount) + " إلى محفظتك ✓");
      };
    }

    // 3. ربط زر "شراء وإصدار الكرت الآن" الموجود في شاشتك بـ Supabase
    const buyBtn = document.getElementById("aBuyCardBtn");
    if (buyBtn) {
      buyBtn.onclick = async function () {
        const amt = Number(document.getElementById("aBuyTierSel").value || 2000);
        const res = await fetch(`${SUPA_URL}/rest/v1/rpc/issue_recharge_card`, {
          method: "POST", headers,
          body: JSON.stringify({ p_wallet_id: getActiveWalletId(), p_amount: amt })
        });
        const data = await res.json();
        if (!data.success) return toast(data.error || "رصيدك غير كافٍ");
        document.getElementById("aIssuedCode").textContent = data.code;
        document.getElementById("aIssuedBox").style.display = "block";
        await refreshUserWallet();
        toast("تم إصدار كرت الشحن بنجاح ✓");
      };
    }
  }

  // مراقبة فتح شاشة المحفظة لتحديث الرصيد وربط الأزرار تلقائياً
  setInterval(function () {
    const sec = document.getElementById("aSectionCards");
    if (sec && sec.style.display !== "none") {
      enhanceAccountWalletScreen();
      refreshUserWallet();
    }
  }, 1500);
})();
