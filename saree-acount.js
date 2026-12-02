window.addEventListener("load", function () {
  const App = window.SareeApp;
  if (!App) return;

  const CUST_KEY = "saree_cust_data";
  const CAP_KEY = "saree_cap_data";

  let userWalletBalance = 0;
  let payLaterActive = localStorage.getItem("saree_pay_later") === "true";
  let currentSubSection = "main";
  let activeAccountMode = null; // "captain" | "customer"

  function readJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function writeJson(key, val) {
    try {
      if (val == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function getUid() {
    let uid = localStorage.getItem("saree_user_uid");
    if (!uid) {
      uid = "usr_" + Date.now().toString(36);
      localStorage.setItem("saree_user_uid", uid);
    }
    return uid;
  }

  // حفظ أو تحديث بيانات الزبون تلقائياً عند طلب رحلة إذا لم يكن محفوظاً
  function ensureCustomerFromBooking() {
    const existing = readJson(CUST_KEY);
    if (existing && (existing.name || existing.phone)) return existing;
    const pickup = (document.getElementById("sPickupInp")?.value || document.getElementById("pickupInput")?.value || "").trim();
    if (pickup && !existing) {
      const autoCust = {
        name: "زبون تكسي سريع",
        phone: "",
        city: "بغداد",
        lastPickup: pickup,
        updatedAt: Date.now()
      };
      writeJson(CUST_KEY, autoCust);
      return autoCust;
    }
    return existing;
  }

  const sOrderBtn = document.getElementById("sOrderBtn");
  if (sOrderBtn) {
    sOrderBtn.addEventListener("click", function () {
      ensureCustomerFromBooking();
    }, true);
  }

  // 1. حقن تنسيقات شاشة الحساب والمحفظة
  const st = document.createElement("style");
  st.textContent = `
    .a-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 14px 16px; background: #fff; border-bottom: 1px solid #ECEEF2;
    }
    .a-back {
      background: #F3F4F6; border: none; padding: 8px 14px; border-radius: 10px;
      font-weight: 800; font-size: 13px; color: #1F2937; cursor: pointer;
    }
    .a-body { padding: 14px; overflow-y: auto; flex: 1; }
    .a-card {
      background: #fff; border-radius: 18px; padding: 16px; margin-bottom: 12px;
      border: 1px solid #ECEEF2; box-shadow: 0 3px 12px rgba(0,0,0,0.03);
    }
    .a-wallet-hero {
      background: linear-gradient(135deg, #0D25E8 0%, #1E3A8A 100%);
      border-radius: 20px; padding: 18px; color: #fff; margin-bottom: 14px;
    }
    .a-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 13px 4px; border-bottom: 1px solid #F3F4F6; cursor: pointer;
    }
    .a-row:last-child { border-bottom: none; }
    .a-inp {
      width: 100%; padding: 11px 12px; border: 1.5px solid #E5E7EB;
      border-radius: 12px; font-size: 14px; font-weight: 700; outline: none; margin-bottom: 10px;
    }
    .a-inp:focus { border-color: #0D25E8; }
    .a-btn {
      width: 100%; background: #0D25E8; color: #fff; border: none;
      border-radius: 12px; padding: 12px; font-size: 14px; font-weight: 800; cursor: pointer;
    }
    .a-obtn {
      width: 100%; background: #fff; color: #0D25E8; border: 1.5px solid #0D25E8;
      border-radius: 12px; padding: 11px; font-size: 14px; font-weight: 800; cursor: pointer;
    }
    .a-dbtn {
      width: 100%; background: #FEF2F2; color: #DC2626; border: 1.5px solid #FECACA;
      border-radius: 12px; padding: 11px; font-size: 13px; font-weight: 800; cursor: pointer;
    }
    .a-switcher {
      background: #EEF2FF; border: 1.5px solid #C7D2FE; border-radius: 16px;
      padding: 12px; margin-bottom: 12px;
    }
    .a-switch-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px;
    }
    .a-choice {
      background: #fff; border: 1.5px solid #E5E7EB; border-radius: 12px;
      padding: 10px; text-align: center; font-size: 13px; font-weight: 900; cursor: pointer;
    }
    .a-choice.active {
      border-color: #0D25E8; background: #0D25E8; color: #fff;
    }
    .a-meta-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px;
    }
    .a-meta-box {
      background: #F9FAFB; border-radius: 12px; padding: 10px; font-size: 12px;
    }
    .a-meta-box span { display: block; color: #6B7280; font-weight: 700; margin-bottom: 2px; }
    .a-meta-box strong { color: #111827; font-weight: 900; }
    .a-actions-row {
      display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px;
    }
  `;
  document.head.appendChild(st);

  // 2. بناء شاشة الحساب المتكاملة
  const accView = document.createElement("div");
  accView.id = "sareeAccountScreen";
  accView.className = "saree-overlay-screen";
  accView.innerHTML = `
    <div class="a-header">
      <button type="button" class="a-back" id="aCloseBtn">→ رجوع</button>
      <strong style="font-size:15px;color:#111827" id="aTitleText">الحساب</strong>
      <span style="width:45px"></span>
    </div>

    <div class="a-body">
      <!-- القسم الرئيسي للحساب -->
      <div id="aSectionMain">
        <!-- صندوق الاختيار عند وجود حساب كابتن وحساب زبون معاً -->
        <div id="aDualSwitcher" class="a-switcher" style="display:none">
          <div style="font-size:12px;font-weight:900;color:#1E3A8A;text-align:center">أنت مسجل ككابتن وزبون معاً — اختر الحساب للدخول:</div>
          <div class="a-switch-grid">
            <button type="button" class="a-choice" id="aPickCaptainBtn">🛞 حساب الكابتن</button>
            <button type="button" class="a-choice" id="aPickCustomerBtn">🙋 حساب الزبون</button>
          </div>
        </div>

        <!-- بطاقة معلومات الحساب (كابتن أو زبون أو غير مسجل) -->
        <div class="a-card" id="aProfileCard">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
            <div style="display:flex;align-items:center;gap:12px;min-width:0">
              <div id="aAvatarIcon" style="width:52px;height:52px;border-radius:50%;background:#EEF2FF;color:#0D25E8;display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0">👤</div>
              <div style="min-width:0">
                <span id="aRoleBadge" style="display:inline-block;background:#DBEAFE;color:#1D4ED8;padding:2px 8px;border-radius:99px;font-size:10px;font-weight:900;margin-bottom:4px">حساب</span>
                <strong style="font-size:16px;color:#111827;display:block" id="aUserName">مستخدم تكسي سريع</strong>
                <span style="font-size:12px;color:#6B7280;font-weight:700" id="aUserSub">بغداد</span>
              </div>
            </div>
            <button type="button" id="aEnterActiveModeBtn" style="background:#0D25E8;color:#fff;border:none;border-radius:10px;padding:8px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;display:none">دخول</button>
          </div>

          <div class="a-meta-grid" id="aMetaGrid"></div>
          <div id="aProfileActions"></div>
        </div>

        <div class="a-card">
          <div class="a-row" id="aGoTaxi"><span style="font-size:14px;font-weight:800">🚖 طلب رحلة تكسي</span><span>←</span></div>
          <div class="a-row" id="aGoCards"><span style="font-size:14px;font-weight:800">💳 المحفظة وكرتات الرحلات</span><span>←</span></div>
          <div class="a-row" id="aGoLater"><span style="font-size:14px;font-weight:800">🕒 خدمة ادفع بعدين</span><span>←</span></div>
          <div class="a-row" id="aGoDiscounts"><span style="font-size:14px;font-weight:800">🏷️ الخصومات والقسائم</span><span>←</span></div>
          <div class="a-row" id="aGoCaptain"><span style="font-size:14px;font-weight:800;color:#0D25E8" id="aGoCaptainLabel">🛞 وضع الكابتن والتسجيل</span><span style="color:#0D25E8;font-weight:900">←</span></div>
        </div>
      </div>

      <!-- قسم المحفظة وكرتات الرحلات -->
      <div id="aSectionCards" style="display:none">
        <div class="a-wallet-hero">
          <div style="font-size:12px;opacity:.9;font-weight:700">الرصيد المتاح في محفظة سريع</div>
          <div style="font-size:28px;font-weight:900;margin:6px 0" id="aWalletBal">0 دينار</div>
          <div style="font-size:11px;opacity:.85" id="aWalletUid"></div>
        </div>

        <div class="a-card">
          <strong style="font-size:14px;display:block;margin-bottom:8px">🎟️ شحن المحفظة بكرت رحلات</strong>
          <input type="text" id="aVoucherInp" class="a-inp" placeholder="SR-XXXX-XXXX-XXXX" style="text-align:center;text-transform:uppercase">
          <button type="button" class="a-btn" id="aRedeemBtn">تفعيل الكرت وإضافة الرصيد</button>
        </div>

        <div class="a-card">
          <strong style="font-size:14px;display:block;margin-bottom:8px">🛒 إصدار كرت شحن من رصيدك</strong>
          <select id="aBuyTierSel" class="a-inp">
            <option value="2000">كرت 2,000 دينار</option>
            <option value="5000">كرت 5,000 دينار</option>
            <option value="10000">كرت 10,000 دينار</option>
            <option value="25000">كرت 25,000 دينار</option>
          </select>
          <button type="button" class="a-obtn" id="aBuyCardBtn">شراء وإصدار الكرت الآن</button>
          <div id="aIssuedBox" style="display:none;margin-top:12px;padding:12px;background:#ECFDF5;border:1px solid #6EE7B7;border-radius:12px;text-align:center">
            <div style="font-size:12px;color:#065F46;font-weight:800">تم إصدار الكرت بنجاح:</div>
            <div id="aIssuedCode" style="font-size:16px;font-weight:900;color:#111827;margin:6px 0"></div>
            <button type="button" id="aCopyIssuedBtn" style="background:#059669;color:#fff;border:none;padding:6px 14px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer">نسخ الرمز</button>
          </div>
        </div>
      </div>

      <!-- قسم ادفع بعدين -->
      <div id="aSectionLater" style="display:none">
        <div class="a-card" style="text-align:center">
          <div style="font-size:40px;margin-bottom:8px">🕒</div>
          <strong style="font-size:16px;display:block;margin-bottom:6px">خدمة ادفع بعدين</strong>
          <p style="font-size:12px;color:#6B7280;margin-bottom:12px">اطلب رحلتك الآن وسدد الأجرة لاحقاً ضمن رصيدك المعتمد في سريع.</p>
          <div id="aLaterStatus" style="font-size:13px;font-weight:900;color:#0D25E8;margin-bottom:14px"></div>
          <button type="button" class="a-btn" id="aToggleLaterBtn">تفعيل / إيقاف الخدمة</button>
        </div>
      </div>

      <!-- قسم إنشاء / تعديل حساب الزبون -->
      <div id="aSectionCustReg" style="display:none">
        <div class="a-card">
          <strong style="font-size:15px;display:block;margin-bottom:12px" id="aCustFormTitle">🙋 بيانات حساب الزبون</strong>
          <input type="text" id="aCustNameInp" class="a-inp" placeholder="اسم الزبون">
          <input type="tel" id="aCustPhoneInp" class="a-inp" placeholder="رقم الهاتف (077XXXXXXXX)">
          <input type="text" id="aCustCityInp" class="a-inp" placeholder="المنطقة / المدينة (مثال: بغداد - المنصور)">
          <button type="button" class="a-btn" id="aSaveCustBtn">حفظ معلومات الزبون</button>
        </div>
      </div>

      <!-- قسم إنشاء / تعديل حساب الكابتن -->
      <div id="aSectionCapReg" style="display:none">
        <div class="a-card">
          <strong style="font-size:15px;display:block;margin-bottom:12px" id="aCapFormTitle">🛞 بيانات حساب الكابتن في سريع</strong>
          <input type="text" id="aCapNameInp" class="a-inp" placeholder="اسم الكابتن الكامل">
          <input type="tel" id="aCapPhoneInp" class="a-inp" placeholder="رقم الهاتف (077XXXXXXXX)">
          <input type="text" id="aCapCarInp" class="a-inp" placeholder="نوع وموديل المركبة">
          <input type="text" id="aCapPlateInp" class="a-inp" placeholder="رقم اللوحة (اختياري)">
          <button type="button" class="a-btn" id="aSaveCapBtn">حفظ معلومات الكابتن</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(accView);

  function renderMainAccountCard() {
    const cap = readJson(CAP_KEY);
    const cust = readJson(CUST_KEY);
    const hasCap = !!(cap && (cap.name || cap.phone || cap.car));
    const hasCust = !!(cust && (cust.name || cust.phone || cust.city || cust.lastPickup));

    const dualBox = document.getElementById("aDualSwitcher");
    const pickCapBtn = document.getElementById("aPickCaptainBtn");
    const pickCustBtn = document.getElementById("aPickCustomerBtn");
    const enterBtn = document.getElementById("aEnterActiveModeBtn");
    const metaGrid = document.getElementById("aMetaGrid");
    const actionsBox = document.getElementById("aProfileActions");

    if (hasCap && hasCust) {
      dualBox.style.display = "block";
      if (!activeAccountMode) activeAccountMode = "captain";
    } else {
      dualBox.style.display = "none";
      if (hasCap) activeAccountMode = "captain";
      else if (hasCust) activeAccountMode = "customer";
      else activeAccountMode = null;
    }

    pickCapBtn.classList.toggle("active", activeAccountMode === "captain");
    pickCustBtn.classList.toggle("active", activeAccountMode === "customer");

    if (activeAccountMode === "captain" && hasCap) {
      document.getElementById("aAvatarIcon").textContent = "🛞";
      document.getElementById("aRoleBadge").textContent = "حساب كابتن مسجل";
      document.getElementById("aUserName").textContent = cap.name || "كابتن سريع";
      document.getElementById("aUserSub").textContent = (cap.car || "مركبة مسجلة") + (cap.phone ? " • " + cap.phone : "");
      enterBtn.style.display = "inline-block";
      enterBtn.textContent = "دخول الكابتن";
      enterBtn.onclick = () => {
        if (typeof App.openCaptainScreen === "function") App.openCaptainScreen();
      };

      metaGrid.innerHTML = `
        <div class="a-meta-box"><span>رقم الهاتف</span><strong>${cap.phone || "غير محدد"}</strong></div>
        <div class="a-meta-box"><span>المركبة</span><strong>${cap.car || "غير محدد"}</strong></div>
        <div class="a-meta-box"><span>رقم اللوحة</span><strong>${cap.plate || "غير محدد"}</strong></div>
        <div class="a-meta-box"><span>حالة الحساب</span><strong>نشط ✓</strong></div>
      `;

      actionsBox.innerHTML = `
        <div class="a-actions-row">
          <button type="button" class="a-obtn" id="aEditCapBtn">✏️ تعديل الحساب</button>
          <button type="button" class="a-dbtn" id="aDeleteCapBtn">🗑️ حذف الحساب</button>
        </div>
        <button type="button" class="a-obtn" id="aRecreateCapBtn" style="margin-top:8px">🔄 إعادة إنشاء حساب كابتن آخر</button>
      `;

      document.getElementById("aEditCapBtn").onclick = () => showSubSection("capreg", cap);
      document.getElementById("aRecreateCapBtn").onclick = () => {
        writeJson(CAP_KEY, null);
        showSubSection("capreg", null);
        App.toast("أدخل بيانات حساب الكابتن الجديد");
      };
      document.getElementById("aDeleteCapBtn").onclick = () => {
        if (!confirm("هل تريد حذف حساب الكابتن وإعادة إنشائه؟")) return;
        writeJson(CAP_KEY, null);
        activeAccountMode = hasCust ? "customer" : null;
        App.toast("تم حذف حساب الكابتن");
        renderMainAccountCard();
      };
    } else if (activeAccountMode === "customer" && hasCust) {
      document.getElementById("aAvatarIcon").textContent = "🙋";
      document.getElementById("aRoleBadge").textContent = "حساب زبون نشط";
      document.getElementById("aUserName").textContent = cust.name || "زبون تكسي سريع";
      document.getElementById("aUserSub").textContent = (cust.city || "بغداد") + (cust.phone ? " • " + cust.phone : "");
      enterBtn.style.display = "inline-block";
      enterBtn.textContent = "طلب رحلة";
      enterBtn.onclick = () => {
        if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
      };

      metaGrid.innerHTML = `
        <div class="a-meta-box"><span>رقم الهاتف</span><strong>${cust.phone || "غير محدد"}</strong></div>
        <div class="a-meta-box"><span>المنطقة</span><strong>${cust.city || "بغداد"}</strong></div>
        <div class="a-meta-box"><span>ادفع بعدين</span><strong>${payLaterActive ? "مفعّل ✓" : "غير مفعّل"}</strong></div>
        <div class="a-meta-box"><span>معرّف الحساب</span><strong>${getUid()}</strong></div>
      `;

      actionsBox.innerHTML = `
        <div class="a-actions-row">
          <button type="button" class="a-obtn" id="aEditCustBtn">✏️ تعديل الزبون</button>
          <button type="button" class="a-obtn" id="aCreateCapFromCustBtn">🛞 إنشاء حساب كابتن</button>
        </div>
      `;

      document.getElementById("aEditCustBtn").onclick = () => showSubSection("custreg", cust);
      document.getElementById("aCreateCapFromCustBtn").onclick = () => showSubSection("capreg", null);
    } else {
      document.getElementById("aAvatarIcon").textContent = "👤";
      document.getElementById("aRoleBadge").textContent = "غير مسجل بعد";
      document.getElementById("aUserName").textContent = "مستخدم تكسي سريع";
      document.getElementById("aUserSub").textContent = "اختر إنشاء حساب زبون أو حساب كابتن";
      enterBtn.style.display = "none";

      metaGrid.innerHTML = `
        <div class="a-meta-box"><span>المدينة</span><strong>بغداد</strong></div>
        <div class="a-meta-box"><span>معرّف الحساب</span><strong>${getUid()}</strong></div>
      `;

      actionsBox.innerHTML = `
        <div class="a-actions-row">
          <button type="button" class="a-obtn" id="aNewCustBtn">🙋 حساب زبون</button>
          <button type="button" class="a-btn" id="aNewCapBtn">🛞 حساب كابتن</button>
        </div>
      `;

      document.getElementById("aNewCustBtn").onclick = () => showSubSection("custreg", null);
      document.getElementById("aNewCapBtn").onclick = () => showSubSection("capreg", null);
    }

    document.getElementById("aGoCaptainLabel").textContent = hasCap
      ? "🛞 فتح لوحة الكابتن (" + (cap.name || "مسجل") + ")"
      : "🛞 تسجيل حساب كابتن جديد";
  }

  function showSubSection(sec, editData) {
    currentSubSection = sec;
    document.getElementById("aSectionMain").style.display = sec === "main" ? "block" : "none";
    document.getElementById("aSectionCards").style.display = sec === "cards" ? "block" : "none";
    document.getElementById("aSectionLater").style.display = sec === "later" ? "block" : "none";
    document.getElementById("aSectionCustReg").style.display = sec === "custreg" ? "block" : "none";
    document.getElementById("aSectionCapReg").style.display = sec === "capreg" ? "block" : "none";

    const titles = {
      main: "الحساب",
      cards: "المحفظة وكرتات الرحلات",
      later: "ادفع بعدين",
      custreg: editData ? "تعديل حساب الزبون" : "إنشاء حساب زبون",
      capreg: editData ? "تعديل حساب الكابتن" : "إنشاء حساب كابتن"
    };
    document.getElementById("aTitleText").textContent = titles[sec] || "الحساب";

    if (sec === "main") {
      renderMainAccountCard();
    } else if (sec === "custreg") {
      const c = editData || readJson(CUST_KEY) || {};
      document.getElementById("aCustNameInp").value = c.name || "";
      document.getElementById("aCustPhoneInp").value = c.phone || "";
      document.getElementById("aCustCityInp").value = c.city || "بغداد";
    } else if (sec === "capreg") {
      const k = editData || readJson(CAP_KEY) || {};
      document.getElementById("aCapNameInp").value = k.name || "";
      document.getElementById("aCapPhoneInp").value = k.phone || "";
      document.getElementById("aCapCarInp").value = k.car || "";
      document.getElementById("aCapPlateInp").value = k.plate || "";
    }

    document.getElementById("aWalletUid").textContent = "معرّف المحفظة: " + getUid();
    document.getElementById("aLaterStatus").textContent = payLaterActive ? "الحالة: مفعّل ✓ (الحد المتاح 15,000 دينار)" : "الحالة: غير مفعّل";
  }

  function syncWallet() {
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    firebase.firestore().collection("wallets").doc(getUid()).onSnapshot(doc => {
      userWalletBalance = doc.exists ? Number(doc.data().balance || 0) : 0;
      document.getElementById("aWalletBal").textContent = App.fmtDinar(userWalletBalance);
    });
  }

  App.openAccountScreen = function (sub, preferredMode) {
    if (preferredMode) activeAccountMode = preferredMode;
    showSubSection(sub || "main");
    App.openOverlay("sareeAccountScreen");
    syncWallet();
  };

  document.getElementById("aPickCaptainBtn").onclick = () => {
    activeAccountMode = "captain";
    renderMainAccountCard();
  };
  document.getElementById("aPickCustomerBtn").onclick = () => {
    activeAccountMode = "customer";
    renderMainAccountCard();
  };

  // ربط أزرار الحساب، البطاقات، ادفع بعدين، وسجل كابتن في التطبيق
  document.addEventListener("click", function (e) {
    if (e.target.closest("#pNavAccount")) {
      e.preventDefault(); e.stopImmediatePropagation();
      App.openAccountScreen("main");
    } else if (e.target.closest("#patchCardsBtn")) {
      e.preventDefault(); e.stopImmediatePropagation();
      App.openAccountScreen("cards");
    } else if (e.target.closest("#patchLaterBtn")) {
      e.preventDefault(); e.stopImmediatePropagation();
      App.openAccountScreen("later");
    } else if (e.target.closest("#patchCaptainBtn, #bannerCaptainRegBtn")) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (readJson(CAP_KEY) && typeof App.openCaptainScreen === "function") {
        App.openCaptainScreen();
      } else {
        App.openAccountScreen("capreg");
      }
    }
  }, true);

  document.getElementById("aCloseBtn").onclick = () => {
    if (currentSubSection !== "main") showSubSection("main");
    else App.closeAllOverlays();
  };

  document.getElementById("aGoTaxi").onclick = () => {
    ensureCustomerFromBooking();
    if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
  };
  document.getElementById("aGoCards").onclick = () => showSubSection("cards");
  document.getElementById("aGoLater").onclick = () => showSubSection("later");
  document.getElementById("aGoDiscounts").onclick = () => {
    if (typeof App.openDiscountsScreen === "function") App.openDiscountsScreen();
  };
  document.getElementById("aGoCaptain").onclick = () => {
    if (readJson(CAP_KEY) && typeof App.openCaptainScreen === "function") {
      App.openCaptainScreen();
    } else {
      showSubSection("capreg", null);
    }
  };

  // حفظ معلومات الزبون
  document.getElementById("aSaveCustBtn").onclick = () => {
    const name = document.getElementById("aCustNameInp").value.trim();
    const phone = document.getElementById("aCustPhoneInp").value.trim();
    const city = document.getElementById("aCustCityInp").value.trim() || "بغداد";
    if (!name && !phone) return App.toast("أدخل اسم الزبون أو رقم الهاتف");
    const payload = Object.assign({}, readJson(CUST_KEY) || {}, {
      name: name || "زبون تكسي سريع",
      phone,
      city,
      updatedAt: Date.now()
    });
    writeJson(CUST_KEY, payload);
    activeAccountMode = "customer";
    App.toast("تم حفظ معلومات الزبون ✓");
    showSubSection("main");
  };

  // تعبئة الكرت
  document.getElementById("aRedeemBtn").onclick = async () => {
    const code = document.getElementById("aVoucherInp").value.trim().toUpperCase();
    if (!code) return App.toast("أدخل رمز الكرت أولاً");
    if (typeof firebase === "undefined" || !firebase.apps.length) return App.toast("تعذر الاتصال بالسحابة");
    const db = firebase.firestore();
    const snap = await db.collection("vouchers").doc(code).get();
    if (!snap.exists || snap.data().used) return App.toast("الكرت غير صالح أو مستخدم مسبقاً");
    const amount = Number(snap.data().amount || 0);
    await db.collection("vouchers").doc(code).update({ used: true, usedBy: getUid(), usedAt: Date.now() });
    await db.collection("wallets").doc(getUid()).set({ balance: firebase.firestore.FieldValue.increment(amount) }, { merge: true });
    document.getElementById("aVoucherInp").value = "";
    App.toast("تمت إضافة " + App.fmtDinar(amount) + " إلى محفظتك ✓");
  };

  // شراء كرت شحن
  document.getElementById("aBuyCardBtn").onclick = async () => {
    const amount = Number(document.getElementById("aBuyTierSel").value || 2000);
    if (userWalletBalance < amount) return App.toast("رصيد المحفظة غير كافٍ لإصدار الكرت");
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const seg = () => Array.from({ length: 4 }, () => chars.charAt(Math.floor(Math.random() * chars.length))).join("");
    const code = "SR-" + seg() + "-" + seg() + "-" + seg();
    const db = firebase.firestore();
    await db.collection("wallets").doc(getUid()).update({ balance: firebase.firestore.FieldValue.increment(-amount) });
    await db.collection("vouchers").doc(code).set({ code, amount, used: false, createdBy: getUid(), createdAt: Date.now() });
    document.getElementById("aIssuedCode").textContent = code;
    document.getElementById("aIssuedBox").style.display = "block";
    App.toast("تم إصدار كرت الشحن بنجاح ✓");
  };

  document.getElementById("aCopyIssuedBtn").onclick = () => {
    const c = document.getElementById("aIssuedCode").textContent;
    navigator.clipboard?.writeText(c).catch(() => {});
    App.toast("تم نسخ رمز الكرت ✓");
  };

  // تفعيل ادفع بعدين
  document.getElementById("aToggleLaterBtn").onclick = () => {
    payLaterActive = !payLaterActive;
    localStorage.setItem("saree_pay_later", String(payLaterActive));
    showSubSection("later");
    App.toast(payLaterActive ? "تم تفعيل خدمة ادفع بعدين ✓" : "تم إيقاف الخدمة");
  };

  // حفظ بيانات الكابتن والعودة لبطاقة الحساب أو الدخول لوضع الكابتن
  document.getElementById("aSaveCapBtn").onclick = async () => {
    const name = document.getElementById("aCapNameInp").value.trim();
    const phone = document.getElementById("aCapPhoneInp").value.trim();
    const car = document.getElementById("aCapCarInp").value.trim();
    const plate = document.getElementById("aCapPlateInp").value.trim();
    if (!name || !phone || !car) return App.toast("يرجى إكمال الاسم والهاتف والمركبة");
    const payload = { name, phone, car, plate, status: "active", timestamp: Date.now() };
    writeJson(CAP_KEY, payload);
    activeAccountMode = "captain";
    if (typeof firebase !== "undefined" && firebase.apps.length) {
      await firebase.firestore().collection("captains").doc("cap_" + phone.replace(/[^\d]/g, "")).set(payload, { merge: true }).catch(() => {});
    }
    App.toast("تم حفظ حساب الكابتن بنجاح ✓");
    showSubSection("main");
  };
});
