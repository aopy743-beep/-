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
    apiKey: "AIzaSyBeuinPd0RCMtsnUTMLhnulbh0NGMlKC4I",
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
  let rideOpts = { ac: true, luggage: false };
  let activeRideId = null;

  let sMap = null, pMarker = null, dMarker = null, rLine = null, pulseMarker = null;
  let progMove = false, geoTimer = null, sugTimer = null;

  // قاعدة معالم سريعة في بغداد لضمان ظهور اقتراحات فورية دائماً
  const BAGHDAD_PRESETS = [
    { name: "جامعة التراث", sub: "بغداد، المنصور", lat: 33.3095, lng: 44.3489 },
    { name: "جامعة بغداد - الجادرية", sub: "بغداد، الجادرية", lat: 33.2725, lng: 44.3782 },
    { name: "الجامعة المستنصرية", sub: "بغداد، شارع فلسطين", lat: 33.3642, lng: 44.4021 },
    { name: "مول المنصور", sub: "بغداد، المنصور - شارع 14 رمضان", lat: 33.3145, lng: 44.3418 },
    { name: "مول بغداد", sub: "بغداد، الحارثية", lat: 33.3112, lng: 44.3610 },
    { name: "شارع الاعظمية، ابي فراس الحمداني", sub: "بغداد، الاعظمية", lat: 33.3718, lng: 44.3615 },
    { name: "بغداد، صليخ", sub: "بغداد، صليخ", lat: 33.3852, lng: 44.3741 },
    { name: "مدينة الكاظمية المقدسة", sub: "بغداد، الكاظمية", lat: 33.3798, lng: 44.3375 },
    { name: "التاجي - طريق شمال بغداد", sub: "بغداد، التاجي", lat: 33.4285, lng: 44.2650 },
    { name: "ساحة التحرير", sub: "بغداد، الباب الشرقي", lat: 33.3278, lng: 44.4102 },
    { name: "مطار بغداد الدولي", sub: "بغداد، طريق المطار", lat: 33.2625, lng: 44.2346 },
    { name: "زيونة - شارع الربيعي", sub: "بغداد، زيونة", lat: 33.3256, lng: 44.4485 }
  ];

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
    .s-mcard { background: #fff; width: 100%; max-width: 480px; border-radius: 24px 24px 0 0; padding: 20px; }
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

    <div class="s-sheet">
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
        <div style="background:linear-gradient(135deg,#0D25E8,#1D4ED8);border-radius:16px;padding:12px;color:#fff;text-align:center;margin-bottom:10px">
          <div style="font-size:13px;font-weight:800">تريد طلبك ميتأخر؟</div>
          <span style="background:#FACC15;color:#111827;padding:2px 14px;border-radius:99px;font-size:12px;font-weight:900;display:inline-block;margin-top:4px">اطلب سوبر</span>
        </div>
        <h3 id="sSearchTitle" style="text-align:center;font-size:17px;font-weight:900;margin:8px 0 12px">البحث عن أقرب سائق سوبر</h3>
        <div id="sCapBox" style="display:none;background:#ECFDF5;border:1.5px solid #6EE7B7;border-radius:14px;padding:12px;margin-bottom:10px;text-align:right">
          <div style="font-size:12px;color:#065F46;font-weight:800">✓ تم قبول طلبك</div>
          <strong id="sCapName" style="display:block;font-size:15px;margin:4px 0"></strong>
          <span id="sCapCar" style="font-size:12px;color:#374151;font-weight:700"></span>
          <a id="sCapCall" href="#" style="display:block;margin-top:8px;background:#059669;color:#fff;text-align:center;padding:9px;border-radius:10px;font-weight:800;font-size:13px;text-decoration:none">📞 اتصال بالكابتن</a>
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
      const osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 19
      });
      let tileFallbackUsed = false;
      osmLayer.on("tileerror", function () {
        if (tileFallbackUsed) return;
        tileFallbackUsed = true;
        L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
          subdomains: "abcd",
          maxZoom: 19
        }).addTo(sMap);
      });
      osmLayer.addTo(sMap);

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

  function revGeo(lat, lng, cb) {
    clearTimeout(geoTimer);
    geoTimer = setTimeout(async () => {
      try {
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
    const disc = App.activePromoDiscount || 0;
    prices = {
      saver: Math.max(1500, base - disc),
      super: Math.max(2000, base + 500 - disc),
      plus: Math.max(2500, base + 1000 - disc)
    };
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
    } else if (s === "dropoff") {
      new Array(pMarker, dMarker, rLine, pulseMarker).forEach(l => l && sMap && sMap.removeLayer(l));
      if (sMap) {
        pMarker = L.marker(new Array(pickupLat, pickupLng)).addTo(sMap).bindPopup("نقطة الانطلاق");
        sMap.setView(new Array(pickupLat, pickupLng), 14);
      }
      document.getElementById("sStepDropoff").style.display = "block";
      pin.style.display = "none";
      gps.style.display = "none";
      renderSuggestions(BAGHDAD_PRESETS.slice(0, 4));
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
      const local = BAGHDAD_PRESETS.filter(function (p) {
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
    renderSuggestions(BAGHDAD_PRESETS.slice(0, 4));
    dropInput.focus();
  };
  dropInput.addEventListener("input", () => { clearDropBtn.style.display = dropInput.value.trim() ? "inline" : "none"; });

  attachPlaceSearch({
    input: dropInput,
    status: sugStatus,
    render: (items) => renderSuggestions(items, sugList),
    defaults: () => BAGHDAD_PRESETS.slice(0, 4),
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
    setStep("tiers");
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
    defaults: () => [],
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
    if (c === "SAREE20" || c === "BAGHDAD20") {
      App.activePromoDiscount = 500; calcFares();
      document.getElementById("sPromoMod").classList.remove("open"); App.toast("تم تطبيق خصم 500 دينار ✓");
    } else App.toast("رمز غير صالح (جرب SAREE20)");
  };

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

  function saveRide() {
    if (!activeRideId) return;
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({
        id: activeRideId, tier: tier, fare: prices[tier], rush: isRush, pay: payMethod,
        pickupAddr: pickupAddr, dropoffAddr: dropoffAddr,
        pickupLat: pickupLat, pickupLng: pickupLng, dropoffLat: dropoffLat, dropoffLng: dropoffLng,
        ts: Date.now()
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

  function detachRideListener() {
    if (rideUnsub) { try { rideUnsub(); } catch (_) {} rideUnsub = null; }
  }

  // إنهاء الطلب محلياً (اكتمل / أُلغي) والعودة لبداية الطلب
  function finishRide() {
    detachRideListener();
    clearRideStore();
    activeRideId = null;
    rideStatus = "pending";
    rideWasAccepted = false;
    isRush = false;
    const capBox = document.getElementById("sCapBox");
    if (capBox) capBox.style.display = "none";
    if (step === "searching") setStep("pickup");
  }

  function applyRideStatus(d) {
    const s = d.status || "pending";
    if (s === "completed") { App.toast("اكتملت رحلتك، شكراً لاستخدامك سريع ✓"); finishRide(); return; }
    if (s === "cancelled") { App.toast("تم إلغاء الطلب"); finishRide(); return; }

    const accepted = s !== "pending";
    if (accepted && !rideWasAccepted) App.toast("قبل الكابتن " + (d.captainName || "") + " طلبك 🚖");
    const changed = accepted !== rideWasAccepted;
    rideWasAccepted = accepted;
    rideStatus = s;

    if (d["رقم الأجرة"] && Number(d["رقم الأجرة"]) !== prices[tier]) {
      prices[tier] = Number(d["رقم الأجرة"]);
      document.getElementById("sSumFare").textContent = App.fmtDinar(prices[tier]);
      saveRide();
    }

    const capBox = document.getElementById("sCapBox");
    capBox.style.display = accepted ? "block" : "none";
    document.getElementById("sRushBtn").style.display = accepted ? "none" : "block";
    document.getElementById("sSearchTitle").textContent = accepted
      ? "الكابتن في الطريق إليك"
      : "البحث عن أقرب سائق " + RIDE_NAMES[tier];
    if (accepted) {
      document.getElementById("sCapName").textContent = d.captainName || "كابتن سريع";
      document.getElementById("sCapCar").textContent = d.captainCar || "";
      const call = document.getElementById("sCapCall");
      const ph = String(d.captainPhone || "").replace(/[^\d+]/g, "");
      call.href = ph ? "tel:" + ph : "#";
      call.style.display = ph ? "block" : "none";
    }
    if (changed && step === "searching") drawRoute(!accepted);
  }

  function attachRideListener(id) {
    detachRideListener();
    const db = getDb();
    if (!db || !id) return;
    rideUnsub = db.collection("طلبات_الركوب").doc(id).onSnapshot(function (doc) {
      if (id !== activeRideId) return;
      if (!doc.exists) {
        // لا نحذف الطلب المحلي إذا كانت النتيجة من الكاش فقط (انقطاع إنترنت)
        if (!doc.metadata.fromCache) { App.toast("لم يعد الطلب موجوداً"); finishRide(); }
        return;
      }
      applyRideStatus(doc.data());
    }, function () { /* أخطاء الشبكة: نُبقي الطلب كما هو */ });
  }

  document.getElementById("sOrderBtn").onclick = async () => {
    if (ordering || activeRideId) return;
    ordering = true;
    const fare = prices[tier];
    isRush = false;
    const db = getDb();
    try {
      if (!db) throw new Error("no-db");
      const ref = await db.collection("طلبات_الركوب").add({
        "معرف العميل": localStorage.getItem("saree_user_uid") || "usr_saree",
        "من": pickupAddr, "إلى": dropoffAddr, "فئة الرحلة": RIDE_NAMES[tier],
        "رقم الأجرة": fare, fareText: fare.toLocaleString("en-US") + " د.ع",
        "مستعجل": false, "طريقة الدفع": payMethod === "wallet" ? "المحفظة" : "نقداً",
        "خيارات الرحلة": rideOpts, "الحالة": "معلق", status: "pending", "المرحلة": "pending",
        "إحداثيات العميل": new Array(pickupLat, pickupLng), "إحداثيات نقطة الإسقاط": new Array(dropoffLat, dropoffLng),
        "تم إنشاؤه في": new Date().toLocaleString("ar-IQ"), "الطابع الزمني": Date.now()
      });
      activeRideId = ref.id;
    } catch (e) {
      ordering = false;
      App.toast("تعذر إرسال الطلب، تحقق من الإنترنت وحاول مجدداً");
      return;
    }
    rideWasAccepted = false;
    rideStatus = "pending";
    saveRide();
    fillSearchSummary();
    setStep("searching");
    attachRideListener(activeRideId);
    ordering = false;
    App.toast("جاري البحث عن أقرب سائق سريع...");
  };

  document.getElementById("sRushBtn").onclick = async function () {
    if (isRush || !activeRideId) return;
    const db = getDb();
    const newFare = prices[tier] + RUSH_EXTRA;
    try {
      if (db) {
        await db.collection("طلبات_الركوب").doc(activeRideId).update({
          "رقم الأجرة": newFare, fareText: newFare.toLocaleString("en-US") + " د.ع", "مستعجل": true
        });
      }
    } catch (e) { App.toast("تعذرت إضافة الاستعجال، حاول مجدداً"); return; }
    isRush = true;
    prices[tier] = newFare;
    fillSearchSummary();
    saveRide();
    App.toast("تمت إضافة مبلغ الاستعجال ⚡");
  };

  // الإلغاء بيد الزبون فقط
  document.getElementById("sCancelBtn").onclick = async () => {
    if (!activeRideId) { setStep("pickup"); return; }
    if (!confirm("هل تريد إلغاء الطلب؟")) return;
    const id = activeRideId;
    const db = getDb();
    detachRideListener();
    try {
      if (db) {
        await db.collection("طلبات_الركوب").doc(id).update({
          "الحالة": "ملغي", status: "cancelled", "المرحلة": "cancelled"
        });
      }
    } catch (e) {
      attachRideListener(id);
      App.toast("تعذر إلغاء الطلب الآن، تحقق من الإنترنت وحاول مجدداً");
      return;
    }
    finishRide();
    App.toast("تم إلغاء الطلب");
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

  document.getElementById("sAccBtn").onclick = () => {
    if (typeof App.openAccountScreen === "function") App.openAccountScreen();
    else { App.closeAllOverlays(); document.getElementById("pNavAccount")?.click(); }
  };
});
