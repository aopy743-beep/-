(function () {
  const App = (window.SareeApp = window.SareeApp || {
    BAGHDAD_LAT: 33.3152,
    BAGHDAD_LNG: 44.3661,
    activePromoDiscount: 0,
    toast: function (msg) {
      if (typeof showToast === "function") showToast(msg);
      else alert(msg);
    },
    fmtDinar: function (n) {
      return Number(n || 0).toLocaleString("en-US") + " دينار";
    },
    openOverlay: function (id) {
      document.querySelectorAll(".saree-overlay-screen").forEach(function (el) {
        el.classList.remove("active");
      });
      var target = document.getElementById(id);
      if (target) target.classList.add("active");
    },
    closeAllOverlays: function () {
      document.querySelectorAll(".saree-overlay-screen").forEach(function (el) {
        el.classList.remove("active");
      });
    }
  });

  const CUST_KEY = "saree_cust_data";
  const CAP_KEY = "saree_cap_data";

  let userWalletBalance = 0;
  let payLaterActive = localStorage.getItem("saree_pay_later") === "true";
  let currentSubSection = "main";
  let activeAccountMode = null; // "captain" | "customer"
  let built = false;

  function readJson(key) {
    try {
      var raw = localStorage.getItem(key);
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

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function getUid() {
    var uid = localStorage.getItem("saree_user_uid");
    if (!uid) {
      uid = "usr_" + Date.now().toString(36);
      localStorage.setItem("saree_user_uid", uid);
    }
    return uid;
  }

  function ensureCustomerFromBooking() {
    var existing = readJson(CUST_KEY);
    if (existing && (existing.name || existing.phone)) return existing;
    var pickupEl = document.getElementById("sPickupInp") || document.getElementById("pickupInput");
    var pickup = pickupEl ? pickupEl.value.trim() : "";
    if (pickup && !existing) {
      var autoCust = {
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

  function hideLegacyAccountView() {
    var legacy = document.getElementById("accountView");
    if (legacy && legacy.classList.contains("active")) {
      legacy.classList.remove("active");
    }
  }

  function mountAccountScreen() {
    if (built) return;
    if (!document.head || !document.body) return;
    built = true;

    var st = document.createElement("style");
    st.id = "sareeAccountStyleV2";
    st.textContent = `
      #sareeAccountScreen.saree-overlay-screen {
        position: fixed !important;
        inset: 0 !important;
        max-width: 480px;
        margin: 0 auto;
        background: #F5F6F8;
        z-index: 9550 !important;
        display: none;
        flex-direction: column;
        overflow: hidden;
      }
      #sareeAccountScreen.saree-overlay-screen.active {
        display: flex !important;
      }
      .a-header {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 16px; background: #fff; border-bottom: 1px solid #ECEEF2;
        flex-shrink: 0;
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

    var accView = document.createElement("div");
    accView.id = "sareeAccountScreen";
    accView.className = "saree-overlay-screen";
    accView.innerHTML = `
      <div class="a-header">
        <button type="button" class="a-back" id="aCloseBtn">→ رجوع</button>
        <strong style="font-size:15px;color:#111827" id="aTitleText">الحساب</strong>
        <span style="width:45px"></span>
      </div>

      <div class="a-body">
        <div id="aSectionMain">
          <div id="aDualSwitcher" class="a-switcher" style="display:none">
            <div style="font-size:12px;font-weight:900;color:#1E3A8A;text-align:center">أنت مسجل ككابتن وزبون معاً — اختر الحساب للدخول:</div>
            <div class="a-switch-grid">
              <button type="button" class="a-choice" id="aPickCaptainBtn">🛞 حساب الكابتن</button>
              <button type="button" class="a-choice" id="aPickCustomerBtn">🙋 حساب الزبون</button>
            </div>
          </div>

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

        <div id="aSectionLater" style="display:none">
          <div class="a-card" style="text-align:center">
            <div style="font-size:40px;margin-bottom:8px">🕒</div>
            <strong style="font-size:16px;display:block;margin-bottom:6px">خدمة ادفع بعدين</strong>
            <p style="font-size:12px;color:#6B7280;margin-bottom:12px">اطلب رحلتك الآن وسدد الأجرة لاحقاً ضمن رصيدك المعتمد في سريع.</p>
            <div id="aLaterStatus" style="font-size:13px;font-weight:900;color:#0D25E8;margin-bottom:14px"></div>
            <button type="button" class="a-btn" id="aToggleLaterBtn">تفعيل / إيقاف الخدمة</button>
          </div>
        </div>

        <div id="aSectionCustReg" style="display:none">
          <div class="a-card">
            <strong style="font-size:15px;display:block;margin-bottom:12px" id="aCustFormTitle">🙋 بيانات حساب الزبون</strong>
            <input type="text" id="aCustNameInp" class="a-inp" placeholder="اسم الزبون">
            <input type="tel" id="aCustPhoneInp" class="a-inp" placeholder="رقم الهاتف (077XXXXXXXX)">
            <input type="text" id="aCustCityInp" class="a-inp" placeholder="المنطقة / المدينة (مثال: بغداد - المنصور)">
            <button type="button" class="a-btn" id="aSaveCustBtn">حفظ معلومات الزبون</button>
          </div>
        </div>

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
    
    document.getElementById("aPickCaptainBtn").onclick = function () {
      activeAccountMode = "captain";
      renderMainAccountCard();
    };
    document.getElementById("aPickCustomerBtn").onclick = function () {
      activeAccountMode = "customer";
      renderMainAccountCard();
    };
    document.getElementById("aCloseBtn").onclick = function () {
      if (currentSubSection !== "main") showSubSection("main");
      else App.closeAllOverlays();
    };
    document.getElementById("aGoTaxi").onclick = function () {
      ensureCustomerFromBooking();
      if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
    };
    document.getElementById("aGoCards").onclick = function () {
      showSubSection("cards");
    };
    document.getElementById("aGoLater").onclick = function () {
      showSubSection("later");
    };
    document.getElementById("aGoDiscounts").onclick = function () {
      if (typeof App.openDiscountsScreen === "function") App.openDiscountsScreen();
    };
    document.getElementById("aGoCaptain").onclick = function () {
      if (readJson(CAP_KEY) && typeof App.openCaptainScreen === "function") {
        App.openCaptainScreen();
      } else {
        showSubSection("capreg", null);
      }
    };
    document.getElementById("aSaveCustBtn").onclick = function () {
      var name = document.getElementById("aCustNameInp").value.trim();
      var phone = document.getElementById("aCustPhoneInp").value.trim();
      var city = document.getElementById("aCustCityInp").value.trim() || "بغداد";
      if (!name && !phone) return App.toast("أدخل اسم الزبون أو رقم الهاتف");
      var payload = Object.assign({}, readJson(CUST_KEY) || {}, {
        name: name || "زبون تكسي سريع",
        phone: phone,
        city: city,
        updatedAt: Date.now()
      });
      writeJson(CUST_KEY, payload);
      activeAccountMode = "customer";
      App.toast("تم حفظ معلومات الزبون ✓");
      showSubSection("main");
    };
    document.getElementById("aRedeemBtn").onclick = async function () {
      var code = document.getElementById("aVoucherInp").value.trim().toUpperCase();
      if (!code) return App.toast("أدخل رمز الكرت أولاً");
      if (typeof firebase === "undefined" || !firebase.apps.length) return App.toast("تعذر الاتصال بالسحابة");
      var db = firebase.firestore();
      var snap = await db.collection("vouchers").doc(code).get();
      if (!snap.exists || snap.data().used) return App.toast("الكرت غير صالح أو مستخدم مسبقاً");
      var amount = Number(snap.data().amount || 0);
      await db.collection("vouchers").doc(code).update({ used: true, usedBy: getUid(), usedAt: Date.now() });
      await db.collection("wallets").doc(getUid()).set({ balance: firebase.firestore.FieldValue.increment(amount) }, { merge: true });
      document.getElementById("aVoucherInp").value = "";
      App.toast("تمت إضافة " + App.fmtDinar(amount) + " إلى محفظتك ✓");
    };
    document.getElementById("aBuyCardBtn").onclick = async function () {
      var amount = Number(document.getElementById("aBuyTierSel").value || 2000);
      if (userWalletBalance < amount) return App.toast("رصيد المحفظة غير كافٍ لإصدار الكرت");
      if (typeof firebase === "undefined" || !firebase.apps.length) return;
      var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      var seg = function () {
        return Array.from({ length: 4 }, function () {
          return chars.charAt(Math.floor(Math.random() * chars.length));
        }).join("");
      };
      var code = "SR-" + seg() + "-" + seg() + "-" + seg();
      var db = firebase.firestore();
      await db.collection("wallets").doc(getUid()).update({ balance: firebase.firestore.FieldValue.increment(-amount) });
      await db.collection("vouchers").doc(code).set({ code: code, amount: amount, used: false, createdBy: getUid(), createdAt: Date.now() });
      document.getElementById("aIssuedCode").textContent = code;
      document.getElementById("aIssuedBox").style.display = "block";
      App.toast("تم إصدار كرت الشحن بنجاح ✓");
    };
    document.getElementById("aCopyIssuedBtn").onclick = function () {
      var c = document.getElementById("aIssuedCode").textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(c).catch(function () {});
      }
      App.toast("تم نسخ رمز الكرت ✓");
    };
    document.getElementById("aToggleLaterBtn").onclick = function () {
      payLaterActive = !payLaterActive;
      localStorage.setItem("saree_pay_later", String(payLaterActive));
      showSubSection("later");
      App.toast(payLaterActive ? "تم تفعيل خدمة ادفع بعدين ✓" : "تم إيقاف الخدمة");
    };
    document.getElementById("aSaveCapBtn").onclick = async function () {
      var name = document.getElementById("aCapNameInp").value.trim();
      var phone = document.getElementById("aCapPhoneInp").value.trim();
      var car = document.getElementById("aCapCarInp").value.trim();
      var plate = document.getElementById("aCapPlateInp").value.trim();
      if (!name || !phone || !car) return App.toast("يرجى إكمال الاسم والهاتف والمركبة");
      var payload = { name: name, phone: phone, car: car, plate: plate, status: "active", timestamp: Date.now() };
      writeJson(CAP_KEY, payload);
      activeAccountMode = "captain";
      if (typeof firebase !== "undefined" && firebase.apps.length) {
        await firebase.firestore().collection("captains").doc("cap_" + phone.replace(/[^\d]/g, "")).set(payload, { merge: true }).catch(function () {});
      }
      App.toast("تم حفظ حساب الكابتن بنجاح ✓");
      showSubSection("main");
    };

    var sOrderBtn = document.getElementById("sOrderBtn");
    if (sOrderBtn) {
      sOrderBtn.addEventListener("click", function () {
        ensureCustomerFromBooking();
      }, true);
    }

    var legacyView = document.getElementById("accountView");
    if (legacyView) {
      new MutationObserver(function () {
        if (legacyView.classList.contains("active")) {
          legacyView.classList.remove("active");
          App.openAccountScreen("main");
        }
      }).observe(legacyView, { attributes: true, attributeFilter: ["class"] });
    }
  }

  // نافذة تأكيد داخلية (confirm() الأصلية لا تعمل داخل تطبيقات WebView/APK)
  function askConfirm(title, msg, okLabel, onOk) {
    var old = document.getElementById("sareeConfirmBox");
    if (old) old.remove();
    var box = document.createElement("div");
    box.id = "sareeConfirmBox";
    box.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;display:flex;align-items:center;justify-content:center;padding:24px";
    box.innerHTML =
      '<div style="background:#fff;border-radius:20px;padding:20px;max-width:340px;width:100%;text-align:center;direction:rtl">' +
        '<div style="font-size:17px;font-weight:900;color:#111827;margin-bottom:8px">' + title + '</div>' +
        '<div style="font-size:13px;color:#6B7280;line-height:1.7;margin-bottom:16px">' + msg + '</div>' +
        '<div style="display:flex;gap:8px">' +
          '<button type="button" id="sareeConfirmNo" style="flex:1;padding:12px;border:1.5px solid #E5E7EB;background:#fff;border-radius:12px;font-weight:800;font-size:14px;cursor:pointer">إلغاء</button>' +
          '<button type="button" id="sareeConfirmYes" style="flex:1;padding:12px;border:none;background:#DC2626;color:#fff;border-radius:12px;font-weight:800;font-size:14px;cursor:pointer">' + okLabel + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(box);
    document.getElementById("sareeConfirmNo").onclick = function () { box.remove(); };
    document.getElementById("sareeConfirmYes").onclick = function () { box.remove(); onOk(); };
  }

  function renderMainAccountCard() {
    mountAccountScreen();
    var cap = readJson(CAP_KEY);
    var cust = readJson(CUST_KEY);
    var hasCap = !!(cap && (cap.name || cap.phone || cap.car));
    var hasCust = !!(cust && (cust.name || cust.phone || cust.city || cust.lastPickup));

    var dualBox = document.getElementById("aDualSwitcher");
    var pickCapBtn = document.getElementById("aPickCaptainBtn");
    var pickCustBtn = document.getElementById("aPickCustomerBtn");
    var enterBtn = document.getElementById("aEnterActiveModeBtn");
    var metaGrid = document.getElementById("aMetaGrid");
    var actionsBox = document.getElementById("aProfileActions");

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
      enterBtn.onclick = function () {
        if (typeof App.openCaptainScreen === "function") App.openCaptainScreen();
      };

      metaGrid.innerHTML =
        '<div class="a-meta-box"><span>رقم الهاتف</span><strong>' + esc(cap.phone || "غير محدد") + '</strong></div>' +
        '<div class="a-meta-box"><span>المركبة</span><strong>' + esc(cap.car || "غير محدد") + '</strong></div>' +
        '<div class="a-meta-box"><span>رقم اللوحة</span><strong>' + esc(cap.plate || "غير محدد") + '</strong></div>' +
        '<div class="a-meta-box"><span>حالة الحساب</span><strong>نشط ✓</strong></div>';

      actionsBox.innerHTML =
        '<div class="a-actions-row">' +
          '<button type="button" class="a-obtn" id="aEditCapBtn">✏️ تعديل الحساب</button>' +
          '<button type="button" class="a-dbtn" id="aDeleteCapBtn">🗑️ حذف الحساب</button>' +
        '</div>' +
        '<button type="button" class="a-obtn" id="aRecreateCapBtn" style="margin-top:8px">🔄 إعادة إنشاء حساب كابتن آخر</button>';

      document.getElementById("aEditCapBtn").onclick = function () { showSubSection("capreg", cap); };
      document.getElementById("aRecreateCapBtn").onclick = function () {
        writeJson(CAP_KEY, null);
        showSubSection("capreg", null);
        App.toast("أدخل بيانات حساب الكابتن الجديد");
      };
      document.getElementById("aDeleteCapBtn").onclick = function () {
        askConfirm("حذف حساب الكابتن", "سيتم حذف بيانات حساب الكابتن من هذا الجهاز وإيقاف البحث عن الرحلات. هل أنت متأكد؟", "نعم، احذف", function () {
          if (typeof App.stopCaptainSearch === "function") App.stopCaptainSearch();
          writeJson(CAP_KEY, null);
          activeAccountMode = hasCust ? "customer" : null;
          App.toast("تم حذف حساب الكابتن");
          renderMainAccountCard();
        });
      };
    } else if (activeAccountMode === "customer" && hasCust) {
      document.getElementById("aAvatarIcon").textContent = "🙋";
      document.getElementById("aRoleBadge").textContent = "حساب زبون نشط";
      document.getElementById("aUserName").textContent = cust.name || "زبون تكسي سريع";
      document.getElementById("aUserSub").textContent = (cust.city || "بغداد") + (cust.phone ? " • " + cust.phone : "");
      enterBtn.style.display = "inline-block";
      enterBtn.textContent = "طلب رحلة";
      enterBtn.onclick = function () {
        if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
      };

      metaGrid.innerHTML =
        '<div class="a-meta-box"><span>رقم الهاتف</span><strong>' + esc(cust.phone || "غير محدد") + '</strong></div>' +
        '<div class="a-meta-box"><span>المنطقة</span><strong>' + esc(cust.city || "بغداد") + '</strong></div>' +
        '<div class="a-meta-box"><span>ادفع بعدين</span><strong>' + (payLaterActive ? "مفعّل ✓" : "غير مفعّل") + '</strong></div>' +
        '<div class="a-meta-box"><span>معرّف الحساب</span><strong>' + esc(getUid()) + '</strong></div>';

      actionsBox.innerHTML =
        '<div class="a-actions-row">' +
          '<button type="button" class="a-obtn" id="aEditCustBtn">✏️ تعديل الزبون</button>' +
          '<button type="button" class="a-obtn" id="aCreateCapFromCustBtn">🛞 إنشاء حساب كابتن</button>' +
        '</div>';

      document.getElementById("aEditCustBtn").onclick = function () { showSubSection("custreg", cust); };
      document.getElementById("aCreateCapFromCustBtn").onclick = function () { showSubSection("capreg", null); };
    } else {
      document.getElementById("aAvatarIcon").textContent = "👤";
      document.getElementById("aRoleBadge").textContent = "غير مسجل بعد";
      document.getElementById("aUserName").textContent = "مستخدم تكسي سريع";
      document.getElementById("aUserSub").textContent = "اختر إنشاء حساب زبون أو حساب كابتن";
      enterBtn.style.display = "none";

      metaGrid.innerHTML =
        '<div class="a-meta-box"><span>المدينة</span><strong>بغداد</strong></div>' +
        '<div class="a-meta-box"><span>معرّف الحساب</span><strong>' + esc(getUid()) + '</strong></div>';

      actionsBox.innerHTML =
        '<div class="a-actions-row">' +
          '<button type="button" class="a-obtn" id="aNewCustBtn">🙋 حساب زبون</button>' +
          '<button type="button" class="a-btn" id="aNewCapBtn">🛞 حساب كابتن</button>' +
        '</div>';

      document.getElementById("aNewCustBtn").onclick = function () { showSubSection("custreg", null); };
      document.getElementById("aNewCapBtn").onclick = function () { showSubSection("capreg", null); };
    }

    document.getElementById("aGoCaptainLabel").textContent = hasCap
      ? "🛞 فتح لوحة الكابتن (" + (cap.name || "مسجل") + ")"
      : "🛞 تسجيل حساب كابتن جديد";
  }

  function showSubSection(sec, editData) {
    mountAccountScreen();
    currentSubSection = sec;
    document.getElementById("aSectionMain").style.display = sec === "main" ? "block" : "none";
    document.getElementById("aSectionCards").style.display = sec === "cards" ? "block" : "none";
    document.getElementById("aSectionLater").style.display = sec === "later" ? "block" : "none";
    document.getElementById("aSectionCustReg").style.display = sec === "custreg" ? "block" : "none";
    document.getElementById("aSectionCapReg").style.display = sec === "capreg" ? "block" : "none";

    var titles = {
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
      var c = editData || readJson(CUST_KEY) || {};
      document.getElementById("aCustNameInp").value = c.name || "";
      document.getElementById("aCustPhoneInp").value = c.phone || "";
      document.getElementById("aCustCityInp").value = c.city || "بغداد";
    } else if (sec === "capreg") {
      var k = editData || readJson(CAP_KEY) || {};
      document.getElementById("aCapNameInp").value = k.name || "";
      document.getElementById("aCapPhoneInp").value = k.phone || "";
      document.getElementById("aCapCarInp").value = k.car || "";
      document.getElementById("aCapPlateInp").value = k.plate || "";
    }

    document.getElementById("aWalletUid").textContent = "معرّف المحفظة: " + getUid();
    document.getElementById("aLaterStatus").textContent = payLaterActive ? "الحالة: مفعّل ✓ (الحد المتاح 15,000 دينار)" : "الحالة: غير مفعّل";
  }

  function syncWallet() {
    if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return;
    firebase.firestore().collection("wallets").doc(getUid()).onSnapshot(function (doc) {
      userWalletBalance = doc.exists ? Number(doc.data().balance || 0) : 0;
      var el = document.getElementById("aWalletBal");
      if (el) el.textContent = App.fmtDinar(userWalletBalance);
    });
  }

  App.openAccountScreen = function (sub, preferredMode) {
    mountAccountScreen();
    hideLegacyAccountView();
    if (preferredMode) activeAccountMode = preferredMode;
    showSubSection(sub || "main");
    App.openOverlay("sareeAccountScreen");
    syncWallet();
  };

  function isAccountTrigger(target) {
    if (!target || !target.closest) return false;
    if (target.closest("#pNavAccount, #tab-account, [data-open-account]")) return true;
    var btn = target.closest("button, a, [role='button'], .bottom-tab, .nav-item");
    if (btn && btn.textContent && btn.textContent.trim().indexOf("الحساب") !== -1) return true;
    return false;
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (isAccountTrigger(t)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      App.openAccountScreen("main");
      setTimeout(hideLegacyAccountView, 0);
    } else if (t.closest && t.closest("#patchCardsBtn")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      App.openAccountScreen("cards");
    } else if (t.closest && t.closest("#patchLaterBtn")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      App.openAccountScreen("later");
    } else if (t.closest && t.closest("#patchCaptainBtn, #bannerCaptainRegBtn")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (readJson(CAP_KEY) && typeof App.openCaptainScreen === "function") {
        App.openCaptainScreen();
      } else {
        App.openAccountScreen("capreg");
      }
    }
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAccountScreen);
  } else {
    mountAccountScreen();
  }
  window.addEventListener("load", mountAccountScreen);
})();
