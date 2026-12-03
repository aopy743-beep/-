(function () {
  var App = (window.SareeApp = window.SareeApp || {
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
    },
    returnToHomeCustomer: function () {
      App.closeAllOverlays();

      var hideIds = [
        "captainScreen", "captainView", "captainModal", "sareeCaptainScreen",
        "accountView", "sareeAccountScreen", "captainDrawer", "captainMenu",
        "captainSidebar", "captainOverlay"
      ];
      for (var i = 0; i < hideIds.length; i++) {
        var el = document.getElementById(hideIds[i]);
        if (el) {
          el.classList.remove("active", "open", "show");
          el.style.display = "none";
        }
      }

      document.querySelectorAll("div, section, aside, nav").forEach(function (node) {
        if (node === document.body || node === document.documentElement) return;
        if (node.id && (node.id.indexOf("sMap") !== -1 || node.id.indexOf("home") !== -1 || node.id.indexOf("booking") !== -1)) return;
        var cs = getComputedStyle(node);
        var txt = (node.textContent || "");
        var isCapDrawerOrScreen =
          txt.indexOf("سريع كابتن") !== -1 ||
          txt.indexOf("العودة إلى وضع الزبون") !== -1 ||
          txt.indexOf("العودة الى وضع الزبون") !== -1;

        if (isCapDrawerOrScreen && (cs.position === "fixed" || cs.position === "absolute" || node.offsetHeight > window.innerHeight * 0.45)) {
          node.classList.remove("active", "open", "show");
          node.style.display = "none";
        }
      });

      var homeCandidates = [
        "homeView", "homeScreen", "mainView", "mainScreen", "mapScreen",
        "bookingScreen", "customerScreen", "appContent", "appRoot", "root"
      ];
      for (var j = 0; j < homeCandidates.length; j++) {
        var hc = document.getElementById(homeCandidates[j]);
        if (hc) {
          hc.classList.add("active");
          var hcs = getComputedStyle(hc);
          if (hcs.display === "none" || hcs.visibility === "hidden" || Number(hcs.opacity) === 0) {
            hc.style.display = "block";
            hc.style.visibility = "visible";
            hc.style.opacity = "1";
          }
        }
      }

      var homeTab = document.querySelector("#pNavHome, #tab-home, [data-tab='home'], [data-target='home'], [data-page='home']");
      if (homeTab) {
        try { homeTab.click(); } catch (_) {}
      }

      if (typeof showScreen === "function") {
        try { showScreen("home"); } catch (_) {}
      }
      if (typeof switchTab === "function") {
        try { switchTab("home"); } catch (_) {}
      }

      if (typeof App.openCustomerTaxi === "function") {
        try {
          var mapEl = document.getElementById("sMap") || document.getElementById("map");
          var isHidden = !mapEl || mapEl.offsetHeight === 0 || getComputedStyle(mapEl).display === "none";
          if (isHidden) App.openCustomerTaxi();
        } catch (_) {}
      }

      window.scrollTo(0, 0);
    }
  });

  var CUST_KEY = "saree_cust_data";
  var CAP_KEY = "saree_cap_data";

  var userWalletBalance = 0;
  var payLaterActive = localStorage.getItem("saree_pay_later") === "true";
  var currentSubSection = "main";
  var activeAccountMode = null; // "captain" | "customer"
  var built = false;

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
function getCaptainWalletId() {
    var cap = readJson(CAP_KEY);
    var cleanPhone = cap && cap.phone ? String(cap.phone).replace(/[^\d]/g, "") : "";
    return cleanPhone ? "cap_wallet_" + cleanPhone : "cap_wallet_" + getUid();
  }
  

  function getActiveWalletDocId() {
    var cap = readJson(CAP_KEY);
    var hasCap = !!(cap && (cap.name || cap.phone || cap.car));
    if (activeAccountMode === "captain" && hasCap) return getCaptainWalletId();
    return getUid();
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
    st.id = "sareeAccountNewStyle";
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
      .an-header {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 16px; background: #fff; border-bottom: 1px solid #ECEEF2;
        flex-shrink: 0;
      }
      .an-back {
        background: #F3F4F6; border: none; padding: 8px 14px; border-radius: 10px;
        font-weight: 800; font-size: 13px; color: #1F2937; cursor: pointer;
      }
      .an-body { padding: 14px; overflow-y: auto; flex: 1; }
      .an-card {
        background: #fff; border-radius: 18px; padding: 16px; margin-bottom: 12px;
        border: 1px solid #ECEEF2; box-shadow: 0 3px 12px rgba(0,0,0,0.03);
      }
      .an-wallet-hero {
        background: linear-gradient(135deg, #0D25E8 0%, #1E3A8A 100%);
        border-radius: 20px; padding: 18px; color: #fff; margin-bottom: 14px;
      }
      .an-row {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 4px; border-bottom: 1px solid #F3F4F6; cursor: pointer;
      }
      .an-row:last-child { border-bottom: none; }
      .an-inp {
        width: 100%; padding: 11px 12px; border: 1.5px solid #E5E7EB;
        border-radius: 12px; font-size: 14px; font-weight: 700; outline: none; margin-bottom: 10px;
      }
      .an-inp:focus { border-color: #0D25E8; }
      .an-btn {
        width: 100%; background: #0D25E8; color: #fff; border: none;
        border-radius: 12px; padding: 12px; font-size: 14px; font-weight: 800; cursor: pointer;
      }
      .an-obtn {
        width: 100%; background: #fff; color: #0D25E8; border: 1.5px solid #0D25E8;
        border-radius: 12px; padding: 11px; font-size: 14px; font-weight: 800; cursor: pointer;
      }
      .an-dbtn {
        width: 100%; background: #FEF2F2; color: #DC2626; border: 1.5px solid #FECACA;
        border-radius: 12px; padding: 11px; font-size: 13px; font-weight: 800; cursor: pointer;
      }
      .an-switcher {
        background: #EEF2FF; border: 1.5px solid #C7D2FE; border-radius: 16px;
        padding: 12px; margin-bottom: 12px;
      }
      .an-switch-grid {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px;
      }
      .an-choice {
        background: #fff; border: 1.5px solid #E5E7EB; border-radius: 12px;
        padding: 10px; text-align: center; font-size: 13px; font-weight: 900; cursor: pointer;
      }
      .an-choice.active {
        border-color: #0D25E8; background: #0D25E8; color: #fff;
      }
      .an-meta-grid {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px;
      }
      .an-meta-box {
        background: #F9FAFB; border-radius: 12px; padding: 10px; font-size: 12px;
      }
      .an-meta-box span { display: block; color: #6B7280; font-weight: 700; margin-bottom: 2px; }
      .an-meta-box strong { color: #111827; font-weight: 900; }
      .an-actions-row {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px;
      }
      .an-quick-grid {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px;
      }
      .an-mini-pill {
        background: #F3F4F6; color: #1F2937; border: 1px solid #E5E7EB;
        border-radius: 12px; padding: 10px 8px; font-size: 12px; font-weight: 800;
        text-align: center; cursor: pointer;
      }
    `;
    document.head.appendChild(st);

    var accView = document.createElement("div");
    accView.id = "sareeAccountScreen";
    accView.className = "saree-overlay-screen";
    accView.innerHTML = `
      <div class="an-header">
        <button type="button" class="an-back" id="anCloseBtn">→ رجوع</button>
        <strong style="font-size:15px;color:#111827" id="anTitleText">الحساب</strong>
        <span style="width:45px"></span>
      </div>

      <div class="an-body">
        <div id="anSectionMain">
          <div id="anDualSwitcher" class="an-switcher" style="display:none">
            <div style="font-size:12px;font-weight:900;color:#1E3A8A;text-align:center">أنت مسجل ككابتن وزبون معاً — اختر الحساب للدخول:</div>
            <div class="an-switch-grid">
              <button type="button" class="an-choice" id="anPickCaptainBtn">🛞 حساب الكابتن</button>
              <button type="button" class="an-choice" id="anPickCustomerBtn">🙋 حساب الزبون</button>
            </div>
          </div>

          <div class="an-card" id="anProfileCard">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
              <div style="display:flex;align-items:center;gap:12px;min-width:0">
                <div id="anAvatarIcon" style="width:52px;height:52px;border-radius:50%;background:#EEF2FF;color:#0D25E8;display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0">👤</div>
                <div style="min-width:0">
                  <span id="anRoleBadge" style="display:inline-block;background:#DBEAFE;color:#1D4ED8;padding:2px 8px;border-radius:99px;font-size:10px;font-weight:900;margin-bottom:4px">حساب</span>
                  <strong style="font-size:16px;color:#111827;display:block" id="anUserName">مستخدم تكسي سريع</strong>
                  <span style="font-size:12px;color:#6B7280;font-weight:700" id="anUserSub">بغداد</span>
                </div>
              </div>
              <button type="button" id="anEnterActiveModeBtn" style="background:#0D25E8;color:#fff;border:none;border-radius:10px;padding:8px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;display:none">دخول</button>
            </div>

            <div class="an-meta-grid" id="anMetaGrid"></div>
            <div id="anProfileActions"></div>
            <div id="anRoleShortcuts"></div>
          </div>

          <div class="an-card" id="anMenuCard">
            <div class="an-row" id="anGoCards"><span style="font-size:14px;font-weight:800" id="anGoCardsLabel">💳 محفظة الكابتن وكرتات الشحن</span><span>←</span></div>
            <div class="an-row" id="anGoCaptain"><span style="font-size:14px;font-weight:800;color:#0D25E8" id="anGoCaptainLabel">🛞 وضع الكابتن والتسجيل</span><span style="color:#0D25E8;font-weight:900">←</span></div>
          </div>
        </div>

        <div id="anSectionCards" style="display:none">
          <div class="an-wallet-hero">
            <div style="font-size:12px;opacity:.9;font-weight:700" id="anWalletHeroTitle">محفظة الكابتن وأرباح سريع</div>
            <div style="font-size:28px;font-weight:900;margin:6px 0" id="anWalletBal">0 دينار</div>
            <div style="font-size:11px;opacity:.85" id="anWalletUid"></div>
          </div>

          <div class="an-card">
            <strong style="font-size:14px;display:block;margin-bottom:8px" id="anRedeemCardTitle">🎟️ شحن محفظة الكابتن / تفعيل كرت</strong>
            <input type="text" id="anVoucherInp" class="an-inp" placeholder="SR-XXXX-XXXX-XXXX" style="text-align:center;text-transform:uppercase">
            <button type="button" class="an-btn" id="anRedeemBtn">تفعيل الكرت وإضافة الرصيد</button>
          </div>

          <div class="an-card">
            <strong style="font-size:14px;display:block;margin-bottom:8px" id="anBuyCardTitle">🛒 إصدار كرت شحن من رصيد الكابتن</strong>
            <select id="anBuyTierSel" class="an-inp">
              <option value="2000">كرت 2,000 دينار</option>
              <option value="5000">كرت 5,000 دينار</option>
              <option value="10000">كرت 10,000 دينار</option>
              <option value="25000">كرت 25,000 دينار</option>
            </select>
            <button type="button" class="an-obtn" id="anBuyCardBtn">شراء وإصدار الكرت الآن</button>
            <div id="anIssuedBox" style="display:none;margin-top:12px;padding:12px;background:#ECFDF5;border:1px solid #6EE7B7;border-radius:12px;text-align:center">
              <div style="font-size:12px;color:#065F46;font-weight:800">تم إصدار الكرت بنجاح:</div>
              <div id="anIssuedCode" style="font-size:16px;font-weight:900;color:#111827;margin:6px 0"></div>
              <button type="button" id="anCopyIssuedBtn" style="background:#059669;color:#fff;border:none;padding:6px 14px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer">نسخ الرمز</button>
            </div>
          </div>
        </div>

        <div id="anSectionLater" style="display:none">
          <div class="an-card" style="text-align:center">
            <div style="font-size:40px;margin-bottom:8px">🕒</div>
            <strong style="font-size:16px;display:block;margin-bottom:6px">خدمة ادفع بعدين (لرحلات الزبون)</strong>
            <p style="font-size:12px;color:#6B7280;margin-bottom:12px">اطلب رحلتك الآن وسدد الأجرة لاحقاً ضمن رصيدك المعتمد في سريع.</p>
            <div id="anLaterStatus" style="font-size:13px;font-weight:900;color:#0D25E8;margin-bottom:14px"></div>
            <button type="button" class="an-btn" id="anToggleLaterBtn">تفعيل / إيقاف الخدمة</button>
          </div>
        </div>

        <div id="anSectionCustReg" style="display:none">
          <div class="an-card">
            <strong style="font-size:15px;display:block;margin-bottom:12px" id="anCustFormTitle">🙋 بيانات حساب الزبون</strong>
            <input type="text" id="anCustNameInp" class="an-inp" placeholder="اسم الزبون">
            <input type="tel" id="anCustPhoneInp" class="an-inp" placeholder="رقم الهاتف (077XXXXXXXX)">
            <input type="text" id="anCustCityInp" class="an-inp" placeholder="المنطقة / المدينة (مثال: بغداد - المنصور)">
            <button type="button" class="an-btn" id="anSaveCustBtn">حفظ معلومات الزبون</button>
          </div>
        </div>

        <div id="anSectionCapReg" style="display:none">
          <div class="an-card">
            <strong style="font-size:15px;display:block;margin-bottom:12px" id="anCapFormTitle">🛞 بيانات حساب الكابتن في سريع</strong>
            <input type="text" id="anCapNameInp" class="an-inp" placeholder="اسم الكابتن الكامل">
            <input type="tel" id="anCapPhoneInp" class="an-inp" placeholder="رقم الهاتف (077XXXXXXXX)">
            <input type="text" id="anCapCarInp" class="an-inp" placeholder="نوع وموديل المركبة">
            <input type="text" id="anCapPlateInp" class="an-inp" placeholder="رقم اللوحة (اختياري)">
            <button type="button" class="an-btn" id="anSaveCapBtn">حفظ معلومات الكابتن</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(accView);

    document.getElementById("anPickCaptainBtn").onclick = function () {
      activeAccountMode = "captain";
      renderMainAccountCard();
      syncWallet();
    };
    document.getElementById("anPickCustomerBtn").onclick = function () {
      activeAccountMode = "customer";
      renderMainAccountCard();
      syncWallet();
    };
    document.getElementById("anCloseBtn").onclick = function () {
      if (currentSubSection !== "main") showSubSection("main");
      else App.closeAllOverlays();
    };
    document.getElementById("anGoCards").onclick = function () {
      showSubSection("cards");
    };
    document.getElementById("anGoCaptain").onclick = function () {
      if (readJson(CAP_KEY) && typeof App.openCaptainScreen === "function") {
        App.openCaptainScreen();
      } else {
        showSubSection("capreg", null);
      }
    };
    document.getElementById("anSaveCustBtn").onclick = function () {
      var name = document.getElementById("anCustNameInp").value.trim();
      var phone = document.getElementById("anCustPhoneInp").value.trim();
      var city = document.getElementById("anCustCityInp").value.trim() || "بغداد";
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
    document.getElementById("anRedeemBtn").onclick = async function () {
      var code = document.getElementById("anVoucherInp").value.trim().toUpperCase();
      if (!code) return App.toast("أدخل رمز الكرت أولاً");
      if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return App.toast("تعذر الاتصال بالسحابة");
      var db = firebase.firestore();
      var snap = await db.collection("vouchers").doc(code).get();
      if (!snap.exists || snap.data().used) return App.toast("الكرت غير صالح أو مستخدم مسبقاً");
      var amount = Number(snap.data().amount || 0);
      var walletId = getActiveWalletDocId();
      await db.collection("vouchers").doc(code).update({ used: true, usedBy: walletId, usedAt: Date.now() });
      await db.collection("wallets").doc(walletId).set({ balance: firebase.firestore.FieldValue.increment(amount) }, { merge: true });
      document.getElementById("anVoucherInp").value = "";
      App.toast("تمت إضافة " + App.fmtDinar(amount) + " إلى المحفظة ✓");
    };
    document.getElementById("anBuyCardBtn").onclick = async function () {
      var amount = Number(document.getElementById("anBuyTierSel").value || 2000);
      if (userWalletBalance < amount) return App.toast("رصيد المحفظة غير كافٍ لإصدار الكرت");
      if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return;
      var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      var seg = function () {
        return Array.from({ length: 4 }, function () {
          return chars.charAt(Math.floor(Math.random() * chars.length));
        }).join("");
      };
      var code = "SR-" + seg() + "-" + seg() + "-" + seg();
      var walletId = getActiveWalletDocId();
      var db = firebase.firestore();
      await db.collection("wallets").doc(walletId).update({ balance: firebase.firestore.FieldValue.increment(-amount) });
      await db.collection("vouchers").doc(code).set({ code: code, amount: amount, used: false, createdBy: walletId, createdAt: Date.now() });
      document.getElementById("anIssuedCode").textContent = code;
      document.getElementById("anIssuedBox").style.display = "block";
      App.toast("تم إصدار كرت الشحن بنجاح ✓");
    };
    document.getElementById("anCopyIssuedBtn").onclick = function () {
      var c = document.getElementById("anIssuedCode").textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(c).catch(function () {});
      }
      App.toast("تم نسخ رمز الكرت ✓");
    };
    document.getElementById("anToggleLaterBtn").onclick = function () {
      payLaterActive = !payLaterActive;
      localStorage.setItem("saree_pay_later", String(payLaterActive));
      showSubSection("later");
      App.toast(payLaterActive ? "تم تفعيل خدمة ادفع بعدين ✓" : "تم إيقاف الخدمة");
    };
    document.getElementById("anSaveCapBtn").onclick = async function () {
      var name = document.getElementById("anCapNameInp").value.trim();
      var phone = document.getElementById("anCapPhoneInp").value.trim();
      var car = document.getElementById("anCapCarInp").value.trim();
      var plate = document.getElementById("anCapPlateInp").value.trim();
      if (!name || !phone || !car) return App.toast("يرجى إكمال الاسم والهاتف والمركبة");
      var payload = { name: name, phone: phone, car: car, plate: plate, status: "active", timestamp: Date.now() };
      writeJson(CAP_KEY, payload);
      activeAccountMode = "captain";
      if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length) {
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

  function renderMainAccountCard() {
    mountAccountScreen();
    var cap = readJson(CAP_KEY);
    var cust = readJson(CUST_KEY);
    var hasCap = !!(cap && (cap.name || cap.phone || cap.car));
    var hasCust = !!(cust && (cust.name || cust.phone || cust.city || cust.lastPickup));

    var dualBox = document.getElementById("anDualSwitcher");
    var pickCapBtn = document.getElementById("anPickCaptainBtn");
    var pickCustBtn = document.getElementById("anPickCustomerBtn");
    var enterBtn = document.getElementById("anEnterActiveModeBtn");
    var metaGrid = document.getElementById("anMetaGrid");
    var actionsBox = document.getElementById("anProfileActions");
    var shortcutsBox = document.getElementById("anRoleShortcuts");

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
      document.getElementById("anAvatarIcon").textContent = "🛞";
      document.getElementById("anRoleBadge").textContent = "حساب كابتن مسجل";
      document.getElementById("anUserName").textContent = cap.name || "كابتن سريع";
      document.getElementById("anUserSub").textContent = (cap.car || "مركبة مسجلة") + (cap.phone ? " • " + cap.phone : "");
      enterBtn.style.display = "inline-block";
      enterBtn.textContent = "دخول الكابتن";
      enterBtn.onclick = function () {
        if (typeof App.openCaptainScreen === "function") App.openCaptainScreen();
      };

      metaGrid.innerHTML =
        '<div class="an-meta-box"><span>رقم الهاتف</span><strong>' + esc(cap.phone || "غير محدد") + '</strong></div>' +
        '<div class="an-meta-box"><span>المركبة</span><strong>' + esc(cap.car || "غير محدد") + '</strong></div>' +
        '<div class="an-meta-box"><span>رقم اللوحة</span><strong>' + esc(cap.plate || "غير محدد") + '</strong></div>' +
        '<div class="an-meta-box"><span>حالة الحساب</span><strong>نشط ✓</strong></div>';

      actionsBox.innerHTML =
        '<div class="an-actions-row">' +
          '<button type="button" class="an-obtn" id="anEditCapBtn">✏️ تعديل الحساب</button>' +
          '<button type="button" class="an-dbtn" id="anDeleteCapBtn">🗑️ حذف الحساب</button>' +
        '</div>' +
        '<button type="button" class="an-obtn" id="anRecreateCapBtn" style="margin-top:8px">🔄 إعادة إنشاء حساب كابتن آخر</button>';

      shortcutsBox.innerHTML =
        '<div class="an-quick-grid">' +
          '<button type="button" class="an-mini-pill" id="anCapWalletShortcut">💳 محفظة الكابتن والكرتات</button>' +
          '<button type="button" class="an-mini-pill" id="anCapBoardShortcut">🛞 لوحة الكابتن</button>' +
        '</div>';

      document.getElementById("anEditCapBtn").onclick = function () { showSubSection("capreg", cap); };
      document.getElementById("anRecreateCapBtn").onclick = function () {
        writeJson(CAP_KEY, null);
        showSubSection("capreg", null);
        App.toast("أدخل بيانات حساب الكابتن الجديد");
      };
      document.getElementById("anDeleteCapBtn").onclick = function () {
        if (!confirm("هل تريد حذف حساب الكابتن وإعادة إنشائه؟")) return;
        writeJson(CAP_KEY, null);
        activeAccountMode = hasCust ? "customer" : null;
        App.toast("تم حذف حساب الكابتن");
        renderMainAccountCard();
      };
      document.getElementById("anCapWalletShortcut").onclick = function () { showSubSection("cards"); };
      document.getElementById("anCapBoardShortcut").onclick = function () {
        if (typeof App.openCaptainScreen === "function") App.openCaptainScreen();
      };
    } else if (activeAccountMode === "customer" && hasCust) {
      document.getElementById("anAvatarIcon").textContent = "🙋";
      document.getElementById("anRoleBadge").textContent = "حساب زبون نشط";
      document.getElementById("anUserName").textContent = cust.name || "زبون تكسي سريع";
      document.getElementById("anUserSub").textContent = (cust.city || "بغداد") + (cust.phone ? " • " + cust.phone : "");
      enterBtn.style.display = "inline-block";
      enterBtn.textContent = "طلب رحلة";
      enterBtn.onclick = function () {
        ensureCustomerFromBooking();
        if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
      };

      metaGrid.innerHTML =
        '<div class="an-meta-box"><span>رقم الهاتف</span><strong>' + esc(cust.phone || "غير محدد") + '</strong></div>' +
        '<div class="an-meta-box"><span>المنطقة</span><strong>' + esc(cust.city || "بغداد") + '</strong></div>' +
        '<div class="an-meta-box"><span>ادفع بعدين</span><strong>' + (payLaterActive ? "مفعّل ✓" : "غير مفعّل") + '</strong></div>' +
        '<div class="an-meta-box"><span>معرّف الحساب</span><strong>' + esc(getUid()) + '</strong></div>';

      actionsBox.innerHTML =
        '<div class="an-actions-row">' +
          '<button type="button" class="an-obtn" id="anEditCustBtn">✏️ تعديل الزبون</button>' +
          '<button type="button" class="an-obtn" id="anCreateCapFromCustBtn">🛞 إنشاء حساب كابتن</button>' +
        '</div>';

      shortcutsBox.innerHTML =
        '<div class="an-quick-grid">' +
          '<button type="button" class="an-mini-pill" id="anCustTaxiBtn">🚖 طلب رحلة تكسي</button>' +
          '<button type="button" class="an-mini-pill" id="anCustLaterBtn">🕒 خدمة ادفع بعدين</button>' +
          '<button type="button" class="an-mini-pill" id="anCustDiscBtn">🏷️ الخصومات والقسائم</button>' +
          '<button type="button" class="an-mini-pill" id="anCustWalletBtn">💳 المحفظة والكرتات</button>' +
        '</div>';

      document.getElementById("anEditCustBtn").onclick = function () { showSubSection("custreg", cust); };
      document.getElementById("anCreateCapFromCustBtn").onclick = function () { showSubSection("capreg", null); };
      document.getElementById("anCustTaxiBtn").onclick = function () {
        ensureCustomerFromBooking();
        if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
      };
      document.getElementById("anCustLaterBtn").onclick = function () { showSubSection("later"); };
      document.getElementById("anCustDiscBtn").onclick = function () {
        if (typeof App.openDiscountsScreen === "function") App.openDiscountsScreen();
      };
      document.getElementById("anCustWalletBtn").onclick = function () { showSubSection("cards"); };
    } else {
      document.getElementById("anAvatarIcon").textContent = "👤";
      document.getElementById("anRoleBadge").textContent = "غير مسجل بعد";
      document.getElementById("anUserName").textContent = "مستخدم تكسي سريع";
      document.getElementById("anUserSub").textContent = "اختر إنشاء حساب زبون أو حساب كابتن";
      enterBtn.style.display = "none";

      metaGrid.innerHTML =
        '<div class="an-meta-box"><span>المدينة</span><strong>بغداد</strong></div>' +
        '<div class="an-meta-box"><span>معرّف الحساب</span><strong>' + esc(getUid()) + '</strong></div>';

      actionsBox.innerHTML =
        '<div class="an-actions-row">' +
          '<button type="button" class="an-obtn" id="anNewCustBtn">🙋 حساب زبون</button>' +
          '<button type="button" class="an-btn" id="anNewCapBtn">🛞 حساب كابتن</button>' +
        '</div>';

      shortcutsBox.innerHTML =
        '<div class="an-quick-grid">' +
          '<button type="button" class="an-mini-pill" id="anGuestTaxiBtn">🚖 طلب رحلة تكسي</button>' +
          '<button type="button" class="an-mini-pill" id="anGuestDiscBtn">🏷️ الخصومات والقسائم</button>' +
        '</div>';

      document.getElementById("anNewCustBtn").onclick = function () { showSubSection("custreg", null); };
      document.getElementById("anNewCapBtn").onclick = function () { showSubSection("capreg", null); };
      document.getElementById("anGuestTaxiBtn").onclick = function () {
        ensureCustomerFromBooking();
        if (typeof App.openCustomerTaxi === "function") App.openCustomerTaxi();
      };
      document.getElementById("anGuestDiscBtn").onclick = function () {
        if (typeof App.openDiscountsScreen === "function") App.openDiscountsScreen();
      };
    }

    var isCapContext = activeAccountMode === "captain" && hasCap;
    document.getElementById("anGoCardsLabel").textContent = isCapContext
      ? "💳 محفظة الكابتن وكرتات الشحن"
      : "💳 المحفظة وكرتات الرحلات";
    document.getElementById("anGoCaptainLabel").textContent = hasCap
      ? "🛞 فتح لوحة الكابتن (" + (cap.name || "مسجل") + ")"
      : "🛞 تسجيل حساب كابتن جديد";
  }

  function showSubSection(sec, editData) {
    mountAccountScreen();
    currentSubSection = sec;
    document.getElementById("anSectionMain").style.display = sec === "main" ? "block" : "none";
    document.getElementById("anSectionCards").style.display = sec === "cards" ? "block" : "none";
    document.getElementById("anSectionLater").style.display = sec === "later" ? "block" : "none";
    document.getElementById("anSectionCustReg").style.display = sec === "custreg" ? "block" : "none";
    document.getElementById("anSectionCapReg").style.display = sec === "capreg" ? "block" : "none";

    var cap = readJson(CAP_KEY);
    var isCapContext = activeAccountMode === "captain" && !!(cap && (cap.name || cap.phone || cap.car));

    var titles = {
      main: "الحساب",
      cards: isCapContext ? "محفظة الكابتن وكرتات الشحن" : "المحفظة وكرتات الرحلات",
      later: "خدمة ادفع بعدين",
      custreg: editData ? "تعديل حساب الزبون" : "إنشاء حساب زبون",
      capreg: editData ? "تعديل حساب الكابتن" : "إنشاء حساب كابتن"
    };
    document.getElementById("anTitleText").textContent = titles[sec] || "الحساب";

    document.getElementById("anWalletHeroTitle").textContent = isCapContext
      ? "محفظة الكابتن (" + (cap.name || "مسجل") + ")"
      : "الرصيد المتاح في محفظة سريع";
    document.getElementById("anRedeemCardTitle").textContent = isCapContext
      ? "🎟️ شحن محفظة الكابتن بكرت"
      : "🎟️ شحن المحفظة بكرت رحلات";
    document.getElementById("anBuyCardTitle").textContent = isCapContext
      ? "🛒 إصدار كرت شحن من رصيد الكابتن"
      : "🛒 إصدار كرت شحن من رصيدك";

    if (sec === "main") {
      renderMainAccountCard();
    } else if (sec === "custreg") {
      var c = editData || readJson(CUST_KEY) || {};
      document.getElementById("anCustNameInp").value = c.name || "";
      document.getElementById("anCustPhoneInp").value = c.phone || "";
      document.getElementById("anCustCityInp").value = c.city || "بغداد";
    } else if (sec === "capreg") {
      var k = editData || readJson(CAP_KEY) || {};
      document.getElementById("anCapNameInp").value = k.name || "";
      document.getElementById("anCapPhoneInp").value = k.phone || "";
      document.getElementById("anCapCarInp").value = k.car || "";
      document.getElementById("anCapPlateInp").value = k.plate || "";
    }

    document.getElementById("anWalletUid").textContent = "معرّف المحفظة: " + getActiveWalletDocId();
    document.getElementById("anLaterStatus").textContent = payLaterActive ? "الحالة: مفعّل ✓ (الحد المتاح 15,000 دينار)" : "الحالة: غير مفعّل";
  }

  function syncWallet() {
    if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return;
    firebase.firestore().collection("wallets").doc(getActiveWalletDocId()).onSnapshot(function (doc) {
      userWalletBalance = doc.exists ? Number(doc.data().balance || 0) : 0;
      var el = document.getElementById("anWalletBal");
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

  function isSwitchToCustomerTrigger(target) {
    if (!target || !target.closest) return false;
    var el = target.closest("button, a, div, span, li, [role='button']");
    if (!el || !el.textContent) return false;
    var txt = el.textContent.replace(/\s+/g, " ").trim();
    return txt.indexOf("العودة إلى وضع الزبون") !== -1 || txt.indexOf("العودة الى وضع الزبون") !== -1;
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (isSwitchToCustomerTrigger(t)) {
      activeAccountMode = "customer";
      ensureCustomerFromBooking();
      setTimeout(function () {
        App.returnToHomeCustomer();
      }, 120);
      return;
    }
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
