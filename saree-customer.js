/* =====================================================================
   تكسي سريع - شاشة الزبون (الجزء 1 من 3)
   ===================================================================== */
window.addEventListener("load", function () {
  /* ---------- إعدادات عامة ---------- */
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyBeuinPd0RCMtsnUTMLhnulbh0NGMlKC4I",
    authDomain: "firebaseapp.com",
    projectId: "taxi-saree-d1227",
    storageBucket: "taxi-saree-d1227.firebasestorage.app",
    messagingSenderId: "502855369020",
    appId: "1:502855369020:web:e541f7f0e83790526d9e39"
  };

  const TILE_PRIMARY = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const TILE_FALLBACK = "https://arcgisonline.com{z}/{y}/{x}";
  const OSRM_URL = "https://project-osrm.org";
  const NOMINATIM_URL = "https://openstreetmap.org";
  const CUST_TRIP_KEY = "saree_cust_active_trip";

  const FARE_RATES = {
    "توفير": { base: 1500, perKm: 400, min: 2000 },
    "سوبر":  { base: 2000, perKm: 500, min: 2500 },
    "بلس":   { base: 3000, perKm: 700, min: 4000 }
  };

  const App = window.SareeApp || (window.SareeApp = {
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
  });

  /* ---------- الحالة ---------- */
  let custMap = null;
  let pickupPt = [App.BAGHDAD_LAT, App.BAGHDAD_LNG];
  let dropoffPt = null;
  let pickupLabel = "موقعي الحالي (بغداد)";
  let dropoffLabel = "";
  let selectedCat = "سوبر";
  let payMethod = "نقداً";
  let isRush = false;
  let routeKm = 0;
  let routeMin = 0;
  let fareAmount = 2500;

  let pickupMarker = null;
  let dropoffMarker = null;
  let routeLine = null;
  let captainsLayer = null;
  let activeCapMarker = null;

  let activeOrderId = null;
  let unsubOrderDoc = null;
  let unsubCapLoc = null;
  let unsubDrivers = null;
  let unsubChat = null;
  let pickMode = null; // "pickup" | "dropoff" | null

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

  async function ensureAuthUser() {
    try {
      if (typeof firebase === "undefined" || !firebase.auth) return null;
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      const auth = firebase.auth();
      if (auth.currentUser) return auth.currentUser;
      const cred = await auth.signInAnonymously();
      return cred.user;
    } catch (e) {
      console.warn("Firebase Auth:", e);
      return null;
    }
  }

  function distKm(a, b) {
    const R = 6371, rad = (x) => x * Math.PI / 180;
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  function validPt(p) {
    return Array.isArray(p) && p.length === 2 && isFinite(Number(p[0])) && isFinite(Number(p[1]));
  }

  function calcFare(km, cat, rush) {
    const cfg = FARE_RATES[cat] || FARE_RATES["سوبر"];
    let raw = cfg.base + (km * cfg.perKm);
    if (rush) raw *= 1.15;
    const rounded = Math.ceil(raw / 250) * 250;
    return Math.max(cfg.min, rounded);
  }

  function getCustomerProfile() {
    try {
      const p = JSON.parse(localStorage.getItem("saree_user_data") || "null");
      if (p) return p;
    } catch (_) {}
    return { name: "زبون سريع", phone: "07700000000" };
  }

  /* ---------- المسارات والبحث عن العناوين ---------- */
  async function osrmRoute(from, to) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 7000);
      const r = await fetch(OSRM_URL + from[1] + "," + from[0] + ";" + to[1] + "," + to[0] + "?overview=full&geometries=geojson", { signal: ctrl.signal });
      clearTimeout(t);
      const d = await r.json();
      const rt = d && d.routes && d.routes[0];
      if (rt && rt.geometry && rt.geometry.coordinates && rt.geometry.coordinates.length > 1) {
        const pts = rt.geometry.coordinates.map(c => [c[1], c[0]]);
        pts.push(to);
        return { pts, km: rt.distance / 1000, min: Math.max(1, Math.round(rt.duration / 60)), approx: false };
      }
    } catch (_) {}
    const km = distKm(from, to) * 1.3;
    return { pts: [from, to], km, min: Math.max(1, Math.round(km / 25 * 60)), approx: true };
  }

  async function reverseGeocode(lat, lng) {
    try {
      const r = await fetch(`${NOMINATIM_URL}/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=ar`);
      const d = await r.json();
      if (d && d.display_name) {
        return d.display_name.split(",").slice(0, 3).join("، ");
      }
    } catch (_) {}
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }

  async function searchPlaces(q) {
    if (!q || q.trim().length < 2) return [];
    try {
      const r = await fetch(`${NOMINATIM_URL}/search?format=json&q=${encodeURIComponent(q + " العراق")}&limit=6&accept-language=ar`);
      const arr = await r.json();
      return Array.isArray(arr) ? arr.map(it => ({
        name: it.display_name.split(",").slice(0, 3).join("، "),
        lat: Number(it.lat),
        lng: Number(it.lon)
      })) : [];
    } catch (_) { return []; }
  }
  /* ---------- التنسيقات ---------- */
  const st = document.createElement("style");
  st.textContent = `
    #sareeCustomerView {
      position: fixed; inset: 0; max-width: 480px; margin: 0 auto;
      background: #E5E7EB; z-index: 9000; display: flex; flex-direction: column; overflow: hidden;
    }
    #custFullMap { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }

    .u-top-bar {
      position: absolute; top: 14px; left: 14px; right: 14px; z-index: 500;
      display: flex; justify-content: space-between; align-items: center; pointer-events: none;
    }
    .u-sq-btn {
      pointer-events: auto; width: 44px; height: 44px; border-radius: 12px; background: #fff;
      border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 18px; font-weight: 900;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .u-cap-switch {
      pointer-events: auto; background: #111827; color: #fff; border: none; border-radius: 12px;
      padding: 10px 14px; font-size: 12px; font-weight: 900; box-shadow: 0 4px 12px rgba(0,0,0,.18);
      cursor: pointer; display: flex; align-items: center; gap: 6px;
    }

    .u-center-pin {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -100%);
      z-index: 450; font-size: 34px; pointer-events: none; display: none;
      filter: drop-shadow(0 4px 8px rgba(0,0,0,.35));
    }
    .u-center-pin.show { display: block; }
    .u-pick-confirm {
      position: absolute; top: 70px; left: 14px; right: 14px; z-index: 520; display: none;
      background: #0D25E8; color: #fff; border-radius: 14px; padding: 10px 14px;
      align-items: center; justify-content: space-between; gap: 8px; box-shadow: 0 6px 18px rgba(13,37,232,.35);
    }
    .u-pick-confirm.show { display: flex; }
    .u-pick-confirm button {
      background: #fff; color: #0D25E8; border: none; border-radius: 8px;
      padding: 6px 12px; font-weight: 900; font-size: 12px; cursor: pointer;
    }

    .u-gps-btn {
      position: absolute; right: 14px; bottom: 310px; z-index: 500; width: 42px; height: 42px;
      border-radius: 50%; border: none; background: #fff; box-shadow: 0 4px 12px rgba(0,0,0,.15);
      font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center;
    }

    .u-bottom-sheet {
      position: absolute; left: 0; right: 0; bottom: 0; z-index: 550; background: #fff;
      border-radius: 24px 24px 0 0; padding: 16px 16px 20px; box-shadow: 0 -8px 28px rgba(0,0,0,.16);
      max-height: 75vh; overflow-y: auto; text-align: right;
    }
    .u-loc-box {
      background: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 10px 12px; margin-bottom: 10px;
    }
    .u-loc-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 0; cursor: pointer;
    }
    .u-loc-row + .u-loc-row { border-top: 1px solid #E2E8F0; margin-top: 4px; padding-top: 10px; }
    .u-loc-txt { flex: 1; font-size: 13px; font-weight: 800; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .u-map-tag { background: #EFF6FF; color: #0D25E8; border: none; border-radius: 8px; padding: 4px 8px; font-size: 11px; font-weight: 900; cursor: pointer; }

    .u-cats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 10px 0; }
    .u-cat {
      border: 2px solid #E5E7EB; border-radius: 14px; padding: 10px 6px; text-align: center;
      cursor: pointer; background: #fff; transition: all .15s;
    }
    .u-cat.on { border-color: #0D25E8; background: #EFF6FF; }
    .u-cat strong { display: block; font-size: 13px; color: #111827; }
    .u-cat span { display: block; font-size: 11px; color: #059669; font-weight: 900; margin-top: 3px; }

    .u-opts { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 8px 0 12px; }
    .u-chip-btn {
      flex: 1; border: 1.5px solid #E5E7EB; background: #fff; border-radius: 10px;
      padding: 8px; font-size: 12px; font-weight: 800; cursor: pointer; color: #374151;
    }
    .u-chip-btn.on { border-color: #FF6B00; background: #FFF7ED; color: #C2410C; }

    .u-order-btn {
      width: 100%; background: #0D25E8; color: #fff; border: none; border-radius: 14px;
      padding: 14px; font-size: 15px; font-weight: 900; cursor: pointer;
    }
    .u-order-btn:disabled { background: #9CA3AF; cursor: not-allowed; }

    .u-search-modal {
      position: fixed; inset: 0; max-width: 480px; margin: 0 auto; background: #fff;
      z-index: 9800; display: none; flex-direction: column; padding: 16px; text-align: right;
    }
    .u-search-modal.open { display: flex; }
    .u-search-inp {
      width: 100%; border: 2px solid #0D25E8; border-radius: 12px; padding: 12px;
      font-size: 14px; font-weight: 800; margin: 10px 0;
    }
    .u-res-item {
      padding: 12px; border-bottom: 1px solid #F3F4F6; font-size: 13px; font-weight: 700; cursor: pointer;
    }
    .u-res-item:active { background: #EFF6FF; }

    .u-trip-card { display: none; }
    .u-trip-card.open { display: block; }
    .u-cap-box {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 12px; margin: 10px 0;
    }
    .u-chat-box { margin-top: 10px; border-top: 1px solid #E5E7EB; padding-top: 10px; display: none; }
    .u-chat-msgs { max-height: 110px; overflow-y: auto; background: #F8FAFC; border-radius: 10px; padding: 8px; margin-bottom: 8px; font-size: 12px; }
    .u-chat-row { display: flex; gap: 6px; }
    .u-chat-inp { flex: 1; border: 1.5px solid #D1D5DB; border-radius: 10px; padding: 8px 10px; font-size: 12px; font-weight: 700; }
  `;
  document.head.appendChild(st);

  /* ---------- بناء واجهة الزبون ---------- */
  const custView = document.createElement("div");
  custView.id = "sareeCustomerView";
  custView.innerHTML = `
    <div id="custFullMap"></div>
    <div class="u-center-pin" id="uCenterPin">📍</div>

    <div class="u-pick-confirm" id="uPickConfirm">
      <button type="button" id="uConfirmPinBtn">تأكيد الموقع ✓</button>
      <span id="uPickHint" style="font-size:12px;font-weight:800">حرّك الخريطة لتحديد الموقع</span>
    </div>

    <div class="u-top-bar">
      <button type="button" class="u-cap-switch" id="uGoCapBtn">🚖 وضع الكابتن</button>
      <button type="button" class="u-sq-btn" id="uLocateTopBtn" title="موقعي">🎯</button>
    </div>

    <button type="button" class="u-gps-btn" id="uGpsBtn" title="موقعي الحالي">🎯</button>

    <div class="u-bottom-sheet" id="uBottomSheet">
      <!-- وضع الحجز -->
      <div id="uBookingBox">
        <div class="u-loc-box">
          <div class="u-loc-row" id="uPickupRow">
            <button type="button" class="u-map-tag" id="uPickPickupMap">من الخريطة</button>
            <div class="u-loc-txt" id="uPickupTxt">🟠 موقعي الحالي (بغداد)</div>
          </div>
          <div class="u-loc-row" id="uDropoffRow">
            <button type="button" class="u-map-tag" id="uPickDropoffMap">من الخريطة</button>
            <div class="u-loc-txt" id="uDropoffTxt" style="color:#6B7280">🔵 إلى أين وجهتك؟ (اضغط للبحث)</div>
          </div>
        </div>

        <div id="uRouteSummary" style="display:none;justify-content:space-between;font-size:12px;font-weight:900;color:#1D4ED8;background:#EFF6FF;padding:8px 12px;border-radius:10px;margin-bottom:8px">
          <span id="uRouteEta">⏱ --</span>
          <span id="uRouteDist">📍 --</span>
        </div>

        <div class="u-cats" id="uCatsBox">
          <div class="u-cat" data-cat="توفير"><strong>🚗 توفير</strong><span id="uPriceEco">2,000 دينار</span></div>
          <div class="u-cat on" data-cat="سوبر"><strong>🚘 سوبر</strong><span id="uPriceSup">2,500 دينار</span></div>
          <div class="u-cat" data-cat="بلس"><strong>🚙 بلس</strong><span id="uPricePlus">4,000 دينار</span></div>
        </div>

        <div class="u-opts">
          <button type="button" class="u-chip-btn" id="uRushBtn">⚡ رحلة مستعجلة</button>
          <button type="button" class="u-chip-btn" id="uPayBtn">💵 الدفع: نقداً</button>
        </div>

        <button type="button" class="u-order-btn" id="uRequestRideBtn" disabled>حدد وجهتك لطلب التكسي</button>
      </div>

      <!-- وضع تتبع الرحلة الجارية -->
      <div class="u-trip-card" id="uTripBox">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <strong style="font-size:15px;color:#059669" id="uTripFare">2,500 دينار</strong>
          <strong style="font-size:14px;color:#0D25E8" id="uTripStatusTxt">🔍 جاري البحث عن أقرب كابتن...</strong>
        </div>

        <div class="u-cap-box" id="uCapInfoBox" style="display:none">
          <div style="display:flex;gap:6px">
            <a id="uCallCapBtn" href="tel:07700000000" style="width:40px;height:40px;border-radius:10px;background:#10B981;color:#fff;display:flex;align-items:center;justify-content:center;text-decoration:none;font-size:18px">📞</a>
            <button type="button" id="uToggleChatBtn" style="width:40px;height:40px;border-radius:10px;background:#0D25E8;color:#fff;border:none;font-size:18px;cursor:pointer">💬</button>
          </div>
          <div style="text-align:right;flex:1">
            <strong style="display:block;font-size:14px" id="uCapName">كابتن سريع</strong>
            <span style="font-size:12px;color:#4B5563" id="uCapCar">مركبة سريع • أبيض</span>
            <div style="font-size:11px;font-weight:900;color:#0D25E8;margin-top:2px" id="uCapPlate">رقم اللوحة: --</div>
          </div>
        </div>

        <div style="font-size:12px;font-weight:700;color:#374151;margin:6px 0" id="uTripRouteTxt">من: -- ← إلى: --</div>

        <div class="u-chat-box" id="uChatBox">
          <div class="u-chat-msgs" id="uChatMsgs"></div>
          <div class="u-chat-row">
            <input type="text" id="uChatInp" class="u-chat-inp" placeholder="اكتب رسالة للكابتن...">
            <button type="button" id="uChatSend" style="background:#0D25E8;color:#fff;border:none;border-radius:10px;padding:0 12px;font-weight:800;font-size:12px;cursor:pointer">إرسال</button>
          </div>
        </div>

        <button type="button" id="uCancelRideBtn" style="width:100%;margin-top:10px;background:#FEE2E2;color:#DC2626;border:none;border-radius:12px;padding:12px;font-weight:900;font-size:13px;cursor:pointer">إلغاء الرحلة ✕</button>
      </div>
    </div>

    <!-- نافذة البحث عن عنوان -->
    <div class="u-search-modal" id="uSearchModal">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <button type="button" id="uCloseSearch" style="background:none;border:none;font-size:20px;cursor:pointer">✕</button>
        <strong id="uSearchTitle">اختر الوجهة</strong>
      </div>
      <input type="text" class="u-search-inp" id="uSearchInp" placeholder="اكتب اسم المنطقة أو الشارع (مثلاً: المنصور، الكرادة...)">
      <div id="uSearchResults" style="overflow-y:auto;flex:1"></div>
    </div>
  `;
  document.body.appendChild(custView);

  /* ---------- تهيئة الخريطة ---------- */
  function initCustMap() {
    if (custMap || typeof L === "undefined") return;
    custMap = L.map("custFullMap", { zoomControl: false, attributionControl: false }).setView(pickupPt, 15);
    const primary = L.tileLayer(TILE_PRIMARY, { maxZoom: 19, subdomains: "abc" }).addTo(custMap);
    primary.on("tileerror", function () {
      custMap.removeLayer(primary);
      L.tileLayer(TILE_FALLBACK, { maxZoom: 19 }).addTo(custMap);
    });

    captainsLayer = L.layerGroup().addTo(custMap);
    pickupMarker = L.marker(pickupPt, {
      icon: L.divIcon({ className: "", html: '<div style="font-size:28px">🟠</div>', iconSize: [28, 28], iconAnchor: [14, 14] })
    }).addTo(custMap);

    locateUser();
    listenOnlineCaptains();
  }

  function locateUser() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async function (pos) {
      pickupPt = [pos.coords.latitude, pos.coords.longitude];
      if (pickupMarker) pickupMarker.setLatLng(pickupPt);
      if (custMap && !activeOrderId) custMap.setView(pickupPt, 16);
      pickupLabel = await reverseGeocode(pickupPt[0], pickupPt[1]);
      $("uPickupTxt").textContent = "🟠 " + pickupLabel;
      if (dropoffPt) refreshRouteAndFares();
    }, function () {}, { enableHighAccuracy: true, timeout: 10000 });
  }

  function listenOnlineCaptains() {
    const db = getDb();
    if (!db) return;
    if (unsubDrivers) unsubDrivers();
    unsubDrivers = db.collection("captain_locations").where("online", "==", true).onSnapshot(function (snap) {
      if (!captainsLayer) return;
      captainsLayer.clearLayers();
      if (activeOrderId) return; // أثناء الرحلة نعرض كابتن الرحلة فقط
      const now = Date.now();
      snap.forEach(function (d) {
        const c = d.data() || {};
        if (!isFinite(c.lat) || !isFinite(c.lng)) return;
        if (c.ts && now - c.ts > 120000) return; // تجاهل المتوقفين لأكثر من دقيقتين
        L.marker([c.lat, c.lng], {
          icon: L.divIcon({ className: "", html: '<div style="font-size:24px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))">🚖</div>', iconSize: [26, 26], iconAnchor: [13, 13] })
        }).addTo(captainsLayer);
      });
    }, function () {});
    }
          /* ---------- تحديث المسار والأسعار ---------- */
  async function refreshRouteAndFares() {
    if (!dropoffPt || !custMap) return;
    if (dropoffMarker) dropoffMarker.setLatLng(dropoffPt);
    else {
      dropoffMarker = L.marker(dropoffPt, {
        icon: L.divIcon({ className: "", html: '<div style="font-size:28px">🏁</div>', iconSize: [28, 28], iconAnchor: [14, 24] })
      }).addTo(custMap);
    }

    const r = await osrmRoute(pickupPt, dropoffPt);
    routeKm = r.km;
    routeMin = r.min;

    if (routeLine) custMap.removeLayer(routeLine);
    routeLine = L.polyline(r.pts, { color: "#0D25E8", weight: 5, opacity: 0.9 }).addTo(custMap);
    custMap.fitBounds(L.latLngBounds([pickupPt, dropoffPt]), { paddingTopLeft: [40, 80], paddingBottomRight: [40, 320], maxZoom: 16 });

    $("uRouteSummary").style.display = "flex";
    $("uRouteDist").textContent = "📍 المسافة: " + r.km.toFixed(1) + " كم";
    $("uRouteEta").textContent = "⏱ المدة التقديرية: " + r.min + " دقيقة";

    updateCategoryPrices();
  }

  function updateCategoryPrices() {
    const pEco = calcFare(routeKm, "توفير", isRush);
    const pSup = calcFare(routeKm, "سوبر", isRush);
    const pPlus = calcFare(routeKm, "بلس", isRush);
    $("uPriceEco").textContent = App.fmtDinar(pEco);
    $("uPriceSup").textContent = App.fmtDinar(pSup);
    $("uPricePlus").textContent = App.fmtDinar(pPlus);

    fareAmount = selectedCat === "توفير" ? pEco : selectedCat === "بلس" ? pPlus : pSup;
    const btn = $("uRequestRideBtn");
    if (dropoffPt) {
      btn.disabled = false;
      btn.textContent = "اطلب تكسي (" + selectedCat + ") • " + App.fmtDinar(fareAmount);
    } else {
      btn.disabled = true;
      btn.textContent = "حدد وجهتك لطلب التكسي";
    }
  }

  /* ---------- اختيار الفئة والخيارات ---------- */
  $("uCatsBox").addEventListener("click", function (e) {
    const card = e.target.closest(".u-cat");
    if (!card) return;
    document.querySelectorAll(".u-cat").forEach(c => c.classList.remove("on"));
    card.classList.add("on");
    selectedCat = card.getAttribute("data-cat") || "سوبر";
    updateCategoryPrices();
  });

  $("uRushBtn").onclick = function () {
    isRush = !isRush;
    $("uRushBtn").classList.toggle("on", isRush);
    updateCategoryPrices();
  };

  $("uPayBtn").onclick = function () {
    payMethod = payMethod === "نقداً" ? "زين كاش" : "نقداً";
    $("uPayBtn").textContent = "💵 الدفع: " + payMethod;
  };

  /* ---------- البحث عن العناوين وتحديدها من الخريطة ---------- */
  let searchTarget = "dropoff";
  let searchTimer = null;

  function openSearchModal(target) {
    searchTarget = target;
    $("uSearchTitle").textContent = target === "pickup" ? "حدد نقطة الانطلاق" : "إلى أين وجهتك؟";
    $("uSearchInp").value = "";
    $("uSearchResults").innerHTML = "";
    $("uSearchModal").classList.add("open");
    setTimeout(() => $("uSearchInp").focus(), 100);
  }

  $("uPickupRow").onclick = function (e) { if (!e.target.closest("button")) openSearchModal("pickup"); };
  $("uDropoffRow").onclick = function (e) { if (!e.target.closest("button")) openSearchModal("dropoff"); };
  $("uCloseSearch").onclick = function () { $("uSearchModal").classList.remove("open"); };

  $("uSearchInp").addEventListener("input", function () {
    clearTimeout(searchTimer);
    const q = this.value;
    searchTimer = setTimeout(async function () {
      const list = await searchPlaces(q);
      $("uSearchResults").innerHTML = list.length ? list.map((it, idx) =>
        `<div class="u-res-item" data-idx="${idx}" data-lat="${it.lat}" data-lng="${it.lng}" data-name="${esc(it.name)}">📍 ${esc(it.name)}</div>`
      ).join("") : '<div style="padding:16px;color:#6B7280;font-size:13px">اكتب اسم المنطقة أو المعلم للبحث...</div>';
    }, 400);
  });

  $("uSearchResults").addEventListener("click", function (e) {
    const it = e.target.closest(".u-res-item");
    if (!it) return;
    const pt = [Number(it.getAttribute("data-lat")), Number(it.getAttribute("data-lng"))];
    const name = it.getAttribute("data-name");
    $("uSearchModal").classList.remove("open");
    if (searchTarget === "pickup") {
      pickupPt = pt; pickupLabel = name;
      if (pickupMarker) pickupMarker.setLatLng(pickupPt);
      $("uPickupTxt").textContent = "🟠 " + pickupLabel;
    } else {
      dropoffPt = pt; dropoffLabel = name;
      $("uDropoffTxt").textContent = "🔵 " + dropoffLabel;
      $("uDropoffTxt").style.color = "#111827";
    }
    if (dropoffPt) refreshRouteAndFares();
    else if (custMap) custMap.setView(pt, 16);
  });

  function startMapPick(mode) {
    pickMode = mode;
    $("uCenterPin").classList.add("show");
    $("uPickConfirm").classList.add("show");
    $("uPickHint").textContent = mode === "pickup" ? "حرّك الخريطة لتحديد نقطة الانطلاق" : "حرّك الخريطة لتحديد نقطة الوصول";
  }

  $("uPickPickupMap").onclick = function (e) { e.stopPropagation(); startMapPick("pickup"); };
  $("uPickDropoffMap").onclick = function (e) { e.stopPropagation(); startMapPick("dropoff"); };

  $("uConfirmPinBtn").onclick = async function () {
    if (!custMap || !pickMode) return;
    const c = custMap.getCenter();
    const pt = [c.lat, c.lng];
    const addr = await reverseGeocode(c.lat, c.lng);
    if (pickMode === "pickup") {
      pickupPt = pt; pickupLabel = addr;
      if (pickupMarker) pickupMarker.setLatLng(pickupPt);
      $("uPickupTxt").textContent = "🟠 " + pickupLabel;
    } else {
      dropoffPt = pt; dropoffLabel = addr;
      $("uDropoffTxt").textContent = "🔵 " + dropoffLabel;
      $("uDropoffTxt").style.color = "#111827";
    }
    pickMode = null;
    $("uCenterPin").classList.remove("show");
    $("uPickConfirm").classList.remove("show");
    if (dropoffPt) refreshRouteAndFares();
  };

  /* ---------- إنشاء طلب رحلة ---------- */
  $("uRequestRideBtn").onclick = async function () {
    if (!dropoffPt) { App.toast("يرجى تحديد نقطة الوصول أولاً"); return; }
    const db = getDb();
    if (!db) { App.toast("تعذر الاتصال بالخادم"); return; }

    const btn = $("uRequestRideBtn");
    btn.disabled = true;
    btn.textContent = "جاري إرسال الطلب...";

    const user = await ensureAuthUser();
    if (!user) {
      btn.disabled = false;
      updateCategoryPrices();
      App.toast("تعذر التحقق من تسجيل الدخول، حاول مجدداً");
      return;
    }

    const cust = getCustomerProfile();
    const payload = {
      status: "searching",
      "الحالة": "قيد البحث",
      "المرحلة": "searching",
      customerAuthUid: user.uid,
      customerName: cust.name || "زبون سريع",
      customerPhone: cust.phone || "07700000000",
      "من": pickupLabel,
      "إلى": dropoffLabel,
      "إحداثيات العميل": [Number(pickupPt[0]), Number(pickupPt[1])],
      "إحداثيات نقطة الإسقاط": [Number(dropoffPt[0]), Number(dropoffPt[1])],
      "فئة الرحلة": selectedCat,
      "رقم الأجرة": Number(fareAmount),
      "طريقة الدفع": payMethod,
      "مستعجل": Boolean(isRush),
      distanceKm: Number(routeKm.toFixed(2)),
      createdAt: Date.now()
    };

    try {
      const docRef = await db.collection("طلبات_الركوب").add(payload);
      activeOrderId = docRef.id;
      localStorage.setItem(CUST_TRIP_KEY, JSON.stringify({ id: activeOrderId }));
      App.toast("تم إرسال طلبك! جاري البحث عن أقرب كابتن...");
      enterCustomerTripMode(activeOrderId, payload);
    } catch (e) {
      console.error(e);
      btn.disabled = false;
      updateCategoryPrices();
      App.toast("تعذر إرسال الطلب، تحقق من الصلاحيات أو الإنترنت");
    }
  };

  /* ---------- متابعة الرحلة الجارية ---------- */
  function enterCustomerTripMode(orderId, initialData) {
    activeOrderId = orderId;
    $("uBookingBox").style.display = "none";
    $("uTripBox").classList.add("open");
    $("uTripFare").textContent = App.fmtDinar(initialData["رقم الأجرة"] || fareAmount);
    $("uTripRouteTxt").textContent = "من: " + (initialData["من"] || pickupLabel) + " ← إلى: " + (initialData["إلى"] || dropoffLabel);

    watchCustomerOrder(orderId);
    attachCustomerChat(orderId);
  }

  function exitCustomerTripMode() {
    if (unsubOrderDoc) { try { unsubOrderDoc(); } catch (_) {} unsubOrderDoc = null; }
    if (unsubCapLoc) { try { unsubCapLoc(); } catch (_) {} unsubCapLoc = null; }
    if (unsubChat) { try { unsubChat(); } catch (_) {} unsubChat = null; }
    if (activeCapMarker && custMap) { custMap.removeLayer(activeCapMarker); activeCapMarker = null; }
    activeOrderId = null;
    localStorage.removeItem(CUST_TRIP_KEY);

    $("uTripBox").classList.remove("open");
    $("uCapInfoBox").style.display = "none";
    $("uChatBox").style.display = "none";
    $("uBookingBox").style.display = "block";
    updateCategoryPrices();
    listenOnlineCaptains();
  }

  function watchCustomerOrder(orderId) {
    const db = getDb();
    if (!db) return;
    if (unsubOrderDoc) unsubOrderDoc();
    unsubOrderDoc = db.collection("طلبات_الركوب").doc(orderId).onSnapshot(function (doc) {
      if (!doc.exists) { exitCustomerTripMode(); return; }
      const d = doc.data() || {};
      const st = d.status;

      if (st === "searching") {
        $("uTripStatusTxt").textContent = "🔍 جاري البحث عن أقرب كابتن...";
        $("uCapInfoBox").style.display = "none";
      } else if (st === "accepted" || st === "started") {
        $("uTripStatusTxt").textContent = st === "started" ? "🟠 الرحلة جارية الآن نحو وجهتك" : "🚖 الكابتن في الطريق إليك";
        $("uCapInfoBox").style.display = "flex";
        $("uCapName").textContent = d.captainName || "كابتن سريع";
        $("uCapCar").textContent = (d.carType || d.captainCar || "مركبة سريع") + " • " + (d.carColor || "");
        $("uCapPlate").textContent = "رقم اللوحة: " + (d.plateNumber || "--");
        $("uCallCapBtn").href = "tel:" + (d.captainPhone || "07700000000");
        if (d.captainId) trackAssignedCaptain(d.captainId);
      } else if (st === "completed") {
        App.toast("الحمد لله على السلامة! اكتملت رحلتك ✓");
        exitCustomerTripMode();
      } else if (st === "cancelled") {
        App.toast("تم إلغاء الرحلة");
        exitCustomerTripMode();
      }
    }, function () {});
  }

  function trackAssignedCaptain(capId) {
    if (unsubCapLoc) return;
    const db = getDb();
    if (!db) return;
    unsubCapLoc = db.collection("captain_locations").doc(capId).onSnapshot(function (doc) {
      if (!doc.exists || !custMap) return;
      const c = doc.data() || {};
      if (!isFinite(c.lat) || !isFinite(c.lng)) return;
      const pos = [c.lat, c.lng];
      if (!activeCapMarker) {
        activeCapMarker = L.marker(pos, {
          icon: L.divIcon({ className: "", html: '<div style="font-size:32px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.4))">🚘</div>', iconSize: [34, 34], iconAnchor: [17, 17] })
        }).addTo(custMap);
      } else {
        activeCapMarker.setLatLng(pos);
      }
    }, function () {});
  }

  /* ---------- الدردشة مع الكابتن ---------- */
  function attachCustomerChat(rideId) {
    const db = getDb();
    const msgsEl = $("uChatMsgs");
    if (!db || !msgsEl) return;
    if (unsubChat) unsubChat();
    unsubChat = db.collection("rides").doc(rideId).collection("messages").orderBy("createdAt", "asc").onSnapshot(function (snap) {
      msgsEl.innerHTML = "";
      snap.forEach(function (d) {
        const m = d.data() || {};
        const row = document.createElement("div");
        row.style.cssText = "padding:5px 8px;border-radius:8px;margin-bottom:5px;font-weight:700;background:" + (m.sender === "customer" ? "#EFF6FF" : "#F3F4F6");
        row.textContent = (m.sender === "customer" ? "أنت: " : "الكابتن: ") + (m.text || "");
        msgsEl.appendChild(row);
      });
      msgsEl.scrollTop = msgsEl.scrollHeight;
    }, function () {});
  }

  $("uToggleChatBtn").onclick = function () {
    const box = $("uChatBox");
    box.style.display = box.style.display === "none" ? "block" : "none";
  };

  $("uChatSend").onclick = async function () {
    const inp = $("uChatInp");
    const text = inp ? inp.value.trim() : "";
    if (!text || !activeOrderId) return;
    inp.value = "";
    const db = getDb();
    if (!db) return;
    await ensureAuthUser();
    try {
      await db.collection("rides").doc(activeOrderId).collection("messages").add({
        sender: "customer",
        text: text,
        createdAt: Date.now()
      });
    } catch (_) {}
  };

  /* ---------- إلغاء الرحلة واسترجاعها ---------- */
  $("uCancelRideBtn").onclick = async function () {
    if (!activeOrderId) return;
    if (!confirm("هل أنت متأكد من إلغاء الرحلة؟")) return;
    const db = getDb();
    if (!db) return;
    await ensureAuthUser();
    try {
      await db.collection("طلبات_الركوب").doc(activeOrderId).update({
        status: "cancelled",
        "الحالة": "ملغي",
        cancelReason: "إلغاء من قبل الزبون",
        cancelledAt: Date.now()
      });
      exitCustomerTripMode();
    } catch (e) {
      App.toast("تعذر إلغاء الرحلة حالياً");
    }
  };

  async function resumeCustomerTrip() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(CUST_TRIP_KEY) || "null"); } catch (_) {}
    if (!saved || !saved.id) return;
    const db = getDb();
    if (!db) return;
    await ensureAuthUser();
    try {
      const snap = await db.collection("طلبات_الركوب").doc(saved.id).get();
      if (!snap.exists) { localStorage.removeItem(CUST_TRIP_KEY); return; }
      const d = snap.data() || {};
      if (d.status === "searching" || d.status === "accepted" || d.status === "started") {
        if (validPt(d["إحداثيات العميل"])) pickupPt = d["إحداثيات العميل"];
        if (validPt(d["إحداثيات نقطة الإسقاط"])) dropoffPt = d["إحداثيات نقطة الإسقاط"];
        enterCustomerTripMode(saved.id, d);
      } else {
        localStorage.removeItem(CUST_TRIP_KEY);
      }
    } catch (_) {}
  }

  /* ---------- أزرار التنقل ---------- */
  $("uGpsBtn").onclick = locateUser;
  $("uLocateTopBtn").onclick = locateUser;
  $("uGoCapBtn").onclick = function () {
    if (typeof App.openCaptainScreen === "function") App.openCaptainScreen();
  };

  /* ---------- تشغيل مبدئي ---------- */
  ensureAuthUser().then(function () {
    initCustMap();
    resumeCustomerTrip();
  });
});
      
