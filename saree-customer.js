window.SareeApp = window.SareeApp || {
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
    document.querySelectorAll(".saree-overlay-screen").forEach(el => el.classList.remove("active"));
    const target = document.getElementById(id);
    if (target) target.classList.add("active");
  },
  closeAllOverlays: function () {
    document.querySelectorAll(".saree-overlay-screen").forEach(el => el.classList.remove("active"));
  }
};

window.addEventListener("load", function () {
  const App = window.SareeApp;
  const RUSH_EXTRA = 500;
  const ACTIVE_KEY = "saree_active_ride";
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyBeuinPd0RcMtsnUfMLhmu1bhbNGMlkC4I",
    authDomain: "taxi-saree-d1227.firebaseapp.com",
    projectId: "taxi-saree-d1227",
    storageBucket: "taxi-saree-d1227.firebasestorage.app",
    messagingSenderId: "502855369020",
    appId: "1:502855369020:web:e541f7f0e83790526d9e39"
  };
  function getDb() {
    try {
      if (typeof firebase === "undefined" || !firebase.firestore) return null;
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(FIREBASE_CONFIG);
      return firebase.firestore(app);
    } catch (e) { console.warn("Firebase:", e); return null; }
  }

  let step = "pickup";
  let pickupLat = App.BAGHDAD_LAT, pickupLng = App.BAGHDAD_LNG;
  let pickupAddr = "بغداد، طريق شمال بغداد السياحي";
  let dropoffLat = 33.3250, dropoffLng = 44.3750;
  let dropoffAddr = "";
  let tier = "super";
  let prices = { super: 2500, saver: 2000, plus: 3000 };
  let isRush = false, payMethod = "cash";
  let fullPrices = {}, firstRidePct = 0;
  let rideOpts = { ac: true, luggage: false };
  let activeRideId = null;

  let sMap = null, pMarker = null, dMarker = null, rLine = null, pulseMarker = null;
  let progMove = false, geoTimer = null, sugTimer = null;

  // قاعدة معالم سريعة في بغداد لضمان ظهور اقتراحات فورية دائماً
  const BAGHDAD_PRESETS = [
    { name: "مول بغداد", sub: "بغداد، الحارثية", lat: 33.3112, lng: 44.3610 },
    { name: "شارع الاعظمية، ابي فراس الحمداني", sub: "بغداد، الاعظمية", lat: 33.3718, lng: 44.3615 },
    { name: "بغداد، صليخ", sub: "بغداد، صليخ", lat: 33.3852, lng: 44.3741 },
    { name: "مدينة الكاظمية المقدسة", sub: "بغداد، الكاظمية", lat: 33.3798, lng: 44.3375 },
    { name: "التاجي - طريق شمال بغداد", sub: "بغداد، التاجي", lat: 33.4285, lng: 44.2650 },
    { name: "ساحة التحرير", sub: "بغداد، الباب الشرقي", lat: 33.3278, lng: 44.4102 },
    { name: "مطار بغداد الدولي", sub: "بغداد، طريق المطار", lat: 33.2625, lng: 44.2346 },
    { name: "زيونة - شارع الربيعي", sub: "بغداد، زيونة", lat: 33.3256, lng: 44.4485 }
  ];

  /* ===== الأماكن المفضلة (المنزل، الدائرة…): تُحفظ في الجهاز وتُستعمل كانطلاق أو وصول ===== */
  const FAV_KEY = "saree_favs";
  function loadFavs() { try { const a = JSON.parse(localStorage.getItem(FAV_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
  function saveFavs(a) { try { localStorage.setItem(FAV_KEY, JSON.stringify(a.slice(0, 12))); } catch (_) {} }
  function favItems() {
    return loadFavs().map(function (f) { return { name: f.name, sub: f.addr || "مكان مفضل", lat: f.lat, lng: f.lng, icon: f.icon || "⭐", fav: true }; });
  }
  function idleItems() { return favItems(); }

  // 1. حقن تنسيقات شاشة الزبون
  const st = document.createElement("style");
  st.textContent = `
    .saree-overlay-screen {
      position: fixed; inset: 0; max-width: 480px; margin: 0 auto;
      background: #E5E7EB; z-index: 2200; display: none; flex-direction: column; overflow: hidden;
    }
    .saree-overlay-screen.active { display: flex; }
    #sareeMapDiv {
      position: absolute !important; top: 0; left: 0; right: 0; bottom: 0;
      width: 100% !important; height: 100% !important; z-index: 1; background: #DCE7DC;
    }
    .s-top-btns {
      position: absolute; top: 14px; left: 14px; right: 14px; z-index: 500;
      display: flex; justify-content: space-between; pointer-events: none;
    }
    .s-cbtn {
      pointer-events: auto; width: 44px; height: 44px; border-radius: 50%; background: #fff;
      border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 18px; font-weight: 800; cursor: pointer;
    }
    .s-gps {
      position: absolute; right: 14px; bottom: 230px; z-index: 500; width: 44px; height: 44px;
      border-radius: 50%; background: #fff; border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 20px; cursor: pointer;
    }
    .s-pin {
      position: absolute; top: 38%; left: 50%; transform: translate(-50%, -100%);
      z-index: 450; pointer-events: none; display: flex; flex-direction: column; align-items: center;
    }
    .s-pin-o { width: 30px; height: 30px; border-radius: 50%; background: #FF6B00; border: 4px solid #fff; box-shadow: 0 4px 10px rgba(255,107,0,.45); }
    .s-pin-b { width: 30px; height: 30px; border-radius: 8px; background: #0D25E8; border: 4px solid #fff; box-shadow: 0 4px 10px rgba(13,37,232,.45); }
    .s-pin-s { width: 3px; height: 14px; background: #374151; }
    .s-sheet {
      position: absolute; left: 0; right: 0; bottom: 0; z-index: 600; background: #fff;
      border-radius: 24px 24px 0 0; padding: 12px 18px 22px; box-shadow: 0 -6px 24px rgba(0,0,0,.12); max-height: 76%; overflow-y: auto;
    }
    .s-handle { width: 36px; height: 4px; background: #E5E7EB; border-radius: 99px; margin: 0 auto 12px; }
    .s-box { background: #F3F4F6; border-radius: 14px; padding: 11px 14px; display: flex; align-items: center; gap: 10px; margin-bottom: 12px; border: 1.5px solid transparent; }
    .s-box:focus-within { border-color: #0D25E8; background: #fff; }
    .s-box input { border: none; background: transparent; width: 100%; font-size: 14px; font-weight: 700; outline: none; color: #111827; }
    .s-dot-o { width: 12px; height: 12px; border-radius: 50%; border: 3px solid #FF6B00; flex-shrink: 0; }
    .s-dot-b { width: 12px; height: 12px; border-radius: 3px; border: 3px solid #0D25E8; flex-shrink: 0; }
    .s-btn { width: 100%; background: #0D25E8; color: #fff; border: none; border-radius: 14px; padding: 14px; font-size: 15px; font-weight: 800; cursor: pointer; }
    .s-obtn { width: 100%; background: #fff; color: #0D25E8; border: 1.5px solid #0D25E8; border-radius: 14px; padding: 12px; font-size: 14px; font-weight: 800; cursor: pointer; }
    .s-gbtn { width: 100%; background: #fff; color: #111827; border: 1.5px solid #D1D5DB; border-radius: 14px; padding: 12px; font-size: 14px; font-weight: 800; cursor: pointer; }
    .s-item { display: flex; align-items: center; justify-content: space-between; padding: 11px 6px; border-bottom: 1px solid #F3F4F6; cursor: pointer; transition: background .12s; }
    .s-item:hover { background: #F9FAFB; }
    .s-tier { display: flex; align-items: center; justify-content: space-between; padding: 12px; border-radius: 14px; margin-bottom: 6px; cursor: pointer; border: 1.5px solid transparent; }
    .s-tier.sel { background: #EEF2FF; border-color: #C7D2FE; }
    .s-opts { display: flex; border-top: 1px solid #F3F4F6; border-bottom: 1px solid #F3F4F6; margin: 10px 0 14px; padding: 10px 0; }
    .s-opt { flex: 1; text-align: center; font-size: 13px; font-weight: 800; color: #374151; cursor: pointer; }
    .s-opt:first-child { border-left: 1px solid #E5E7EB; }
    .s-pulse { width: 100px; height: 100px; border-radius: 50%; background: rgba(13,37,232,.18); border: 2px solid #0D25E8; animation: sp 1.6s infinite; }
    @keyframes sp { 0% { transform: scale(.6); opacity: .9; } 100% { transform: scale(1.7); opacity: 0; } }
    .s-mod { position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 3500; display: none; align-items: flex-end; justify-content: center; }
    .s-mod.open { display: flex; }
    .s-mcard { background: #fff; width: 100%; max-width: 480px; border-radius: 24px 24px 0 0; padding: 20px; max-height: 88vh; overflow-y: auto; }

    #toast { z-index: 99999 !important; }
    .s-capcard { background: #ECFDF5; border: 1.5px solid #6EE7B7; border-radius: 16px; padding: 12px; margin-bottom: 10px; text-align: right; }
    .s-eta { display: flex; align-items: center; justify-content: space-between; background: #fff; border: 1.5px solid #FDBA74; border-radius: 12px; padding: 9px 12px; margin: 8px 0 10px; }
    .s-eta-main { font-size: 15px; font-weight: 900; color: #111827; }
    .s-eta-main b { color: #EA580C; font-size: 20px; }
    .s-eta-sub { font-size: 11px; font-weight: 800; color: #6B7280; }
    .s-cap-row { display: flex; align-items: center; gap: 10px; }
    .s-cap-av { width: 58px; height: 58px; border-radius: 50%; background: #E5E7EB; border: 2.5px solid #fff; box-shadow: 0 2px 8px rgba(0,0,0,.18); display: flex; align-items: center; justify-content: center; font-size: 28px; overflow: hidden; flex-shrink: 0; }
    .s-cap-av img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .s-cap-info { flex: 1; min-width: 0; }
    .s-cap-act { display: flex; gap: 8px; flex-shrink: 0; }
    .s-cap-ibtn { position: relative; width: 44px; height: 44px; border-radius: 50%; border: none; display: flex; align-items: center; justify-content: center; font-size: 20px; cursor: pointer; text-decoration: none; box-shadow: 0 3px 10px rgba(0,0,0,.15); }
    .s-cap-ibtn.chat { background: #0D25E8; color: #fff; }
    .s-cap-ibtn.call { background: #059669; color: #fff; }
    .s-cap-dot { position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; border-radius: 99px; background: #EF4444; color: #fff; font-size: 10px; font-weight: 900; display: none; align-items: center; justify-content: center; padding: 0 4px; font-style: normal; border: 2px solid #fff; }
    .s-car-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .s-chip { background: #fff; border: 1px solid #D1D5DB; border-radius: 10px; padding: 5px 10px; font-size: 12px; font-weight: 800; color: #1F2937; display: inline-flex; align-items: center; gap: 6px; }
    .s-chip .sw { width: 14px; height: 14px; border-radius: 50%; border: 1px solid #9CA3AF; display: inline-block; }
    .s-plate { background: #fff; border: 2px solid #111827; border-radius: 8px; padding: 3px 12px; font-size: 14px; font-weight: 900; letter-spacing: 2px; color: #111827; direction: ltr; }
    .s-car-pin { width: 40px; height: 40px; border-radius: 50%; background: #fff; border: 3px solid #FF6B00; box-shadow: 0 4px 12px rgba(255,107,0,.5); display: flex; align-items: center; justify-content: center; font-size: 22px; }
    .s-reason { display: flex; align-items: center; gap: 10px; padding: 12px; border: 1.5px solid #E5E7EB; border-radius: 12px; margin-bottom: 8px; cursor: pointer; font-size: 14px; font-weight: 800; color: #1F2937; }
    .s-reason .rd { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #9CA3AF; flex-shrink: 0; }
    .s-reason.sel { border-color: #DC2626; background: #FEF2F2; }
    .s-reason.sel .rd { border-color: #DC2626; background: radial-gradient(#DC2626 45%, transparent 50%); }
    .s-danger { width: 100%; background: #DC2626; color: #fff; border: none; border-radius: 14px; padding: 14px; font-size: 15px; font-weight: 800; cursor: pointer; }
    .s-danger:disabled { background: #FCA5A5; cursor: not-allowed; }
    .s-chat-msgs { height: 260px; overflow-y: auto; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
    .s-bub { max-width: 78%; padding: 7px 11px; border-radius: 14px; font-size: 13px; font-weight: 700; line-height: 1.5; word-break: break-word; }
    .s-bub.me { align-self: flex-start; background: #0D25E8; color: #fff; border-bottom-right-radius: 4px; }
    .s-bub.cap { align-self: flex-end; background: #fff; color: #111827; border: 1px solid #E5E7EB; border-bottom-left-radius: 4px; }
    .s-qr { display: flex; gap: 6px; overflow-x: auto; padding: 8px 0; }
    .s-qr button { flex: none; border: 1px solid #C7D2FE; background: #EEF2FF; color: #3730A3; border-radius: 99px; padding: 6px 12px; font-size: 12px; font-weight: 800; cursor: pointer; white-space: nowrap; }
  `;
  document.head.appendChild(st);

  // 2. بناء شاشة الزبون التفاعلية
  const view = document.createElement("div");
  view.id = "sareeCustomerScreen";
  view.className = "saree-overlay-screen";
  view.innerHTML = `
    <div id="sareeMapDiv"></div>
    <div class="s-top-btns">
      <button type="button" class="s-cbtn" id="sAccBtn" title="الحساب">👤</button>
      <button type="button" class="s-cbtn" id="sBackBtn" title="رجوع">🏠</button>
    </div>
    <div class="s-pin" id="sCenterPin"><div class="s-pin-o" id="sPinHead"></div><div class="s-pin-s"></div></div>
    <button type="button" class="s-gps" id="sGpsBtn" title="موقعي الحالي">🎯</button>

    <div class="s-sheet" id="sSheet">
      <div class="s-handle"></div>
      <div id="sStepPickup">
        <div class="s-box"><span class="s-dot-o"></span><input id="sPickupInp" value="${pickupAddr}" placeholder="من أين؟ حرك الخريطة أو ابحث"/><span>🔍</span></div>
        <button type="button" class="s-btn" id="sConfirmPickup">تأكيد نقطة الانطلاق</button>
      </div>

      <div id="sStepDropoff" style="display:none">
        <div class="s-box">
          <span class="s-dot-b"></span>
          <input id="sDropoffInp" placeholder="إلى أين؟ اكتب اسم المكان أو الجامعة..." autocomplete="off"/>
          <span id="sClearDropBtn" style="color:#9CA3AF;cursor:pointer;font-size:15px;display:none">✕</span>
          <span style="color:#6B7280">🔍</span>
        </div>
        <div id="sSugStatus" style="font-size:11px;color:#0D25E8;font-weight:800;margin-bottom:6px;display:none"></div>
        <div id="sSugList"></div>
        <div class="s-item" id="sPickByPin" style="border:none;margin-top:4px"><strong style="font-size:13px;color:#0D25E8">📍 تحديد الوجهة على الخريطة بالدبوس</strong><span style="color:#0D25E8;font-weight:900">+</span></div>
        <div class="s-item" id="sAddFav" style="border:none"><strong style="font-size:13px;color:#B45309">⭐ إضافة مكان مفضل (المنزل، الدائرة…)</strong><span style="color:#B45309;font-weight:900">+</span></div>
      </div>

      <div id="sStepPin" style="display:none">
        <div class="s-box"><span class="s-dot-b"></span><input id="sPinText" readonly value="حرك الخريطة لتحديد الوجهة"/></div>
        <button type="button" class="s-btn" id="sConfirmPin">تأكيد نقطة الوصول</button>
      </div>

      <div id="sStepTiers" style="display:none">
        <div class="s-tier sel" data-t="super"><strong id="spSuper">2,500 دينار</strong><div style="display:flex;align-items:center;gap:10px"><div style="text-align:right"><strong style="font-size:14px;display:block">سوبر</strong><span style="font-size:11px;color:#6B7280">الخيار الأفضل</span></div><span style="font-size:30px">🚙</span></div></div>
        <div class="s-tier" data-t="saver"><strong id="spSaver">2,000 دينار</strong><div style="display:flex;align-items:center;gap:10px"><div style="text-align:right"><strong style="font-size:14px;display:block">توفير</strong><span style="font-size:11px;color:#6B7280">التكسي الأوفر</span></div><span style="font-size:30px">🚕</span></div></div>
        <div class="s-tier" data-t="plus"><strong id="spPlus">3,000 دينار</strong><div style="display:flex;align-items:center;gap:10px"><div style="text-align:right"><strong style="font-size:14px;display:block">بلس</strong><span style="font-size:11px;color:#6B7280">سيارات أحدث</span></div><span style="font-size:30px">🚘</span></div></div>
        <div class="s-opts"><div class="s-opt" id="sOpenPromo">🏷️ قسيمة</div><div class="s-opt" id="sOpenOpts">☰ خيارات الرحلة</div></div>
        <button type="button" class="s-btn" id="sOrderBtn">طلب سوبر</button>
      </div>

      <div id="sStepSearch" style="display:none">
        <div id="sRushBanner" style="background:linear-gradient(135deg,#0D25E8,#1D4ED8);border-radius:16px;padding:12px;color:#fff;text-align:center;margin-bottom:10px">
          <div style="font-size:13px;font-weight:800">تريد طلبك ميتأخر؟</div>
          <span style="background:#FACC15;color:#111827;padding:2px 14px;border-radius:99px;font-size:12px;font-weight:900;display:inline-block;margin-top:4px">اطلب سوبر</span>
        </div>
        <h3 id="sSearchTitle" style="text-align:center;font-size:17px;font-weight:900;margin:8px 0 12px">البحث عن أقرب سائق سوبر</h3>
        <div id="sCapBox" class="s-capcard" style="display:none">
          <div style="font-size:12px;color:#065F46;font-weight:800">✓ تم قبول طلبك</div>
          <div class="s-eta">
            <div class="s-eta-main"><span id="sEtaLead">يصل خلال</span> <b id="sEtaMin">--</b> <span id="sEtaUnit">دقيقة</span></div>
            <div class="s-eta-sub">🟠 <span id="sEtaKm">--</span></div>
          </div>
          <div class="s-cap-row">
            <div class="s-cap-av" id="sCapAvatar">👤</div>
            <div class="s-cap-info">
              <strong id="sCapName" style="display:block;font-size:15px;color:#111827"></strong>
              <span id="sCapCar" style="font-size:12px;color:#374151;font-weight:700"></span>
              <span id="sCapPhone" dir="ltr" style="display:block;font-size:12px;color:#374151;font-weight:700;text-align:right"></span>
            </div>
            <div class="s-cap-act">
              <button type="button" class="s-cap-ibtn chat" id="sCapChat" title="مراسلة الكابتن">💬<i class="s-cap-dot" id="sChatDot">0</i></button>
              <a class="s-cap-ibtn call" id="sCapCall" href="#" title="اتصال بالكابتن">📞</a>
            </div>
          </div>
          <div class="s-car-chips">
            <span class="s-chip" id="sCapColorChip" style="display:none"><i class="sw" id="sCapSwatch"></i><span id="sCapColor"></span></span>
            <span class="s-plate" id="sCapPlate" style="display:none"></span>
          </div>
        </div>
        <button type="button" class="s-obtn" id="sRushBtn">انا مستعجل كثيرا (+500 دينار)</button>
        <div style="margin-top:14px;border-top:1px solid #F3F4F6;padding-top:12px;font-size:13px;font-weight:700">
          <strong style="display:block;margin-bottom:8px">مواصفات الرحلة</strong>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span class="s-dot-o"></span><span id="sSumFrom"></span></div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span class="s-dot-b"></span><span id="sSumTo"></span></div>
          <div>💵 <strong id="sSumFare"></strong> <span id="sRushTag" style="display:none;background:#FEF3C7;color:#B45309;padding:2px 8px;border-radius:99px;font-size:11px">مستعجل ⚡</span></div>
        </div>
        <p style="text-align:center;font-size:11px;color:#6B7280;margin:10px 0 0">لا يُسمح باستخدام خدمات سريع للأشخاص دون سن الـ 18 إلا بحضور شخص بالغ.</p>
        <button type="button" class="s-gbtn" id="sCancelBtn" style="margin-top:12px">إلغاء الطلب</button>
      </div>
    </div>

    <div class="s-mod" id="sOptsMod"><div class="s-mcard">
      <div style="display:flex;justify-content:space-between;margin-bottom:12px"><strong>خيارات الرحلة في سريع</strong><button type="button" id="sCloseOpts" style="border:none;background:none;font-size:18px">✕</button></div>
      <div class="s-item"><span>💳 الدفع</span><select id="sPaySel" style="padding:6px;border-radius:8px;font-weight:800"><option value="cash">نقداً</option><option value="wallet">المحفظة</option></select></div>
      <div class="s-item"><span>❄️ مكيف هواء</span><input type="checkbox" id="sAcChk" checked></div>
      <div class="s-item" style="border:none"><span>🧳 حقائب إضافية</span><input type="checkbox" id="sLugChk"></div>
      <button type="button" class="s-btn" id="sSaveOpts" style="margin-top:10px">حفظ</button>
    </div></div>

    <div class="s-mod" id="sPromoMod"><div class="s-mcard">
      <div style="display:flex;justify-content:space-between;margin-bottom:12px"><strong>قسيمة خصم سريع</strong><button type="button" id="sClosePromo" style="border:none;background:none;font-size:18px">✕</button></div>
      <div class="s-box"><input id="sPromoInp" placeholder="أدخل SAREE20 أو BAGHDAD20"></div>
      <button type="button" class="s-btn" id="sApplyPromo">تطبيق الخصم (-500 دينار)</button>
    </div></div>

    <div class="s-mod" id="sCancelMod"><div class="s-mcard">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><strong style="font-size:16px">لماذا تريد إلغاء الطلب؟</strong><button type="button" id="sCloseCancel" style="border:none;background:none;font-size:18px">✕</button></div>
      <p style="font-size:12px;color:#6B7280;margin:0 0 12px;font-weight:700">اختر سبباً ليساعدنا على تحسين الخدمة</p>
      <div id="sReasonList"></div>
      <textarea id="sReasonNote" rows="2" maxlength="200" placeholder="اكتب السبب (اختياري)..." style="display:none;width:100%;box-sizing:border-box;border:1.5px solid #E5E7EB;border-radius:12px;padding:10px;font-size:13px;font-weight:700;font-family:inherit;outline:none;margin-bottom:8px;resize:none"></textarea>
      <button type="button" class="s-danger" id="sConfirmCancel" disabled>تأكيد إلغاء الطلب</button>
      <button type="button" class="s-gbtn" id="sKeepRide" style="margin-top:8px">تراجع، أكمل الطلب</button>
    </div></div>

    <div class="s-mod" id="sFavMod"><div class="s-mcard">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong style="font-size:16px">⭐ أماكني المفضلة</strong><button type="button" id="sCloseFav" style="border:none;background:#F3F4F6;border-radius:10px;padding:6px 12px;font-weight:800;cursor:pointer">إغلاق</button></div>
      <p style="font-size:12px;color:#6B7280;margin:0 0 10px;font-weight:700">كن في المكان الذي تريد حفظه واضغط «حفظ موقعي الحالي»، أو حرّك الخريطة إليه واحفظه.</p>
      <div class="s-qr" id="sFavIcons"><button type="button" data-n="المنزل" data-i="🏠">🏠 المنزل</button><button type="button" data-n="الدائرة" data-i="🏢">🏢 الدائرة</button><button type="button" data-n="الجامعة" data-i="🎓">🎓 الجامعة</button><button type="button" data-n="العمل" data-i="💼">💼 العمل</button></div>
      <input id="sFavName" maxlength="30" placeholder="اسم المكان (مثال: بيت أهلي)" autocomplete="off" style="width:100%;box-sizing:border-box;border:1.5px solid #D1D5DB;border-radius:12px;padding:11px 12px;font-size:14px;font-weight:700;outline:none;margin:6px 0 10px">
      <button type="button" class="s-btn" id="sFavHere">📍 حفظ موقعي الحالي</button>
      <button type="button" class="s-gbtn" id="sFavMap" style="margin-top:8px">🗺️ حفظ مركز الخريطة</button>
      <div id="sFavList" style="margin-top:12px"></div>
    </div></div>

    <div class="s-mod" id="sChatMod"><div class="s-mcard">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><strong id="sChatTitle" style="font-size:15px">مراسلة الكابتن</strong><button type="button" id="sCloseChat" style="border:none;background:none;font-size:18px">✕</button></div>
      <div class="s-chat-msgs" id="sChatMsgs"></div>
      <div class="s-qr" id="sChatQuick">
        <button type="button">أنا بانتظارك</button><button type="button">وين وصلت؟</button><button type="button">أنا عند نقطة الانطلاق</button><button type="button">رجاءً اتصل بي</button>
      </div>
      <div style="display:flex;gap:8px">
        <input id="sChatInp" maxlength="500" placeholder="اكتب رسالتك..." autocomplete="off" style="flex:1;border:1.5px solid #D1D5DB;border-radius:12px;padding:10px 12px;font-size:14px;font-weight:700;outline:none">
        <button type="button" class="s-btn" id="sChatSend" style="width:auto;padding:0 18px">إرسال</button>
      </div>
    </div></div>
  `;
  document.body.appendChild(view);

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function renderSuggestions(items, listEl) {
    listEl = listEl || document.getElementById("sSugList");
    if (!listEl) return;
    listEl._items = items;
    listEl.innerHTML = items.map(function (it, i) {
      return '<div class="s-item" data-i="' + i + '">' +
        '<div style="min-width:0"><strong style="font-size:13px;color:#111827;display:block">' + escHtml(it.name) + '</strong>' +
        '<span style="font-size:11px;color:#6B7280">' + escHtml(it.subLabel || it.sub || "بغداد، العراق") + '</span></div>' +
        '<span style="font-size:20px">' + (it.icon || "📍") + '</span></div>';
    }).join("");
  }

  function initMap() {
    if (typeof L === "undefined") return;
    if (!sMap) {
      sMap = L.map("sareeMapDiv", { zoomControl: false }).setView(new Array(pickupLat, pickupLng), 15);
      // خريطة OpenStreetMap (مجانية دون مفتاح). التجميل يتم بالتنسيق (CSS) فقط
      // الأولوية: OpenFreeMap (متجهات مجانية بلا مفتاح وبلا حدود، تسمح بالاستخدام التجاري).
      // البدائل: Geoapify (إن وُجد مفتاح) ثم OpenStreetMap العامة
      const gKey = geoKey();
      const rasterLayer = function () {
        const useG = gKey && !geoDown;
        return useG
          ? L.tileLayer("https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=" + gKey, {
              attribution: 'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a> | © OpenStreetMap contributors', maxZoom: 19 })
          : L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 });
      };
      const hasWebGL = (function () { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (_) { return false; } })();
      let osmLayer = null;
      if (hasWebGL && window.maplibregl && L.maplibreGL) {
        try {
          osmLayer = L.maplibreGL({
            style: "https://tiles.openfreemap.org/styles/liberty",
            attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
          });
          // إن لم يُحمَّل التنسيق خلال 10 ثوانٍ نرجع للخريطة النقطية
          setTimeout(function () {
            try {
              const gl = osmLayer && osmLayer.getMaplibreMap && osmLayer.getMaplibreMap();
              if (gl && !gl.isStyleLoaded()) { sMap.removeLayer(osmLayer); osmLayer = rasterLayer(); osmLayer.addTo(sMap); }
            } catch (_) {}
          }, 10000);
        } catch (_) { osmLayer = null; }
      }
      if (!osmLayer) {
        osmLayer = rasterLayer();
        let tileFallbackUsed = false, tileErrs = 0;
        osmLayer.on("tileerror", function () {
          if (tileFallbackUsed || ++tileErrs < 8) return;
          tileFallbackUsed = true; if (gKey) geoDown = true;
          sMap.removeLayer(osmLayer);
          L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(sMap);
        });
      }
      osmLayer.addTo(sMap);
      // تسميات عربية أولاً (بدل عربي + إنجليزي معاً) على خريطة OpenFreeMap
      try {
        const gl = osmLayer.getMaplibreMap && osmLayer.getMaplibreMap();
        if (gl) {
          const arLabels = function () {
            try {
              gl.getStyle().layers.forEach(function (l) {
                if (l.type !== "symbol" || !l.layout || !l.layout["text-field"]) return;
                const s = JSON.stringify(l.layout["text-field"]);
                if (s.indexOf("name") < 0 || s.indexOf('"ref"') >= 0) return;
                gl.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:ar"], ["get", "name"]]);
              });
            } catch (_) {}
          };
          if (gl.isStyleLoaded()) arLabels(); else gl.once("load", arLabels);
        }
      } catch (_) {}

      sMap.on("moveend", () => {
        if (progMove) return;
        const c = sMap.getCenter();
        if (step === "pickup") {
          pickupLat = Number(c.lat.toFixed(6));
          pickupLng = Number(c.lng.toFixed(6));
          revGeo(pickupLat, pickupLng, a => { pickupAddr = a; document.getElementById("sPickupInp").value = a; });
        } else if (step === "pin") {
          dropoffLat = Number(c.lat.toFixed(6));
          dropoffLng = Number(c.lng.toFixed(6));
          revGeo(dropoffLat, dropoffLng, a => { dropoffAddr = a; document.getElementById("sPinText").value = a; });
        }
      });
    }
    setTimeout(() => sMap.invalidateSize(), 100);
    setTimeout(() => sMap.invalidateSize(), 400);
  }

  /* ===== مزوّد الخرائط: Geoapify (باقة مجانية تسمح بالاستخدام التجاري مع ذكر المصدر) ===== */
  /* المفتاح يوضع في index.html (window.SAREE_MAPS). بدون مفتاح أو عند نفاد الحصة يرجع التطبيق للخوادم العامة تلقائياً */
  var geoDown = false;
  var revCache = new Map();
  function geoKey() { return (window.SAREE_MAPS && window.SAREE_MAPS.geoapifyKey) || ""; }
  var geoStat = { ok: 0, fail: 0, last: "" };
  async function gFetch(url, signal) {
    let r;
    try { r = await fetch(url, { signal: signal }); } catch (e) { geoStat.fail++; geoStat.last = "شبكة: " + (e && e.message); throw e; }
    if (r.status === 401 || r.status === 402 || r.status === 403 || r.status === 429) { geoDown = true; geoStat.fail++; geoStat.last = "HTTP " + r.status; throw new Error("geoapify " + r.status); }
    if (!r.ok) { geoStat.fail++; geoStat.last = "HTTP " + r.status; throw new Error("geoapify " + r.status); }
    geoStat.ok++; geoStat.last = "HTTP 200";
    return r.json();
  }
  App.geoStatus = function () { return { key: !!geoKey(), down: geoDown, ok: geoStat.ok, fail: geoStat.fail, last: geoStat.last }; };
  async function geoapifySearch(q, ref, signal, key) {
    const url = "https://api.geoapify.com/v1/geocode/autocomplete?text=" + encodeURIComponent(q) + "&lang=ar&limit=8&filter=countrycode:iq&bias=proximity:" + ref[1] + "," + ref[0] + "&format=json&apiKey=" + key;
    const d = await gFetch(url, signal);
    return (d.results || []).map(function (r) {
      const name = r.name || r.address_line1;
      if (!name || r.lat == null || r.lon == null) return null;
      return { name: name, sub: r.address_line2 || [r.suburb, r.city].filter(Boolean).join("، ") || "العراق", lat: Number(r.lat), lng: Number(r.lon), icon: iconFor(r.category || "", r.result_type || "") };
    }).filter(Boolean);
  }

  function revGeo(lat, lng, cb) {
    clearTimeout(geoTimer);
    geoTimer = setTimeout(async () => {
      try {
        const gk = geoKey();
        if (gk && !geoDown) {
          const ck = Number(lat).toFixed(4) + "," + Number(lng).toFixed(4);
          if (revCache.has(ck)) { cb(revCache.get(ck)); return; }
          try {
            const gd = await gFetch("https://api.geoapify.com/v1/geocode/reverse?lat=" + lat + "&lon=" + lng + "&lang=ar&format=json&apiKey=" + gk);
            const x = gd.results && gd.results[0];
            if (x) {
              const road = x.street || x.name || x.address_line1 || "طريق بغداد";
              const area = x.suburb || x.district || x.city_district || "";
              const txt = "بغداد، " + (area && area !== road ? area + " - " + road : road);
              revCache.set(ck, txt); cb(txt); return;
            }
          } catch (_) {}
        }
        const url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=ar&lat=" + lat + "&lon=" + lng;
        const r = await fetch(url);
        const d = await r.json();
        const a = (d && d.address) || {};
        const road = a.road || a.pedestrian || a.neighbourhood || a.suburb || (d && d.name) || "طريق بغداد";
        const area = a.suburb || a.city_district || a.neighbourhood || "";
        cb("بغداد، " + (area && area !== road ? area + " - " + road : road));
      } catch (_) {
        cb("بغداد (" + lat.toFixed(4) + ", " + lng.toFixed(4) + ")");
      }
    }, 350);
  }

  function calcFares() {
    const R = 6371, rad = x => x * Math.PI / 180;
    const dLat = rad(dropoffLat - pickupLat), dLon = rad(dropoffLng - pickupLng);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(pickupLat)) * Math.cos(rad(dropoffLat)) * Math.sin(dLon / 2) ** 2;
    const km = Math.max(1, 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    const base = Math.max(2000, Math.round((1500 + km * 450) / 250) * 250);
    // خصم أول رحلة: 30% (يُقرَّب لأقرب 250 دينار). كودات الخصم اليدوية متوقفة.
    const pct = App.firstRideEligible ? 0.30 : 0;
    fullPrices = { saver: Math.max(1500, base), super: Math.max(2000, base + 500), plus: Math.max(2500, base + 1000) };
    prices = {};
    Object.keys(fullPrices).forEach(function (k) {
      prices[k] = pct ? Math.max(1000, Math.round(fullPrices[k] * (1 - pct) / 250) * 250) : fullPrices[k];
    });
    firstRidePct = pct;
    try {
      let bd = document.getElementById("sFirstBadge");
      const host = document.querySelector(".s-tier") && document.querySelector(".s-tier").parentNode;
      if (pct && host) {
        if (!bd) { bd = document.createElement("div"); bd.id = "sFirstBadge"; bd.style.cssText = "background:#ECFDF5;border:1.5px solid #6EE7B7;color:#047857;border-radius:12px;padding:8px 12px;margin:0 0 8px;font-size:12px;font-weight:900;text-align:center"; host.parentNode.insertBefore(bd, host); }
        bd.textContent = "🎉 خصم 30% على أول رحلة لك — الأسعار أدناه بعد الخصم";
      } else if (bd) bd.remove();
    } catch (_) {}
    document.getElementById("spSuper").textContent = App.fmtDinar(prices.super);
    document.getElementById("spSaver").textContent = App.fmtDinar(prices.saver);
    document.getElementById("spPlus").textContent = App.fmtDinar(prices.plus);
    updateTierUI();
  }

  function updateTierUI() {
    document.querySelectorAll(".s-tier").forEach(el => el.classList.toggle("sel", el.dataset.t === tier));
    const names = { super: "سوبر", saver: "توفير", plus: "بلس" };
    document.getElementById("sOrderBtn").textContent = "طلب " + names[tier];
  }

  function drawRoute(pulse) {
    if (!sMap) return;
    new Array(pMarker, dMarker, rLine, pulseMarker).forEach(l => l && sMap.removeLayer(l));
    const p1 = new Array(pickupLat, pickupLng);
    const p2 = new Array(dropoffLat, dropoffLng);
    pMarker = L.marker(p1).addTo(sMap).bindPopup("الانطلاق");
    dMarker = L.marker(p2).addTo(sMap).bindPopup("الوصول");
    // بعد قبول الكابتن: نعرض سيارته ومساره البرتقالي نحو الزبون بدل خط الرحلة الأزرق
    if (activeRideId && rideStatus !== "pending") {
      refreshCaptainOnMap();
      if (capLatLng) fitToCaptain();
      else { progMove = true; sMap.setView(p1, 15); setTimeout(() => { progMove = false; sMap.invalidateSize(); }, 350); }
      return;
    }
    if (pulse) {
      pulseMarker = L.marker(p1, {
        icon: L.divIcon({ className: "", html: '<div class="s-pulse"></div>', iconSize: new Array(100, 100), iconAnchor: new Array(50, 50) })
      }).addTo(sMap);
    }
    rLine = L.polyline(new Array(p1, p2), { color: "#0D25E8", weight: 4 }).addTo(sMap);
    progMove = true;
    sMap.fitBounds(L.latLngBounds(new Array(p1, p2)), { padding: new Array(60, 60), maxZoom: 15 });
    setTimeout(() => { progMove = false; sMap.invalidateSize(); }, 350);
  }

  function setStep(s) {
    step = s;
    new Array("sStepPickup", "sStepDropoff", "sStepPin", "sStepTiers", "sStepSearch").forEach(id => document.getElementById(id).style.display = "none");
    const pin = document.getElementById("sCenterPin"), head = document.getElementById("sPinHead"), gps = document.getElementById("sGpsBtn");
    if (s === "pickup") {
      new Array(pMarker, dMarker, rLine, pulseMarker).forEach(l => l && sMap && sMap.removeLayer(l));
      document.getElementById("sStepPickup").style.display = "block"; pin.style.display = "flex"; head.className = "s-pin-o"; gps.style.display = "block";
      try { if (!document.getElementById("sPickupInp").value.trim()) renderSuggestions(idleItems(), pickList); } catch (_) {}
    } else if (s === "dropoff") {
      new Array(pMarker, dMarker, rLine, pulseMarker).forEach(l => l && sMap && sMap.removeLayer(l));
      if (sMap) {
        pMarker = L.marker(new Array(pickupLat, pickupLng)).addTo(sMap).bindPopup("نقطة الانطلاق");
        sMap.setView(new Array(pickupLat, pickupLng), 14);
      }
      document.getElementById("sStepDropoff").style.display = "block";
      pin.style.display = "none";
      gps.style.display = "none";
      renderSuggestions(idleItems());
      setTimeout(() => document.getElementById("sDropoffInp")?.focus(), 150);
    } else if (s === "pin") {
      document.getElementById("sStepPin").style.display = "block"; pin.style.display = "flex"; head.className = "s-pin-b"; gps.style.display = "block";
    } else if (s === "tiers") {
      document.getElementById("sStepTiers").style.display = "block"; pin.style.display = "none"; gps.style.display = "none"; calcFares(); drawRoute(false);
    } else if (s === "searching") {
      document.getElementById("sStepSearch").style.display = "block"; pin.style.display = "none"; gps.style.display = "none"; drawRoute(!(activeRideId && rideStatus !== "pending"));
    }
    if (sMap) setTimeout(() => sMap.invalidateSize(), 120);
  }

  App.openCustomerTaxi = function () {
    App.openOverlay("sareeCustomerScreen");
    initMap();
    // إن وُجد طلب جارٍ نعيد عرضه بدل البدء من جديد
    if (activeRideId) {
      fillSearchSummary();
      setStep("searching");
      if (!rideUnsub) attachRideListener(activeRideId);
    } else {
      setStep("pickup");
    }
  };

  document.addEventListener("click", function (e) {
    if (e.target.closest("#patchTaxiBtn, #bannerOrderTaxiBtn")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      App.openCustomerTaxi();
    }
  }, true);

  document.getElementById("sGpsBtn").onclick = () => {
    if (!navigator.geolocation) return App.toast("GPS غير مدعوم");
    App.toast("جاري تحديد موقعك...");
    navigator.geolocation.getCurrentPosition(pos => {
      const lat = Number(pos.coords.latitude.toFixed(6)), lng = Number(pos.coords.longitude.toFixed(6));
      progMove = true; sMap.setView(new Array(lat, lng), 16); setTimeout(() => { progMove = false; }, 300);
      if (step === "pickup") { pickupLat = lat; pickupLng = lng; revGeo(lat, lng, a => { pickupAddr = a; document.getElementById("sPickupInp").value = a; }); }
      else if (step === "pin") { dropoffLat = lat; dropoffLng = lng; revGeo(lat, lng, a => { dropoffAddr = a; document.getElementById("sPinText").value = a; }); }
    }, () => App.toast("تأكد من تفعيل GPS"));
  };

  document.getElementById("sConfirmPickup").onclick = () => {
    pickupAddr = document.getElementById("sPickupInp").value.trim() || pickupAddr;
    setStep("dropoff");
  };

  /* =====================================================================
     محرك البحث الذكي عن الأماكن
     يدعم: اسم مكان / نوع مكان (مستشفى، جامعة، مطعم...) / الأقرب إليك
     المصادر: قائمة معالم بغداد + Overpass (أماكن قريبة) + Photon + Nominatim
     ===================================================================== */
  const IRAQ_BBOX = "38.79,29.06,48.57,37.38"; // minLon,minLat,maxLon,maxLat
  const OVERPASS_URLS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
  const opCache = new Map();

  /*PURE_START*/
  const PLACE_CATS = [
    { label: "مستشفى", icon: "🏥", keys: ["مستشفى", "مستشفيات", "مشفى", "طوارئ"], q: ['"amenity"="hospital"'] },
    { label: "عيادة", icon: "🩺", keys: ["عيادة", "عيادات", "طبيب", "دكتور", "مستوصف", "مركز صحي"], q: ['"amenity"="clinic"', '"amenity"="doctors"'] },
    { label: "صيدلية", icon: "💊", keys: ["صيدلية", "صيدليات"], q: ['"amenity"="pharmacy"'] },
    { label: "جامعة", icon: "🎓", keys: ["جامعة", "جامعات", "كلية", "كليات", "معهد"], q: ['"amenity"="university"', '"amenity"="college"'] },
    { label: "مدرسة", icon: "🏫", keys: ["مدرسة", "مدارس", "ثانوية", "اعدادية", "ابتدائية", "روضة"], q: ['"amenity"="school"', '"amenity"="kindergarten"'] },
    { label: "مطعم", icon: "🍽️", keys: ["مطعم", "مطاعم", "اكل", "وجبات", "برجر", "شاورما"], q: ['"amenity"="restaurant"', '"amenity"="fast_food"'] },
    { label: "كافيه", icon: "☕", keys: ["كافيه", "كافي", "كوفي", "مقهى", "قهوة", "كافتريا"], q: ['"amenity"="cafe"'] },
    { label: "مول", icon: "🛍️", keys: ["مول", "مولات", "مجمع", "مجمع تجاري", "تسوق", "سوبرماركت", "ماركت"], q: ['"shop"="mall"', '"shop"="supermarket"'] },
    { label: "سوق", icon: "🏪", keys: ["سوق", "اسواق"], q: ['"amenity"="marketplace"'] },
    { label: "فندق", icon: "🏨", keys: ["فندق", "فنادق", "نزل"], q: ['"tourism"="hotel"'] },
    { label: "بنك", icon: "🏦", keys: ["بنك", "بنوك", "مصرف", "مصارف", "صراف"], q: ['"amenity"="bank"'] },
    { label: "مطار", icon: "✈️", keys: ["مطار"], q: ['"aeroway"="aerodrome"'] },
    { label: "محطة وقود", icon: "⛽", keys: ["محطة وقود", "وقود", "بنزين", "كازية"], q: ['"amenity"="fuel"'] },
    { label: "مسجد", icon: "🕌", keys: ["مسجد", "جامع", "حسينية", "كنيسة", "مرقد", "حرم"], q: ['"amenity"="place_of_worship"'] },
    { label: "حديقة", icon: "🌳", keys: ["حديقة", "حدائق", "متنزه", "منتزه", "بارك"], q: ['"leisure"="park"'] },
    { label: "ملعب", icon: "🏟️", keys: ["ملعب", "ملاعب", "نادي", "رياضي"], q: ['"leisure"="stadium"', '"leisure"="sports_centre"'] },
    { label: "كراج", icon: "🚌", keys: ["كراج", "محطة", "باص", "قطار", "نقل"], q: ['"amenity"="bus_station"', '"railway"="station"'] },
    { label: "شرطة", icon: "👮", keys: ["شرطة", "مركز شرطة", "مرور"], q: ['"amenity"="police"'] },
    { label: "دائرة", icon: "🏛️", keys: ["دائرة", "مديرية", "وزارة", "بلدية", "جوازات", "احوال"], q: ['"amenity"="townhall"', '"office"="government"'] }
  ];

  function normAr(s) {
    return String(s || "").toLowerCase()
      .replace(/[\u064B-\u065F\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/\s+/g, " ").trim();
  }

  // يتعرف على نوع المكان من النص. rest = بقية النص بعد كلمة النوع (اسم مكان محدد)
  function detectCategory(nq) {
    if (!nq) return null;
    let i, j, nk;
    for (i = 0; i < PLACE_CATS.length; i++)
      for (j = 0; j < PLACE_CATS[i].keys.length; j++)
        if (normAr(PLACE_CATS[i].keys[j]) === nq) return { cat: PLACE_CATS[i], rest: "" };
    for (i = 0; i < PLACE_CATS.length; i++)
      for (j = 0; j < PLACE_CATS[i].keys.length; j++) {
        nk = normAr(PLACE_CATS[i].keys[j]);
        if (nq.length >= 3 && nk.indexOf(nq) === 0) return { cat: PLACE_CATS[i], rest: "" };
        if (nq.indexOf(nk + " ") === 0) return { cat: PLACE_CATS[i], rest: nq.slice(nk.length + 1) };
      }
    return null;
  }

  function kmBetween(a, b) {
    const R = 6371, rad = function (x) { return x * Math.PI / 180; };
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  /*PURE_END*/

  function iconFor(key, val) {
    const m = {
      hospital: "🏥", clinic: "🩺", doctors: "🩺", pharmacy: "💊", university: "🎓", college: "🎓", school: "🏫",
      restaurant: "🍽️", fast_food: "🍽️", cafe: "☕", bank: "🏦", fuel: "⛽", place_of_worship: "🕌",
      hotel: "🏨", mall: "🛍️", supermarket: "🛍️", park: "🌳", stadium: "🏟️", aerodrome: "✈️", police: "👮",
      bus_station: "🚌", station: "🚌"
    };
    return m[val] || "📍";
  }

  function fmtKm(km) { return km < 1 ? Math.round(km * 1000) + " م" : km.toFixed(1) + " كم"; }

  function withDist(list, ref) {
    return list.map(function (p) {
      const km = kmBetween(ref, [p.lat, p.lng]);
      return Object.assign({}, p, { km: km, subLabel: (p.sub || "بغداد، العراق") + " • " + fmtKm(km) });
    });
  }

  function mergePlaces(local, remote, ref, byDist) {
    const seen = new Set(), out = [];
    withDist(local.concat(remote), ref).forEach(function (p) {
      if (!isFinite(p.lat) || !isFinite(p.lng)) return;
      const k = normAr(p.name) + "|" + p.lat.toFixed(3) + "|" + p.lng.toFixed(3);
      if (seen.has(k)) return;
      seen.add(k); out.push(p);
    });
    if (byDist) out.sort(function (a, b) { return a.km - b.km; });
    return out.slice(0, 8);
  }

  async function overpass(body, signal) {
    let lastErr = new Error("overpass");
    for (const ep of OVERPASS_URLS) {
      try {
        const r = await fetch(ep, {
          method: "POST", signal: signal,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "data=" + encodeURIComponent(body)
        });
        if (!r.ok) throw new Error("http " + r.status);
        return await r.json();
      } catch (e) {
        if (e.name === "AbortError") throw e;
        lastErr = e;
      }
    }
    throw lastErr;
  }

  // أقرب الأماكن من نوع معين (مثلاً كل المستشفيات حولك)
  async function nearbyCategory(cat, ref, signal) {
    const radii = [4000, 12000];
    let items = [];
    for (const r of radii) {
      const key = cat.label + "|" + ref[0].toFixed(2) + "|" + ref[1].toFixed(2) + "|" + r;
      let res = opCache.get(key);
      if (!res) {
        const body = "[out:json][timeout:10];(" + cat.q.map(function (t) {
          return "nwr[" + t + "](around:" + r + "," + ref[0] + "," + ref[1] + ");";
        }).join("") + ");out center tags 60;";
        const data = await overpass(body, signal);
        res = (data.elements || []).map(function (el) {
          const t = el.tags || {};
          const name = t["name:ar"] || t.name || t["name:en"];
          const lat = el.lat != null ? el.lat : (el.center && el.center.lat);
          const lng = el.lon != null ? el.lon : (el.center && el.center.lon);
          if (!name || lat == null || lng == null) return null;
          return { name: name, sub: t["addr:suburb"] || t["addr:district"] || t["addr:street"] || t["addr:city"] || "بغداد", lat: Number(lat), lng: Number(lng), icon: cat.icon };
        }).filter(Boolean);
        opCache.set(key, res);
      }
      items = res;
      if (items.length >= 6) break;
    }
    return items;
  }

  async function photonSearch(q, ref, signal) {
    const url = "https://photon.komoot.io/api/?limit=10&q=" + encodeURIComponent(q) +
      "&lat=" + ref[0] + "&lon=" + ref[1] + "&bbox=" + IRAQ_BBOX;
    const r = await fetch(url, { signal: signal });
    if (!r.ok) throw new Error("photon " + r.status);
    const d = await r.json();
    return (d.features || []).map(function (f) {
      const p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [];
      const name = p.name || p.street;
      if (!name || c.length < 2) return null;
      const sub = [p.street && p.street !== name ? p.street : null, p.district || p.locality || p.suburb, p.city || p.county || p.state]
        .filter(Boolean).join("، ");
      return { name: name, sub: sub || "العراق", lat: Number(c[1]), lng: Number(c[0]), icon: iconFor(p.osm_key, p.osm_value) };
    }).filter(Boolean);
  }

  async function nominatimSearch(q, ref, signal) {
    const d = 0.5;
    const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&accept-language=ar&countrycodes=iq&q=" +
      encodeURIComponent(q) + "&viewbox=" + [ref[1] - d, ref[0] + d, ref[1] + d, ref[0] - d].join(",");
    const r = await fetch(url, { signal: signal });
    if (!r.ok) throw new Error("nominatim " + r.status);
    const arr = await r.json();
    return (Array.isArray(arr) ? arr : []).map(function (x) {
      const parts = String(x.display_name || "").split(",");
      const name = String(x.name || parts[0] || "").trim();
      if (!name) return null;
      return { name: name, sub: parts.slice(1, 3).join("،").trim() || "العراق", lat: Number(x.lat), lng: Number(x.lon), icon: iconFor(x.category, x.type) };
    }).filter(Boolean);
  }

  async function searchPlaces(q, ref, signal, onPartial) {
    const det = detectCategory(normAr(q));
    const gk = geoKey();
    if (gk && !geoDown && !(det && !det.rest)) {
      try {
        const g = await geoapifySearch(q, ref, signal, gk);
        if (g.length) { onPartial(g); return g; }
      } catch (e) { if (signal.aborted) throw new DOMException("aborted", "AbortError"); }
    }
    let acc = [];
    const push = function (arr) { acc = acc.concat(arr); onPartial(acc); return arr; };
    const jobs = [];
    if (det && !det.rest) jobs.push(nearbyCategory(det.cat, ref, signal).then(push));
    jobs.push(photonSearch(q, ref, signal).then(push));
    const settled = await Promise.allSettled(jobs);
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    if (!acc.length) {
      const nom = await nominatimSearch(q, ref, signal).catch(function () { return []; });
      if (nom.length) push(nom);
    }
    if (!acc.length && settled.every(function (s) { return s.status === "rejected"; })) throw settled[0].reason;
    return acc;
  }

  function setStatus(el, msg) {
    if (!msg) { el.style.display = "none"; return; }
    el.style.display = "block";
    el.textContent = msg;
  }

  function attachPlaceSearch(cfg) {
    let timer = null, seq = 0, ctrl = null;
    cfg.input.addEventListener("input", function () {
      const q = cfg.input.value.trim();
      clearTimeout(timer);
      if (ctrl) ctrl.abort();
      const my = ++seq;
      if (q.length < 2) { setStatus(cfg.status, ""); cfg.render(cfg.defaults()); return; }
      const nq = normAr(q);
      const ref = cfg.getRef();
      const local = favItems().concat(BAGHDAD_PRESETS).filter(function (p) {
        return normAr(p.name).indexOf(nq) !== -1 || normAr(p.sub).indexOf(nq) !== -1;
      });
      const det = detectCategory(nq);
      const byDist = !!(det && !det.rest);
      if (local.length) cfg.render(mergePlaces(local, [], ref, byDist));
      setStatus(cfg.status, "جاري البحث عن \"" + q + "\"...");
      timer = setTimeout(async function () {
        ctrl = new AbortController();
        let got = 0;
        const show = function (remote) {
          if (my !== seq) return;
          const merged = mergePlaces(local, remote, ref, byDist);
          got = merged.length;
          if (got) { setStatus(cfg.status, ""); cfg.render(merged); }
        };
        try {
          await searchPlaces(q, ref, ctrl.signal, show);
          if (my === seq && !got && !local.length) setStatus(cfg.status, "لم نجد نتائج لـ \"" + q + "\" — جرّب كلمة أخرى أو حدد المكان بالدبوس");
          else if (my === seq && !got) setStatus(cfg.status, "");
        } catch (e) {
          if (my !== seq || e.name === "AbortError") return;
          setStatus(cfg.status, got || local.length ? "" : "تعذر البحث الآن. تحقق من الإنترنت أو استخدم الدبوس");
        }
      }, 450);
    });
  }

  const QUICK_CHIPS = [["🏥", "مستشفى"], ["🎓", "جامعة"], ["🍽️", "مطعم"], ["☕", "كافيه"], ["🛍️", "مول"], ["💊", "صيدلية"], ["🏨", "فندق"], ["⛽", "محطة وقود"], ["🕌", "مسجد"], ["🏦", "بنك"]];
  function buildChips(afterEl, input) {
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:6px;overflow-x:auto;padding:8px 0 6px;-webkit-overflow-scrolling:touch";
    row.innerHTML = QUICK_CHIPS.map(function (c) {
      return '<button type="button" data-q="' + c[1] + '" style="flex:none;border:1px solid #E5E7EB;background:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:800;color:#374151;cursor:pointer;white-space:nowrap">' + c[0] + " " + c[1] + "</button>";
    }).join("");
    row.addEventListener("click", function (e) {
      const b = e.target.closest("button[data-q]");
      if (!b) return;
      input.value = b.getAttribute("data-q");
      input.dispatchEvent(new Event("input"));
      input.focus();
    });
    afterEl.insertAdjacentElement("afterend", row);
    return row;
  }

  /* ----- البحث في «إلى أين؟» ----- */
  const dropInput = document.getElementById("sDropoffInp");
  const clearDropBtn = document.getElementById("sClearDropBtn");
  const sugStatus = document.getElementById("sSugStatus");
  const sugList = document.getElementById("sSugList");
  buildChips(dropInput.closest(".s-box"), dropInput);

  clearDropBtn.onclick = () => {
    dropInput.value = "";
    clearDropBtn.style.display = "none";
    setStatus(sugStatus, "");
    renderSuggestions(idleItems());
    dropInput.focus();
  };
  dropInput.addEventListener("input", () => { clearDropBtn.style.display = dropInput.value.trim() ? "inline" : "none"; });

  attachPlaceSearch({
    input: dropInput,
    status: sugStatus,
    render: (items) => renderSuggestions(items, sugList),
    defaults: () => idleItems(),
    getRef: () => [pickupLat, pickupLng]
  });

  sugList.onclick = (e) => {
    const it = e.target.closest(".s-item");
    if (!it) return;
    const item = (sugList._items || [])[Number(it.getAttribute("data-i"))];
    if (!item) return;
    dropoffAddr = item.name;
    dropoffLat = Number(item.lat);
    dropoffLng = Number(item.lng);
    // تأكيد نقطة الوصول: نعرض المكان على الخريطة ليراجعه الزبون قبل عرض الأسعار والطلب
    setStep("pin");
    const pt = document.getElementById("sPinText"); if (pt) pt.value = item.name;
    if (sMap) {
      progMove = true;
      sMap.setView(new Array(dropoffLat, dropoffLng), 16, { animate: false });
      setTimeout(() => { progMove = false; sMap.invalidateSize(); }, 700);
    }
  };

  /* ----- البحث في «من أين؟» (لم يكن له بحث من قبل) ----- */
  const pickInput = document.getElementById("sPickupInp");
  const pickBox = pickInput.closest(".s-box");
  const pickList = document.createElement("div");
  pickList.style.cssText = "max-height:30vh;overflow-y:auto";
  const pickStatus = document.createElement("div");
  pickStatus.style.cssText = "font-size:11px;color:#0D25E8;font-weight:800;margin:4px 0;display:none";
  pickBox.insertAdjacentElement("afterend", pickList);
  pickBox.insertAdjacentElement("afterend", pickStatus);
  pickInput.setAttribute("autocomplete", "off");
  pickInput.addEventListener("focus", () => pickInput.select());

  attachPlaceSearch({
    input: pickInput,
    status: pickStatus,
    render: (items) => renderSuggestions(items, pickList),
    defaults: () => idleItems(),
    getRef: () => { const c = sMap ? sMap.getCenter() : null; return c ? [c.lat, c.lng] : [pickupLat, pickupLng]; }
  });

  pickList.onclick = (e) => {
    const it = e.target.closest(".s-item");
    if (!it) return;
    const item = (pickList._items || [])[Number(it.getAttribute("data-i"))];
    if (!item) return;
    pickupLat = Number(item.lat);
    pickupLng = Number(item.lng);
    pickupAddr = item.name;
    pickInput.value = item.name;
    pickList.innerHTML = "";
    setStatus(pickStatus, "");
    pickInput.blur();
    if (sMap) {
      progMove = true;
      sMap.setView([pickupLat, pickupLng], 16);
      setTimeout(() => { progMove = false; }, 700);
    }
  };

  document.getElementById("sPickByPin").onclick = () => setStep("pin");
  document.getElementById("sConfirmPin").onclick = () => setStep("tiers");
  document.querySelectorAll(".s-tier").forEach(el => { el.onclick = () => { tier = el.dataset.t; updateTierUI(); }; });

  document.getElementById("sOpenOpts").onclick = () => document.getElementById("sOptsMod").classList.add("open");
  document.getElementById("sCloseOpts").onclick = () => document.getElementById("sOptsMod").classList.remove("open");
  document.getElementById("sSaveOpts").onclick = () => {
    payMethod = document.getElementById("sPaySel").value;
    rideOpts = { ac: document.getElementById("sAcChk").checked, luggage: document.getElementById("sLugChk").checked };
    document.getElementById("sOptsMod").classList.remove("open"); App.toast("تم حفظ خيارات الرحلة ✓");
  };

  document.getElementById("sOpenPromo").onclick = () => document.getElementById("sPromoMod").classList.add("open");
  document.getElementById("sClosePromo").onclick = () => document.getElementById("sPromoMod").classList.remove("open");
  document.getElementById("sApplyPromo").onclick = () => {
    const c = document.getElementById("sPromoInp").value.trim().toUpperCase();
    document.getElementById("sPromoMod").classList.remove("open");
    App.toast("كودات الخصم متوقفة — لأول رحلة خصم 30% تلقائي");
  };


  /* ----- الأماكن المفضلة: الواجهة والمنطق ----- */
  (function favUI() {
    let favIcon = "⭐";
    const g = function (id) { return document.getElementById(id); };
    function refreshLists() {
      if (step === "dropoff" && !g("sDropoffInp").value.trim()) renderSuggestions(idleItems(), g("sSugList"));
      if (step === "pickup" && !g("sPickupInp").value.trim()) renderSuggestions(idleItems(), pickList);
    }
    function drawFavList() {
      const box = g("sFavList"), a = loadFavs();
      box.innerHTML = a.length ? a.map(function (f, i) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;padding:9px 4px;border-top:1px solid #F3F4F6"><span style="font-weight:800;font-size:13px">' + escHtml(f.icon || "⭐") + " " + escHtml(f.name) + '</span><button type="button" data-d="' + i + '" style="border:none;background:#FEE2E2;color:#B91C1C;border-radius:10px;padding:5px 10px;font-weight:800;cursor:pointer">حذف</button></div>';
      }).join("") : '<div style="text-align:center;color:#9CA3AF;font-weight:800;font-size:12px">لا توجد أماكن محفوظة بعد</div>';
    }
    function addFav(lat, lng, addr) {
      const name = g("sFavName").value.trim();
      if (!name) { App.toast("اكتب اسم المكان أولاً أو اختر المنزل/الدائرة"); g("sFavName").focus(); return; }
      const a = loadFavs().filter(function (f) { return f.name !== name; });
      a.unshift({ name: name, icon: favIcon, lat: Number(lat), lng: Number(lng), addr: addr || "" });
      saveFavs(a); g("sFavName").value = ""; drawFavList(); refreshLists();
      App.toast("تم حفظ «" + name + "» ✓");
    }
    function openFav() { drawFavList(); g("sFavMod").classList.add("open"); }
    g("sAddFav").onclick = openFav;
    const pickAdd = document.createElement("div");
    pickAdd.className = "s-item"; pickAdd.style.border = "none";
    pickAdd.innerHTML = '<strong style="font-size:13px;color:#B45309">⭐ إضافة مكان مفضل (المنزل، الدائرة…)</strong><span style="color:#B45309;font-weight:900">+</span>';
    pickAdd.onclick = openFav;
    pickList.insertAdjacentElement("afterend", pickAdd);
    g("sCloseFav").onclick = function () { g("sFavMod").classList.remove("open"); };
    g("sFavIcons").onclick = function (e) {
      const b = e.target.closest("button[data-n]"); if (!b) return;
      g("sFavName").value = b.getAttribute("data-n"); favIcon = b.getAttribute("data-i");
    };
    g("sFavName").addEventListener("input", function () { favIcon = "⭐"; });
    g("sFavList").onclick = function (e) {
      const b = e.target.closest("button[data-d]"); if (!b) return;
      const a = loadFavs(); a.splice(Number(b.getAttribute("data-d")), 1); saveFavs(a); drawFavList(); refreshLists();
    };
    g("sFavHere").onclick = function () {
      if (!g("sFavName").value.trim()) { App.toast("اكتب اسم المكان أولاً أو اختر المنزل/الدائرة"); g("sFavName").focus(); return; }
      if (!navigator.geolocation) return App.toast("GPS غير مدعوم");
      App.toast("جاري تحديد موقعك...");
      navigator.geolocation.getCurrentPosition(function (pos) {
        const lat = Number(pos.coords.latitude.toFixed(6)), lng = Number(pos.coords.longitude.toFixed(6));
        revGeo(lat, lng, function (a) { addFav(lat, lng, a); });
      }, function () { App.toast("تعذر تحديد موقعك. فعّل GPS أو استخدم «حفظ مركز الخريطة»"); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    };
    g("sFavMap").onclick = function () {
      if (!sMap) return App.toast("الخريطة غير جاهزة");
      const c = sMap.getCenter(), lat = Number(c.lat.toFixed(6)), lng = Number(c.lng.toFixed(6));
      if (!g("sFavName").value.trim()) { App.toast("اكتب اسم المكان أولاً"); g("sFavName").focus(); return; }
      revGeo(lat, lng, function (a) { addFav(lat, lng, a); });
    };
  })();

  /* =====================================================================
     إدارة الطلب الجاري: يبقى الطلب قائماً حتى يلغيه الزبون بنفسه
     - يُحفظ في الجهاز (localStorage) ويُراقَب في السحابة
     - الخروج من الشاشة أو إغلاق التطبيق لا يلغي الطلب
     - عند العودة تُستعاد شاشة «البحث عن سائق» أو بيانات الكابتن
     ===================================================================== */
  const RIDE_NAMES = { super: "سوبر", saver: "توفير", plus: "بلس" };
  let ordering = false;
  let rideUnsub = null;
  let rideStatus = "pending";
  let rideWasAccepted = false;
  let savedAccepted = false; // كان هناك كابتن قبل إغلاق التطبيق

  function saveRide() {
    if (!activeRideId) return;
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({
        id: activeRideId, accepted: rideWasAccepted || savedAccepted, tier: tier, fare: prices[tier], rush: isRush, pay: payMethod,
        pickupAddr: pickupAddr, dropoffAddr: dropoffAddr,
        pickupLat: pickupLat, pickupLng: pickupLng, dropoffLat: dropoffLat, dropoffLng: dropoffLng,
        ts: Date.now(), orderTs: (function () { try { const o = JSON.parse(localStorage.getItem(ACTIVE_KEY) || "null"); return o && o.id === activeRideId && o.orderTs ? o.orderTs : Date.now(); } catch (_) { return Date.now(); } })()
      }));
    } catch (_) {}
  }
  function loadRide() {
    try {
      const r = JSON.parse(localStorage.getItem(ACTIVE_KEY) || "null");
      return r && r.id ? r : null;
    } catch (_) { return null; }
  }
  function clearRideStore() { try { localStorage.removeItem(ACTIVE_KEY); } catch (_) {} }

  function restoreState(s) {
    activeRideId = s.id;
    savedAccepted = !!s.accepted;
    tier = s.tier || "super";
    isRush = !!s.rush;
    payMethod = s.pay || "cash";
    if (Number(s.fare)) prices[tier] = Number(s.fare);
    pickupAddr = s.pickupAddr || pickupAddr;
    dropoffAddr = s.dropoffAddr || "";
    if (isFinite(Number(s.pickupLat))) pickupLat = Number(s.pickupLat);
    if (isFinite(Number(s.pickupLng))) pickupLng = Number(s.pickupLng);
    if (isFinite(Number(s.dropoffLat))) dropoffLat = Number(s.dropoffLat);
    if (isFinite(Number(s.dropoffLng))) dropoffLng = Number(s.dropoffLng);
  }

  function fillSearchSummary() {
    document.getElementById("sSearchTitle").textContent = "البحث عن أقرب سائق " + RIDE_NAMES[tier];
    document.getElementById("sSumFrom").textContent = pickupAddr;
    document.getElementById("sSumTo").textContent = dropoffAddr;
    document.getElementById("sSumFare").textContent = App.fmtDinar(prices[tier]);
    document.getElementById("sRushTag").style.display = isRush ? "inline-block" : "none";
    const rBtn = document.getElementById("sRushBtn");
    if (isRush) { rBtn.textContent = "تمت إضافة أولوية الاستعجال (+" + RUSH_EXTRA + " دينار) ⚡"; rBtn.disabled = true; }
    else { rBtn.textContent = "انا مستعجل كثيرا (+" + RUSH_EXTRA + " دينار)"; rBtn.disabled = false; }
    document.getElementById("sCapBox").style.display = "none";
    rBtn.style.display = "block";
  }


  /* =====================================================================
     تتبع الكابتن بعد القبول + المراسلة + أسباب الإلغاء
     - موقع الكابتن من captain_locations/{captainId} (يكتبه تطبيق الكابتن كل 10 ثوانٍ)
     - المسار البرتقالي والوقت المقدر عبر OSRM مع بديل خط مباشر عند تعذر الاتصال
     - الرسائل في rides/{rideId}/messages (نفس مسار تطبيق الكابتن)
     ===================================================================== */
  const gid = id => document.getElementById(id);
  const ETA_SPEED_KMH = 25;
  let capUnsub = null, capTrackId = null, capMarker = null, capRouteLine = null;
  let capLatLng = null, capRouteAt = 0, capRoutePos = null, capRouteSeq = 0, capFitted = false, capArrivedToast = false;
  let chatUnsub = null, chatSeenCap = 0, chatCapCount = 0, chatIsOpen = false, chatInit = false;

  const COLOR_MAP = {
    "ابيض": "#FFFFFF", "اسود": "#111827", "فضي": "#C0C0C0", "رمادي": "#6B7280", "احمر": "#DC2626",
    "ازرق": "#2563EB", "اخضر": "#16A34A", "اصفر": "#FACC15", "ذهبي": "#D4AF37", "بني": "#78350F",
    "برتقالي": "#F97316", "بيج": "#E7D3B0", "عنابي": "#7F1D1D", "نيلي": "#1E3A8A", "كحلي": "#1E3A8A",
    "white": "#FFFFFF", "black": "#111827", "silver": "#C0C0C0", "gray": "#6B7280", "grey": "#6B7280",
    "red": "#DC2626", "blue": "#2563EB", "green": "#16A34A", "yellow": "#FACC15", "gold": "#D4AF37", "brown": "#78350F"
  };
  function colorSwatch(name) {
    const n = normAr(name);
    for (const k in COLOR_MAP) if (n.indexOf(normAr(k)) !== -1) return COLOR_MAP[k];
    return "#E5E7EB";
  }
  function safeImg(u) { return typeof u === "string" && /^(https?:\/\/|data:image\/)/i.test(u.trim()); }
  function realVal(v) { v = String(v == null ? "" : v).trim(); return v && v !== "غير محدد" ? v : ""; }

  function renderCaptainCard(d) {
    gid("sCapName").textContent = d.captainName || "كابتن سريع";
    gid("sCapCar").textContent = "🚗 " + (realVal(d.carType || d.captainCar) || "مركبة سريع");
    // صورة الكابتن
    const av = gid("sCapAvatar");
    const photo = d.avatarUrl || d.captainPhoto || "";
    if (safeImg(photo)) {
      if (av.dataset.src !== photo) {
        av.dataset.src = photo;
        av.textContent = "";
        const img = new Image();
        img.alt = d.captainName || "كابتن";
        img.onerror = function () { av.textContent = "👤"; av.dataset.src = ""; };
        img.src = photo.trim();
        av.appendChild(img);
      }
    } else { av.dataset.src = ""; av.textContent = "👤"; }
    // لون السيارة ورقمها
    const color = realVal(d.carColor), plate = realVal(d.plateNumber);
    gid("sCapColorChip").style.display = color ? "inline-flex" : "none";
    if (color) { gid("sCapColor").textContent = "اللون: " + color; gid("sCapSwatch").style.background = colorSwatch(color); }
    gid("sCapPlate").style.display = plate ? "inline-block" : "none";
    if (plate) gid("sCapPlate").textContent = plate;
    // الاتصال
    const call = gid("sCapCall");
    const ph = String(d.captainPhone || "").replace(/[^\d+]/g, "");
    call.href = ph ? "tel:" + ph : "#";
    call.style.display = ph ? "flex" : "none";
    gid("sCapPhone").textContent = ph ? "📞 " + ph : "";
    gid("sChatTitle").textContent = "مراسلة " + (d.captainName || "الكابتن");
  }

  function updateEta(mins, km, approx) {
    const lead = gid("sEtaLead"), min = gid("sEtaMin"), unit = gid("sEtaUnit");
    if (km < 0.08) {
      lead.textContent = "الكابتن وصل إلى موقعك"; min.textContent = "📍"; unit.textContent = "";
      if (!capArrivedToast) { capArrivedToast = true; App.toast("الكابتن وصل إلى نقطة الانطلاق 📍"); }
    } else {
      lead.textContent = "يصل خلال"; unit.textContent = "دقيقة";
      min.textContent = (approx ? "≈" : "") + Math.max(1, Math.round(mins));
    }
    gid("sEtaKm").textContent = fmtKm(km);
  }

  function fitToCaptain() {
    if (!sMap || !capLatLng) return;
    const sh = gid("sSheet");
    const bottom = Math.min(sh ? sh.offsetHeight : 300, window.innerHeight * 0.55) + 20;
    progMove = true;
    sMap.fitBounds(L.latLngBounds([capLatLng, [pickupLat, pickupLng]]), {
      paddingTopLeft: [50, 90], paddingBottomRight: [50, bottom], maxZoom: 16
    });
    setTimeout(() => { progMove = false; }, 500);
  }

  async function fetchCaptainRoute() {
    if (!sMap || !capLatLng) return;
    capRouteAt = Date.now();
    capRoutePos = capLatLng.slice();
    const my = ++capRouteSeq;
    const from = capLatLng.slice(), to = [pickupLat, pickupLng];
    let pts = [from, to], mins = null, km = null, approx = true;
    const gk = geoKey();
    if (gk && !geoDown) {
      try {
        const gc = new AbortController();
        const gt = setTimeout(() => gc.abort(), 7000);
        const gd = await gFetch("https://api.geoapify.com/v1/routing?waypoints=" + from[0] + "," + from[1] + "|" + to[0] + "," + to[1] + "&mode=drive&apiKey=" + gk, gc.signal);
        clearTimeout(gt);
        const ft = gd && gd.features && gd.features[0];
        let cs = ft && ft.geometry && ft.geometry.coordinates;
        if (cs && Array.isArray(cs[0]) && Array.isArray(cs[0][0])) cs = [].concat.apply([], cs);
        if (cs && cs.length > 1) {
          pts = cs.map(c => [c[1], c[0]]); pts.push(to);
          mins = (ft.properties.time || 0) / 60; km = (ft.properties.distance || 0) / 1000; approx = false;
        }
      } catch (_) {}
    }
    if (approx) try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 7000);
      const url = "https://router.project-osrm.org/route/v1/driving/" + from[1] + "," + from[0] + ";" + to[1] + "," + to[0] + "?overview=full&geometries=geojson";
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      const d = await r.json();
      const rt = d && d.routes && d.routes[0];
      if (rt && rt.geometry && rt.geometry.coordinates && rt.geometry.coordinates.length > 1) {
        pts = rt.geometry.coordinates.map(c => [c[1], c[0]]);
        pts.push(to);
        mins = rt.duration / 60; km = rt.distance / 1000; approx = false;
      }
    } catch (_) {}
    if (my !== capRouteSeq || !rideWasAccepted || !sMap) return;
    if (mins == null) { km = kmBetween(from, to) * 1.3; mins = km / ETA_SPEED_KMH * 60; }
    if (capRouteLine) sMap.removeLayer(capRouteLine);
    const opts = { color: "#FF6B00", weight: 5, opacity: 0.95, lineCap: "round", lineJoin: "round" };
    if (approx) opts.dashArray = "8 10";
    capRouteLine = L.polyline(pts, opts).addTo(sMap);
    updateEta(mins, km, approx);
    if (!capFitted) { capFitted = true; fitToCaptain(); }
  }

  function refreshCaptainOnMap() {
    if (!sMap || !capLatLng || !rideWasAccepted) return;
    if (!capMarker) {
      capMarker = L.marker(capLatLng, {
        zIndexOffset: 1000,
        icon: L.divIcon({ className: "", html: '<div class="s-car-pin">🚖</div>', iconSize: [40, 40], iconAnchor: [20, 20] })
      }).addTo(sMap);
    } else capMarker.setLatLng(capLatLng);
    const moved = !capRoutePos || kmBetween(capRoutePos, capLatLng) > 0.05;
    if (!capRouteLine || (moved && Date.now() - capRouteAt > 10000)) fetchCaptainRoute();
  }

  function startCaptainTracking(id) {
    if (!id || id === capTrackId) return;
    stopCaptainTracking();
    capTrackId = id;
    const db = getDb();
    if (!db) return;
    capUnsub = db.collection("captain_locations").doc(id).onSnapshot(function (doc) {
      if (!doc.exists) return;
      const l = doc.data() || {};
      if (!isFinite(Number(l.lat)) || !isFinite(Number(l.lng))) return;
      capLatLng = [Number(l.lat), Number(l.lng)];
      refreshCaptainOnMap();
    }, function () {});
  }

  function stopCaptainTracking() {
    if (capUnsub) { try { capUnsub(); } catch (_) {} capUnsub = null; }
    capRouteSeq++;
    if (sMap) {
      if (capMarker) sMap.removeLayer(capMarker);
      if (capRouteLine) sMap.removeLayer(capRouteLine);
    }
    capMarker = null; capRouteLine = null; capLatLng = null; capTrackId = null;
    capRoutePos = null; capRouteAt = 0; capFitted = false; capArrivedToast = false;
    gid("sEtaMin").textContent = "--"; gid("sEtaKm").textContent = "--";
  }

  /* ----- المراسلة ----- */
  function updateChatDot() {
    const dot = gid("sChatDot");
    const n = chatIsOpen ? 0 : Math.max(0, chatCapCount - chatSeenCap);
    dot.textContent = n > 9 ? "9+" : String(n);
    dot.style.display = n ? "flex" : "none";
  }

  function attachChat(id) {
    detachChat();
    const db = getDb();
    if (!db || !id) return;
    try {
      chatUnsub = db.collection("rides").doc(id).collection("messages").orderBy("createdAt", "asc").onSnapshot(function (snap) {
        if (id !== activeRideId) return;
        const box = gid("sChatMsgs");
        box.innerHTML = "";
        let capCount = 0, lastCap = "";
        if (snap.empty) {
          const e = document.createElement("div");
          e.style.cssText = "color:#64748B;text-align:center;font-weight:700;font-size:12px;margin:auto";
          e.textContent = "ابدأ المحادثة مع الكابتن";
          box.appendChild(e);
        }
        snap.forEach(function (doc) {
          const m = doc.data() || {};
          const mine = m.sender === "customer";
          if (!mine) { capCount++; lastCap = m.text || ""; }
          const b = document.createElement("div");
          b.className = "s-bub " + (mine ? "me" : "cap");
          b.textContent = m.text || "";
          box.appendChild(b);
        });
        if (chatInit && capCount > chatCapCount && !chatIsOpen) { App.toast("رسالة جديدة من الكابتن 💬"); if (App.notify) App.notify("💬 رسالة من الكابتن", lastCap.slice(0, 80), id + ":chat:" + capCount); }
        chatInit = true;
        chatCapCount = capCount;
        if (chatIsOpen) { chatSeenCap = capCount; box.scrollTop = box.scrollHeight; }
        updateChatDot();
      }, function () {});
    } catch (_) {}
  }

  function detachChat() {
    if (chatUnsub) { try { chatUnsub(); } catch (_) {} chatUnsub = null; }
    chatSeenCap = 0; chatCapCount = 0; chatIsOpen = false; chatInit = false;
    const box = gid("sChatMsgs"); if (box) box.innerHTML = "";
    gid("sChatMod").classList.remove("open");
    updateChatDot();
  }

  function openChat() {
    if (!activeRideId) return;
    chatIsOpen = true;
    chatSeenCap = chatCapCount;
    updateChatDot();
    gid("sChatMod").classList.add("open");
    const box = gid("sChatMsgs");
    setTimeout(() => { box.scrollTop = box.scrollHeight; }, 50);
  }

  async function sendChat(text) {
    text = String(text || "").trim();
    if (!text || !activeRideId) return;
    const db = getDb();
    if (!db) return App.toast("تعذر الاتصال بالخادم");
    try {
      await db.collection("rides").doc(activeRideId).collection("messages").add({
        sender: "customer", text: text.slice(0, 500), createdAt: Date.now()
      });
    } catch (_) { App.toast("تعذر إرسال الرسالة"); }
  }

  gid("sCapChat").onclick = openChat;
  gid("sCloseChat").onclick = () => { chatIsOpen = false; gid("sChatMod").classList.remove("open"); updateChatDot(); };
  gid("sChatSend").onclick = () => { const i = gid("sChatInp"); const t = i.value; i.value = ""; sendChat(t); };
  gid("sChatInp").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); gid("sChatSend").click(); } });
  gid("sChatQuick").addEventListener("click", e => { const b = e.target.closest("button"); if (b) sendChat(b.textContent); });
  gid("sCapCall").addEventListener("click", e => { if (gid("sCapCall").getAttribute("href") === "#") e.preventDefault(); });

  /* ----- أسباب الإلغاء ----- */
  // acc: يظهر فقط بعد قبول الكابتن — pend: يظهر فقط قبل القبول
  const CANCEL_REASONS = [
    { k: "captain_late", t: "الكابتن تأخر", acc: true },
    { k: "captain_far", t: "الكابتن بعيد أو لا يتحرك نحوي", acc: true },
    { k: "captain_asked", t: "الكابتن طلب مني الإلغاء", acc: true },
    { k: "long_wait", t: "وقت البحث عن كابتن طويل", pend: true },
    { k: "changed_mind", t: "غيّرت رأيي" },
    { k: "edit_trip", t: "أريد تعديل بيانات الرحلة" },
    { k: "dest_changed", t: "تغيّرت وجهتي" },
    { k: "wrong_pickup", t: "موقع الانطلاق غير صحيح" },
    { k: "price_high", t: "السعر مرتفع" },
    { k: "other_transport", t: "وجدت وسيلة نقل أخرى" },
    { k: "by_mistake", t: "طلبت بالخطأ" },
    { k: "other", t: "سبب آخر" }
  ];
  let chosenReason = null, cancelling = false;

  function openCancelModal() {
    chosenReason = null;
    const accepted = rideStatus !== "pending";
    const list = gid("sReasonList");
    list.innerHTML = "";
    CANCEL_REASONS.filter(r => r.acc ? accepted : r.pend ? !accepted : true).forEach(function (r) {
      const row = document.createElement("div");
      row.className = "s-reason";
      row.dataset.k = r.k;
      row.innerHTML = '<span class="rd"></span><span></span>';
      row.lastChild.textContent = r.t;
      list.appendChild(row);
    });
    gid("sReasonNote").style.display = "none";
    gid("sReasonNote").value = "";
    gid("sConfirmCancel").disabled = true;
    gid("sConfirmCancel").textContent = "تأكيد إلغاء الطلب";
    gid("sCancelMod").classList.add("open");
  }

  gid("sReasonList").addEventListener("click", function (e) {
    const row = e.target.closest(".s-reason");
    if (!row) return;
    chosenReason = CANCEL_REASONS.find(r => r.k === row.dataset.k) || null;
    gid("sReasonList").querySelectorAll(".s-reason").forEach(el => el.classList.toggle("sel", el === row));
    gid("sReasonNote").style.display = chosenReason && chosenReason.k === "other" ? "block" : "none";
    gid("sConfirmCancel").disabled = !chosenReason;
  });
  gid("sCloseCancel").onclick = gid("sKeepRide").onclick = () => gid("sCancelMod").classList.remove("open");

  const PENDING_CANCEL = "saree_pending_cancel";
  // يرسل الإلغاء للسيرفر، ويبقى محفوظاً لإعادة إرساله إن أُغلق التطبيق قبل وصوله
  function sendCancel(id, info) {
    const db = getDb();
    if (!db) return Promise.reject(new Error("offline"));
    return Promise.all([
      db.collection("طلبات_الركوب").doc(id).update(Object.assign({ "الحالة": "ملغي", status: "cancelled", "المرحلة": "cancelled" }, info)),
      db.collection("rides").doc(id).set(Object.assign({ status: "cancelled", updatedAt: Date.now() }, info), { merge: true })
    ]).then(function () { try { localStorage.removeItem(PENDING_CANCEL); } catch (_) {} });
  }
  setTimeout(function () {
    try {
      const p = JSON.parse(localStorage.getItem(PENDING_CANCEL) || "null");
      if (p && p.id) sendCancel(p.id, p.info).catch(function () {});
    } catch (_) {}
  }, 1500);

  function doCancel(reason, note) {
    if (!activeRideId) return;
    const id = activeRideId;
    saveRide();
    const backup = loadRide();
    const info = {
      cancelledBy: "customer", cancelReason: reason.t, cancelReasonKey: reason.k,
      cancelNote: note || "", cancelledAt: Date.now(), cancelledWhileStatus: rideStatus
    };
    try { localStorage.setItem(PENDING_CANCEL, JSON.stringify({ id: id, info: info })); } catch (_) {}
    // الواجهة تستجيب فوراً، والإرسال يتم بالخلفية
    finishRide();
    App.toast("تم إلغاء الطلب ✓");
    // تعديل الرحلة / تغيّر الوجهة: نعيده لاختيار الوجهة مع بقاء نقطة الانطلاق
    if (reason.k === "edit_trip" || reason.k === "dest_changed") {
      dropoffAddr = "";
      setStep("dropoff");
    }
    sendCancel(id, info).catch(function () {
      try { localStorage.removeItem(PENDING_CANCEL); } catch (_) {}
      App.toast("تعذر إلغاء الطلب، حاول مجدداً");
      if (activeRideId || !backup) return;
      restoreState(backup);
      try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(backup)); } catch (_) {}
      fillSearchSummary();
      setStep("searching");
      attachRideListener(id);
    });
  }

  gid("sConfirmCancel").onclick = () => {
    if (!chosenReason) return;
    doCancel(chosenReason, gid("sReasonNote").value.trim());
  };

  function detachRideListener() {
    if (rideUnsub) { try { rideUnsub(); } catch (_) {} rideUnsub = null; }
  }

  // إنهاء الطلب محلياً (اكتمل / أُلغي) والعودة لبداية الطلب
  function finishRide() {
    detachRideListener();
    stopCaptainTracking();
    detachChat();
    gid("sCancelMod").classList.remove("open");
    clearRideStore();
    activeRideId = null;
    rideStatus = "pending";
    rideWasAccepted = false;
    savedAccepted = false;
    isRush = false;
    gid("sCapBox").style.display = "none";
    gid("sRushBanner").style.display = "block";
    if (step === "searching") setStep("pickup");
  }

  /* ===== نهاية الرحلة: تقييم الكابتن ===== */
  function onTripCompleted(d) {
    const id = activeRideId;
    if (!id || document.getElementById("sRateMod")) return;
    try {
      if (!localStorage.getItem("saree_done_" + id)) {
        localStorage.setItem("saree_done_" + id, "1");
        localStorage.setItem("saree_rides_done", String(Number(localStorage.getItem("saree_rides_done") || 0) + 1));
      }
    } catch (_) {}
    App.firstRideEligible = false; try { calcFares(); } catch (_) {}
    try { // نثبّت على الحساب أن خصم أول رحلة انتهى
      const cid = localStorage.getItem("saree_cid"), db = getDb();
      if (cid && db) db.collection("customers").doc(cid).set({ firstRideUsed: true }, { merge: true }).catch(function () {});
    } catch (_) {}
    if (App.notify) App.notify("✅ اكتملت رحلتك", "شكراً لاستخدامك سريع — قيّم الكابتن", id + ":completed");
    withCaptainInfo(d, function (x) { showRating(x, id); });
  }
  function showRating(x, id) {
    if (document.getElementById("sRateMod")) return;
    let stars = 0;
    const ov = document.createElement("div"); ov.id = "sRateMod";
    ov.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:99995;display:flex;align-items:center;justify-content:center;padding:18px;direction:rtl";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;border-radius:22px;padding:20px 16px;width:100%;max-width:360px;max-height:92vh;overflow:auto;text-align:center;font-family:inherit";
    const mk = function (tag, css, txt) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
    box.appendChild(mk("div", "font-size:38px", "🚖"));
    box.appendChild(mk("div", "font-size:18px;font-weight:900;color:#1F2937;margin:4px 0", "كيف كانت رحلتك؟"));
    box.appendChild(mk("div", "font-size:14px;font-weight:800;color:#374151", x.captainName || "الكابتن"));
    box.appendChild(mk("div", "font-size:12px;font-weight:700;color:#6B7280;margin-bottom:10px", [x.captainCar, x.plateNumber].filter(Boolean).join(" • ")));
    // ملخص الرحلة
    (function () {
      const pad = function (n) { return String(n).padStart(2, "0"); };
      const when = new Date(Number(x.completedAt) || Number(x.createdAt) || Date.now());
      const hr = when.getHours(), h12 = hr % 12 || 12;
      const dateTxt = pad(when.getDate()) + "/" + pad(when.getMonth() + 1) + "/" + when.getFullYear();
      const timeTxt = h12 + ":" + pad(when.getMinutes()) + " " + (hr < 12 ? "ص" : "م");
      const fare = Number(x.fare || x["رقم الأجرة"] || 0);
      const disc = Number(x.discountAmount || x["خصم أول رحلة"] || 0);
      const money = function (n) { return Number(n).toLocaleString("en-US") + " د.ع"; };
      const pay = (x.payment === "wallet" || x["طريقة الدفع"] === "المحفظة") ? "المحفظة" : "نقداً";
      const svc = x.rideClass || x["فئة الرحلة"] || "";
      const rows = [
        ["رمز الرحلة", "SR-" + String(id).slice(-6).toUpperCase()],
        ["التاريخ", dateTxt],
        ["الوقت", timeTxt],
        ["مكان الانطلاق", x.pickupAddress || x["من"] || "—"],
        ["مكان الوصول", x.dropoffAddress || x["إلى"] || "—"],
        ["نوع الخدمة", svc || "—"],
        ["المبلغ المدفوع", (fare ? money(fare) : "—") + " (" + pay + ")"]
      ];
      if (disc > 0) rows.splice(6, 0, ["خصم أول رحلة", "-" + money(disc)]);
      const card = mk("div", "background:#F9FAFB;border-radius:14px;padding:8px 12px;margin:0 0 12px;text-align:right");
      rows.forEach(function (r, i) {
        const line = mk("div", "display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:12px" + (i ? ";border-top:1px solid #ECEEF2" : ""));
        line.appendChild(mk("span", "color:#6B7280;font-weight:700;flex-shrink:0", r[0]));
        line.appendChild(mk("span", "color:#1F2937;font-weight:800;text-align:left;word-break:break-word", r[1]));
        card.appendChild(line);
      });
      box.appendChild(card);
    })();
    const row = mk("div", "display:flex;justify-content:center;gap:6px;margin:6px 0 10px;direction:ltr");
    const btns = [];
    const paint = function () { btns.forEach(function (b, i) { b.style.color = i < stars ? "#F59E0B" : "#D1D5DB"; }); };
    for (let i = 1; i <= 5; i++) {
      const b = mk("button", "border:0;background:none;font-size:38px;cursor:pointer;padding:0 2px;line-height:1", "★"); b.type = "button";
      b.onclick = function () { stars = i; paint(); send.disabled = false; send.style.opacity = "1"; };
      btns.push(b); row.appendChild(b);
    }
    paint(); box.appendChild(row);
    const note = mk("textarea", "width:100%;box-sizing:border-box;border:1.5px solid #E5E7EB;border-radius:14px;padding:10px;font:inherit;font-size:14px;min-height:78px;resize:none;margin-bottom:10px;text-align:right");
    note.maxLength = 300; note.placeholder = "ملاحظاتك عن الرحلة (اختياري)"; box.appendChild(note);
    const cl = mk("label", "display:flex;align-items:center;gap:8px;justify-content:center;font-size:13px;font-weight:800;color:#B91C1C;margin:0 0 8px;cursor:pointer");
    const cb = document.createElement("input"); cb.type = "checkbox"; cl.appendChild(cb); cl.appendChild(document.createTextNode("⚠️ تقديم شكوى على الكابتن"));
    const cs = document.createElement("select");
    cs.style.cssText = "display:none;width:100%;box-sizing:border-box;padding:10px;border:1.5px solid #FCA5A5;border-radius:12px;font:inherit;margin-bottom:10px";
    ["سلوك غير لائق", "تأخر الكابتن", "قيادة متهورة", "السيارة غير نظيفة", "طلب مبلغاً إضافياً", "أخرى"].forEach(function (o) { const op = document.createElement("option"); op.textContent = o; cs.appendChild(op); });
    cb.onchange = function () { cs.style.display = cb.checked ? "block" : "none"; };
    box.appendChild(cl); box.appendChild(cs);
    const send = mk("button", "width:100%;padding:13px;border:0;border-radius:14px;background:#FF6B00;color:#fff;font:inherit;font-weight:900;font-size:15px;opacity:.5;cursor:pointer", "إرسال التقييم");
    send.type = "button"; send.disabled = true;
    const skip = mk("button", "width:100%;padding:11px;border:0;border-radius:14px;background:#F3F4F6;color:#374151;font:inherit;font-weight:800;margin-top:8px;cursor:pointer", "تخطي");
    skip.type = "button";
    const done = function () { ov.remove(); if (activeRideId === id) finishRide(); };
    send.onclick = function () {
      send.disabled = true; send.textContent = "جاري الإرسال...";
      const db = getDb(); let reg = {}; try { reg = JSON.parse(localStorage.getItem("saree_customer_reg") || "{}") || {}; } catch (_) {}
      const nt = note.value.trim().slice(0, 300);
      if (db) {
        db.collection("ratings").add({ rideId: id, captainId: x.captainId || null, captainName: x.captainName || "", stars: stars, note: nt, customerId: localStorage.getItem("saree_user_uid") || "usr_saree", customerPhone: reg.phone || "", createdAt: Date.now(), complaint: cb.checked, complaintType: cb.checked ? cs.value : "" }).catch(function () {});
        db.collection("rides").doc(id).set({ rating: stars, ratingNote: nt, ratedAt: Date.now(), complaint: cb.checked }, { merge: true }).catch(function () {});
      }
      App.toast("شكراً لتقييمك ⭐"); done();
    };
    skip.onclick = done;
    box.appendChild(send); box.appendChild(skip); ov.appendChild(box); document.body.appendChild(ov);
  }

  /* ===== أهلية خصم أول رحلة (30%) ===== */
  App.firstRideEligible = false;
  App.refreshFirstRide = function () {
    let reg = {}; try { reg = JSON.parse(localStorage.getItem("saree_customer_reg") || "{}") || {}; } catch (_) {}
    if (!reg.phone || Number(localStorage.getItem("saree_rides_done") || 0) > 0) { App.firstRideEligible = false; try { calcFares(); } catch (_) {} return; }
    const db = getDb(); if (!db) return;
    const cid = reg.cid || localStorage.getItem("saree_cid") || "";
    const q1 = db.collection("rides").where("customerPhone", "==", reg.phone).where("status", "==", "completed").limit(1).get();
    const q2 = cid ? db.collection("rides").where("customerCid", "==", cid).where("status", "==", "completed").limit(1).get() : Promise.resolve({ empty: true });
    const q3 = cid ? db.collection("customers").doc(cid).get() : Promise.resolve(null);
    App.firstRideEligible = false; // لا خصم حتى يكتمل التحقق
    try { calcFares(); } catch (_) {}
    Promise.all([q1, q2, q3]).then(function (res) {
      const used = !!(res[2] && res[2].exists && res[2].data().firstRideUsed);
      App.firstRideEligible = !used && res[0].empty && res[1].empty;
      try { calcFares(); } catch (_) {}
    }).catch(function () {});
  };
  App.refreshFirstRide();
  // نبضة حياة: تثبت للكباتن أن الطلب ما زال نشطاً (الطلبات المتروكة تختفي من عندهم تلقائياً)
  function pingAlive() {
    if (!activeRideId || rideWasAccepted) return;
    const db = getDb(); if (!db) return;
    db.collection("rides").doc(activeRideId).update({ alive: Date.now() }).catch(function () {});
  }

  /* ===== إلغاء تلقائي: إن بقي الطلب معلقاً (بلا كابتن) أكثر من 30 دقيقة يُلغى من تلقاء نفسه ===== */
  const STALE_MS = 30 * 60 * 1000;
  let autoCancelling = false;
  async function autoCancelStale(id, createdAt) {
    if (autoCancelling || !id || id !== activeRideId || rideWasAccepted) return;
    if (!createdAt || Date.now() - createdAt < STALE_MS) return;
    const db = getDb(); if (!db) return;
    autoCancelling = true;
    const info = { cancelledBy: "customer", cancelReason: "إلغاء تلقائي: مرّت 30 دقيقة دون قبول الطلب", cancelReasonKey: "auto_timeout", cancelNote: "", cancelledAt: Date.now(), cancelledWhileStatus: "pending" };
    try {
      await db.collection("طلبات_الركوب").doc(id).update(Object.assign({ "الحالة": "ملغي", status: "cancelled", "المرحلة": "cancelled" }, info));
      db.collection("rides").doc(id).set(Object.assign({ status: "cancelled", updatedAt: Date.now() }, info), { merge: true }).catch(function () {});
      finishRide();
      App.toast("أُلغي طلبك تلقائياً لأنه بقي 30 دقيقة دون قبول");
      if (App.notify) App.notify("⌛ أُلغي طلبك تلقائياً", "مرّت 30 دقيقة دون قبول. اطلب من جديد متى شئت.", id + ":autocancel");
    } catch (_) { /* نعيد المحاولة في الدورة القادمة */ }
    autoCancelling = false;
  }
  function staleTick() {
    const saved = loadRide();
    if (!saved || saved.id !== activeRideId) return;
    autoCancelStale(saved.id, saved.orderTs || saved.ts);
  }
  setInterval(staleTick, 30000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) staleTick(); });
  setTimeout(staleTick, 2500);
  setInterval(pingAlive, 20000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) pingAlive(); });

  const capInfoCache = {};
  function withCaptainInfo(d, cb) {
    if (d.captainName || !d.captainId) { cb(d); return; }
    const id = String(d.captainId);
    const merge = function (c) {
      c = c || {};
      cb(Object.assign({}, d, {
        captainName: c.name || c.fullName || "الكابتن",
        captainPhone: c.phone || "",
        captainCar: [c.make, c.year].filter(Boolean).join(" "),
        plateNumber: c.plate || "",
        captainPhoto: c.photo || c.avatarUrl || ""
      }));
    };
    if (capInfoCache[id]) { merge(capInfoCache[id]); return; }
    const db = getDb();
    if (!db) { cb(d); return; }
    db.collection("captains").doc(id).get().then(function (s) {
      capInfoCache[id] = s.exists ? s.data() : {};
      merge(capInfoCache[id]);
    }).catch(function () { cb(d); });
  }
  function onCaptainCancelled() {
    stopCaptainTracking();
    detachChat();
    const db = getDb(); // نجدد نبضة الطلب فوراً ليراه باقي الكباتن
    if (db) db.collection("rides").doc(activeRideId).update({ alive: Date.now() }).catch(function () {});
    if (App.notify) App.notify("⚠️ الكابتن ألغى الرحلة", "نبحث لك عن كابتن آخر", activeRideId + ":re:" + Date.now());
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (_) {}
    const old = document.getElementById("sCapCancel"); if (old) old.remove();
    const ov = document.createElement("div"); ov.id = "sCapCancel";
    ov.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:24px";
    ov.innerHTML = '<div style="background:#fff;border-radius:20px;padding:22px;max-width:340px;width:100%;text-align:center" dir="rtl"><div style="font-size:40px">⚠️</div><h3 style="margin:8px 0;color:#111827">الكابتن ألغى الرحلة</h3><p style="color:#6B7280;margin:0 0 16px">طلبك ما زال فعالاً ونبحث لك عن كابتن آخر.</p><button type="button" style="width:100%;padding:13px;border:0;border-radius:14px;background:#FF6B00;color:#fff;font-weight:700;font-size:15px">حسناً</button></div>';
    ov.querySelector("button").onclick = function () { ov.remove(); };
    document.body.appendChild(ov);
  }

  function applyRideStatus(d) {
    const s = d.status || "pending";
    if (s === "pending" && d.createdAt) autoCancelStale(activeRideId, d.createdAt);
    if (s === "completed") { onTripCompleted(d); return; }
    if (s === "cancelled") { App.toast("تم إلغاء الطلب"); finishRide(); return; }

    const accepted = s !== "pending";
    if (accepted && !rideWasAccepted) {
      const rid = activeRideId;
      withCaptainInfo(d, function (x) {
        const nm = x.captainName || "الكابتن";
        App.toast("قبل الكابتن " + nm + " طلبك 🚖");
        if (App.notify) App.notify("🚖 قبل الكابتن طلبك", nm + (x.captainCar ? " • " + x.captainCar : "") + (x.plateNumber ? " • " + x.plateNumber : ""), rid + ":accepted");
      });
    }
    if (!accepted && (rideWasAccepted || savedAccepted)) onCaptainCancelled();
    savedAccepted = false;
    if (accepted && d.arrivedAt && App.notify) App.notify("📍 وصل الكابتن", "الكابتن بانتظارك في نقطة الانطلاق", activeRideId + ":arrived");
    if (accepted && d.startedAt && App.notify) App.notify("🛣️ بدأت رحلتك", "نتمنى لك رحلة سعيدة", activeRideId + ":started");
    const changed = accepted !== rideWasAccepted;
    rideWasAccepted = accepted;
    rideStatus = s;
    saveRide();

    const fareNow = Number(d.fare || d["رقم الأجرة"]);
    if (fareNow && fareNow !== prices[tier]) {
      prices[tier] = fareNow;
      document.getElementById("sSumFare").textContent = App.fmtDinar(prices[tier]);
      saveRide();
    }

    gid("sCapBox").style.display = accepted ? "block" : "none";
    gid("sRushBtn").style.display = accepted ? "none" : "block";
    gid("sRushBanner").style.display = accepted ? "none" : "block";
    gid("sSearchTitle").textContent = accepted
      ? "الكابتن في الطريق إليك"
      : "البحث عن أقرب سائق " + RIDE_NAMES[tier];
    if (accepted) {
      withCaptainInfo(d, renderCaptainCard);
      if (d.captainId) startCaptainTracking(String(d.captainId));
      if (!chatUnsub) attachChat(activeRideId);
    }
    if (changed && step === "searching") drawRoute(!accepted);
  }

  function attachRideListener(id) {
    detachRideListener();
    const db = getDb();
    if (!db || !id) return;
    rideUnsub = db.collection("rides").doc(id).onSnapshot(function (doc) {
      if (id !== activeRideId) return;
      if (!doc.exists) {
        // لا نحذف الطلب المحلي إذا كانت النتيجة من الكاش فقط (انقطاع إنترنت)
        if (!doc.metadata.fromCache) { App.toast("لم يعد الطلب موجوداً"); finishRide(); }
        return;
      }
      applyRideStatus(doc.data());
    }, function () { /* أخطاء الشبكة: نُبقي الطلب كما هو */ });
  }

  document.getElementById("sOrderBtn").onclick = () => {
    if (ordering || activeRideId) return;
    const db = getDb();
    if (!db) { App.toast("تعذر الاتصال بالخدمة، تحقق من الإنترنت وحاول مجدداً"); return; }
    ordering = true;
    const fare = prices[tier];
    isRush = false;
    // معرّف الطلب يُنشأ محلياً: نغيّر الشاشة فوراً دون انتظار الشبكة، والكتابة في المجموعتين تتم بالتوازي
    const rid = db.collection("طلبات_الركوب").doc().id;
    let reg = {}; try { reg = JSON.parse(localStorage.getItem("saree_customer_reg") || "{}") || {}; } catch (_) {}
    let km = 0; try { km = kmBetween([pickupLat, pickupLng], [dropoffLat, dropoffLng]); } catch (_) {}
    const mainData = {
        "معرف العميل": localStorage.getItem("saree_user_uid") || "usr_saree",
        "من": pickupAddr, "إلى": dropoffAddr, "فئة الرحلة": RIDE_NAMES[tier],
        "رقم الأجرة": fare, fareText: fare.toLocaleString("en-US") + " د.ع",
        "مستعجل": false, "طريقة الدفع": payMethod === "wallet" ? "المحفظة" : "نقداً",
        "خصم أول رحلة": firstRidePct ? Math.max(0, (fullPrices[tier] || fare) - fare) : 0,
        "خيارات الرحلة": rideOpts, "الحالة": "معلق", status: "pending", "المرحلة": "pending",
        "إحداثيات العميل": new Array(pickupLat, pickupLng), "إحداثيات نقطة الإسقاط": new Array(dropoffLat, dropoffLng),
        "تم إنشاؤه في": new Date().toLocaleString("ar-IQ"), "الطابع الزمني": Date.now()
    };
    const rideData = {
          status: "pending", alive: Date.now(), customerCid: reg.cid || localStorage.getItem("saree_cid") || "", createdAt: Date.now(),
          pickupAddress: pickupAddr, dropoffAddress: dropoffAddr,
          pickupLat: pickupLat, pickupLng: pickupLng, dropoffLat: dropoffLat, dropoffLng: dropoffLng,
          fare: fare, distanceKm: km ? Math.round(km * 10) / 10 : null, etaMin: km ? Math.max(3, Math.round(km * 2.5)) : null,
          payment: payMethod === "wallet" ? "wallet" : "cash", rideClass: RIDE_NAMES[tier],
          originalFare: fullPrices[tier] || fare, discountAmount: firstRidePct ? Math.max(0, (fullPrices[tier] || fare) - fare) : 0, discountType: firstRidePct ? "first_ride_30" : "",
          customerId: localStorage.getItem("saree_user_uid") || "usr_saree",
          customerName: reg.name || "زبون", customerPhone: reg.phone || ""
    };
    activeRideId = rid;
    rideWasAccepted = false;
    rideStatus = "pending";
    saveRide();
    fillSearchSummary();
    setStep("searching");
    App.toast("جاري البحث عن أقرب سائق سريع...");
    const pMain = db.collection("طلبات_الركوب").doc(rid).set(mainData);
    const pRides = db.collection("rides").doc(rid).set(rideData).catch(function (e2) {
      App.toast("تعذر إشعار الكباتن: " + ((e2 && (e2.code || e2.message)) || "خطأ"));
    });
    Promise.all([pMain, pRides]).then(function () {
      if (activeRideId === rid) attachRideListener(rid);
      ordering = false;
    }).catch(function () {
      // فشل الإرسال: نعيد الزبون إلى شاشة الأسعار ليحاول من جديد
      if (activeRideId === rid) { clearRideStore(); activeRideId = null; rideStatus = "pending"; setStep("tiers"); }
      ordering = false;
      App.toast("تعذر إرسال الطلب، تحقق من الإنترنت وحاول مجدداً");
    });
  };

  document.getElementById("sRushBtn").onclick = function () {
    if (isRush || !activeRideId) return;
    const id = activeRideId, db = getDb(), oldFare = prices[tier], newFare = oldFare + RUSH_EXTRA;
    // الواجهة تستجيب فوراً، والإرسال يتم بالخلفية
    isRush = true;
    prices[tier] = newFare;
    fillSearchSummary();
    saveRide();
    App.toast("تمت إضافة مبلغ الاستعجال ⚡");
    if (!db) return;
    Promise.all([
      db.collection("طلبات_الركوب").doc(id).update({ "رقم الأجرة": newFare, fareText: newFare.toLocaleString("en-US") + " د.ع", "مستعجل": true }),
      db.collection("rides").doc(id).set({ fare: newFare, rush: true }, { merge: true })
    ]).catch(function () {
      if (activeRideId !== id) return;
      isRush = false;
      prices[tier] = oldFare;
      fillSearchSummary();
      saveRide();
      App.toast("تعذرت إضافة الاستعجال، حاول مجدداً");
    });
  };

  // الإلغاء بيد الزبون فقط — يظهر له اختيار سبب الإلغاء أولاً
  document.getElementById("sCancelBtn").onclick = () => {
    if (!activeRideId) { setStep("pickup"); return; }
    openCancelModal();
  };

  // عند فتح التطبيق: استرجاع الطلب الجاري ومراقبته حتى قبل فتح الشاشة
  (function hydrateActiveRide() {
    const saved = loadRide();
    if (saved) { restoreState(saved); attachRideListener(saved.id); }
  })();

  document.getElementById("sBackBtn").onclick = () => {
    if (step === "dropoff") setStep("pickup");
    else if (step === "pin" || step === "tiers") setStep("dropoff");
    else {
      if (activeRideId) App.toast("طلبك ما زال قائماً — ستجده عند العودة لطلب التكسي");
      App.closeAllOverlays();
    }
  };

  documen
