window.addEventListener("load", function () {
  const App = window.SareeApp;
  if (!App) return;

  // 1. حقن تنسيقات شاشة الخصومات والعروض
  const st = document.createElement("style");
  st.textContent = `
    .d-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 14px 16px; background: #fff; border-bottom: 1px solid #ECEEF2;
    }
    .d-back {
      background: #F3F4F6; border: none; padding: 8px 14px; border-radius: 10px;
      font-weight: 800; font-size: 13px; color: #1F2937; cursor: pointer;
    }
    .d-body { padding: 14px; overflow-y: auto; flex: 1; }
    .d-hero {
      background: linear-gradient(135deg, #0D25E8 0%, #1E40AF 100%);
      border-radius: 20px; padding: 18px; color: #fff; margin-bottom: 14px;
      box-shadow: 0 6px 18px rgba(13, 37, 232, 0.18);
    }
    .d-card {
      background: #fff; border-radius: 18px; padding: 16px; margin-bottom: 12px;
      border: 1px solid #ECEEF2; box-shadow: 0 3px 12px rgba(0,0,0,0.03);
    }
    .d-code-box {
      display: flex; align-items: center; justify-content: space-between;
      background: #EEF2FF; border: 1.5px dashed #0D25E8; border-radius: 12px;
      padding: 10px 14px; margin-top: 10px;
    }
    .d-apply-btn {
      background: #0D25E8; color: #fff; border: none; border-radius: 10px;
      padding: 8px 14px; font-size: 12px; font-weight: 800; cursor: pointer;
    }
    .d-copy-btn {
      background: #fff; color: #0D25E8; border: 1px solid #0D25E8; border-radius: 10px;
      padding: 8px 12px; font-size: 12px; font-weight: 800; cursor: pointer;
    }
  `;
  document.head.appendChild(st);

  // 2. بناء شاشة الخصومات
  const discView = document.createElement("div");
  discView.id = "sareeDiscountsScreen";
  discView.className = "saree-overlay-screen";
  discView.innerHTML = `
    <div class="d-header">
      <button type="button" class="d-back" id="dCloseBtn">→ رجوع</button>
      <strong style="font-size:15px;color:#111827">الخصومات والعروض</strong>
      <span style="width:45px"></span>
    </div>

    <div class="d-body">
      <div class="d-hero">
        <div style="font-size:12px;opacity:.9;font-weight:700">عروض تكسي سريع في بغداد</div>
        <div style="font-size:20px;font-weight:900;margin:4px 0">وفّر حتى 30% على مشاويرك</div>
        <div style="font-size:12px;opacity:.9">فعّل القسيمة مباشرة وسيتم خصمها تلقائياً عند طلب الرحلة.</div>
      </div>

      <div id="dActiveBanner" style="display:none;background:#ECFDF5;border:1.5px solid #6EE7B7;border-radius:14px;padding:12px;margin-bottom:12px;text-align:center;font-size:13px;font-weight:800;color:#065F46"></div>

      <div class="d-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="font-size:15px;color:#111827">خصم مشاوير بغداد</strong>
          <span style="background:#DBEAFE;color:#1D4ED8;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:900">-500 دينار</span>
        </div>
        <p style="font-size:12px;color:#6B7280;margin:6px 0 0">صالح لجميع فئات التكسي (توفير، سوبر، بلس) داخل بغداد.</p>
        <div class="d-code-box">
          <strong style="font-size:15px;color:#0D25E8;letter-spacing:1px">SAREE20</strong>
          <div style="display:flex;gap:6px">
            <button type="button" class="d-copy-btn" data-copy="SAREE20">نسخ</button>
            <button type="button" class="d-apply-btn" data-apply="SAREE20" data-val="500">تفعيل الآن</button>
          </div>
        </div>
      </div>

      <div class="d-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="font-size:15px;color:#111827">عرض الرحلة الأولى</strong>
          <span style="background:#FEF3C7;color:#B45309;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:900">-750 دينار</span>
        </div>
        <p style="font-size:12px;color:#6B7280;margin:6px 0 0">خصم فوري على رحلتك القادمة مع تكسي سريع.</p>
        <div class="d-code-box">
          <strong style="font-size:15px;color:#0D25E8;letter-spacing:1px">BAGHDAD20</strong>
          <div style="display:flex;gap:6px">
            <button type="button" class="d-copy-btn" data-copy="BAGHDAD20">نسخ</button>
            <button type="button" class="d-apply-btn" data-apply="BAGHDAD20" data-val="750">تفعيل الآن</button>
          </div>
        </div>
      </div>

      <div class="d-card">
        <strong style="font-size:14px;color:#111827;display:block;margin-bottom:8px">إدخال كود خصم مخصص</strong>
        <div style="display:flex;gap:8px">
          <input type="text" id="dCustomCodeInp" placeholder="اكتب الرمز هنا..." style="flex:1;padding:10px 12px;border:1.5px solid #E5E7EB;border-radius:12px;font-weight:800;text-transform:uppercase;outline:none">
          <button type="button" class="d-apply-btn" id="dCustomApplyBtn" style="padding:10px 16px">تطبيق</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(discView);

  function updateActiveBanner() {
    const banner = document.getElementById("dActiveBanner");
    if (!banner) return;
    if (App.activePromoDiscount > 0) {
      banner.style.display = "block";
      banner.textContent = "✓ لديك خصم مفعّل بقيمة " + App.fmtDinar(App.activePromoDiscount) + " سيُطبق تلقائياً على رحلتك";
    } else {
      banner.style.display = "none";
    }
  }

  App.openDiscountsScreen = function () {
    updateActiveBanner();
    App.openOverlay("sareeDiscountsScreen");
  };

  // ربط زر "الخصومات" في الشريط السفلي وأي زر خصومات في التطبيق
  document.addEventListener("click", function (e) {
    if (e.target.closest("#pNavDiscounts, [data-open-discounts]")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      App.openDiscountsScreen();
    }
  }, true);

  document.getElementById("dCloseBtn").onclick = () => App.closeAllOverlays();

  discView.querySelectorAll("[data-copy]").forEach(btn => {
    btn.onclick = () => {
      const code = btn.dataset.copy;
      navigator.clipboard?.writeText(code).catch(() => {});
      App.toast("تم نسخ رمز الخصم " + code + " ✓");
    };
  });

  discView.querySelectorAll("[data-apply]").forEach(btn => {
    btn.onclick = () => {
      const code = btn.dataset.apply;
      const val = Number(btn.dataset.val || 500);
      App.activePromoDiscount = val;
      updateActiveBanner();
      App.toast("تم تفعيل خصم " + App.fmtDinar(val) + " (" + code + ") ✓");
      setTimeout(() => {
        if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
      }, 600);
    };
  });

  document.getElementById("dCustomApplyBtn").onclick = () => {
    const code = document.getElementById("dCustomCodeInp").value.trim().toUpperCase();
    if (!code) return App.toast("أدخل رمز الخصم أولاً");
    if (code === "SAREE20" || code === "BAGHDAD20" || code === "TAJI20") {
      App.activePromoDiscount = 500;
      updateActiveBanner();
      App.toast("تم تطبيق الخصم بنجاح ✓");
    } else {
      App.toast("رمز الخصم غير صالح");
    }
  };
});
