document.addEventListener("DOMContentLoaded", function () {
  const shell = document.querySelector(".app-shell");
  if (!shell) return;

  // 1. إعدادات Firebase لمشروع ساري تاكسي
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyBeuinPd0RCMtsnUTMLhnulbh0NGMlKC4I",
    authDomain: "taxi-saree-d1227.firebaseapp.com",
    databaseURL: "https://firebasedatabase.app",
    projectId: "taxi-saree-d1227",
    storageBucket: "taxi-saree-d1227.firebasestorage.app",
    messagingSenderId: "502855369020",
    appId: "1:502855369020:web:e541f7f0e83790526d9e39",
    measurementId: "G-N9DG0PRING"
  };

  const RIDES_COLLECTION = "طلبات_الركوب";
  const OWNER_ACCOUNT_ID = "owner_main_account";
  const CAPTAIN_COMMISSION_RATE = 0.0;
  const ACCEPT_WINDOW_SECONDS = 30;
  const BAGHDAD_CENTER = [33.3152, 44.3661];

  const PRIMARY_TILE_URL = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
  const FALLBACK_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

  const RIDE_STAGES = {
    pending: {
      step: 1,
      statusAr: "معلق",
      label: "1️⃣ بانتظار قبول الكابتن"
    },
    accepted: {
      step: 2,
      statusAr: "مقبول",
      label: "2️⃣ الكابتن في الطريق إلى نقطة الانطلاق"
    },
    in_progress: {
      step: 3,
      statusAr: "جاري التنفيذ",
      label: "3️⃣ تم ركوب الزبون — الرحلة جارية إلى الوجهة"
    },
    completed: {
      step: 4,
      statusAr: "مكتمل",
      label: "4️⃣ تم الوصول وإتمام الرحلة"
    },
    cancelled: {
      step: 0,
      statusAr: "ملغي",
      label: "❌ تم إلغاء الطلب"
    }
  };

  let db = null;
  let currentCaptainBalance = 0;
  let currentUserBalance = 0;
  let payLaterEnabledCloud = false;

  let liveMapPickupCoords = null;
  let liveMapDropoffCoords = null;
  let liveCaptainCoords = [...BAGHDAD_CENTER];
  let captainWatchId = null;
  let unsubscribeCustomerActiveRide = null;

  function hasCloudConfig() {
    return typeof FIREBASE_CONFIG.apiKey === "string" && FIREBASE_CONFIG.apiKey !== "YOUR_API_KEY";
  }

  function loadExternalScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("تعذر تحميل السكربت: " + src));
      document.head.appendChild(s);
    });
  }

  async function ensureFirestore() {
    if (db) return db;
    if (!hasCloudConfig()) return null;

    if (typeof firebase === "undefined") {
      await loadExternalScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
    }
    if (typeof firebase.firestore === "undefined") {
      await loadExternalScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js");
    }

    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(FIREBASE_CONFIG);
    db = firebase.firestore(app);
    return db;
  }

  function getUserId() {
    let uid = localStorage.getItem("saree_user_uid");
    if (!uid) {
      uid = "usr_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
      localStorage.setItem("saree_user_uid", uid);
    }
    return uid;
  }

  function getCaptainProfile() {
    return JSON.parse(localStorage.getItem("saree_cap_data") || "null") || {
      name: "كابتن ساري",
      phone: "07700000000",
      car: "مركبة مسجلة"
    };
  }

  function getCaptainWalletId() {
    const cap = getCaptainProfile();
    if (cap && cap.phone) {
      const cleanPhone = String(cap.phone).replace(/[^\d]/g, "");
      if (cleanPhone.length >= 6) return "cap_" + cleanPhone;
    }
    return "cap_default_saree";
  }
    const cap = getCaptainProfile();
    if (cap && cap.capId) return cap.capId; // المعرّف الثابت المحجوز عند التسجيل
    if (cap && cap.phone) {
  function getActivePurchaseWalletBalance() {
    const isCaptainRole = Boolean(localStorage.getItem("saree_cap_data"));
    if (isCaptainRole && currentCaptainBalance > 0) {
      return currentCaptainBalance;
    }
    return Math.max(currentCaptainBalance, currentUserBalance);
  }

  function notify(msg) {
    if (typeof showToast === "function") {
      showToast(msg);
    } else {
      alert(msg);
    }
  }

  function formatIQD(amount) {
    return Number(amount || 0).toLocaleString() + " د.ع";
  }

  function parseFareAmount(textOverride) {
    const fareEl = document.getElementById("fareAmount");
    const raw = typeof textOverride === "string" ? textOverride : (fareEl ? fareEl.textContent : "");
    const digitsOnly = (raw || "").replace(/[^\d]/g, "");
    return Number(digitsOnly || 0);
  }

  function normalizeFareText(rawText, fallbackAmount) {
    const num = parseFareAmount(rawText) || Number(fallbackAmount || 5000);
    return formatIQD(num);
  }

  function getStageMeta(statusRaw) {
    const s = String(statusRaw || "").trim();
    if (s === "in_progress" || s === "جاري التنفيذ") return { key: "in_progress", ...RIDE_STAGES.in_progress };
    if (s === "accepted" || s === "مقبول") return { key: "accepted", ...RIDE_STAGES.accepted };
    if (s === "completed" || s === "مكتمل") return { key: "completed", ...RIDE_STAGES.completed };
    if (s === "cancelled" || s === "ملغي") return { key: "cancelled", ...RIDE_STAGES.cancelled };
    return { key: "pending", ...RIDE_STAGES.pending };
  }

  function cleanLocationLabel(rawStr, fallbackLabel) {
    if (!rawStr || typeof rawStr !== "string") return fallbackLabel;
    const cleaned = rawStr
      .replace(/\(?\s*-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+\s*\)?/g, "")
      .replace(/^["'\s:،-]+|["'\s:،-]+$/g, "")
      .trim();
    return cleaned || fallbackLabel;
  }

  function normalizeRideDoc(doc) {
    const d = doc.data() || {};
    const fareNum = Number(d["رقم الأجرة"] ?? d.fareNumber ?? parseFareAmount(d.fareText) ?? 5000);
    const stageMeta = getStageMeta(d["المرحلة"] || d.stage || d["الحالة"] || d.status);

    const fromVal = cleanLocationLabel(d["من"] || d.from, "نقطة الانطلاق - بغداد");
    const toVal = cleanLocationLabel(d["إلى"] || d.to, "الوجهة - بغداد");

    const cCoords = Array.isArray(d["إحداثيات العميل"]) && d["إحداثيات العميل"].length === 2
      ? [Number(d["إحداثيات العميل"][0]), Number(d["إحداثيات العميل"][1])]
      : (Array.isArray(d.customerCoords) && d.customerCoords.length === 2
          ? [Number(d.customerCoords[0]), Number(d.customerCoords[1])]
          : null);

    const dCoords = Array.isArray(d["إحداثيات نقطة الإسقاط"]) && d["إحداثيات نقطة الإسقاط"].length === 2
      ? [Number(d["إحداثيات نقطة الإسقاط"][0]), Number(d["إحداثيات نقطة الإسقاط"][1])]
      : (Array.isArray(d.dropoffCoords) && d.dropoffCoords.length === 2
          ? [Number(d.dropoffCoords[0]), Number(d.dropoffCoords[1])]
          : null);

    return {
      id: doc.id,
      customerId: d["معرف العميل"] || d.customerId || "",
      from: fromVal,
      to: toVal,
      fareNumber: fareNum,
      fareText: formatIQD(fareNum),
      paymentMethod: d["طريقة الدفع"] || d.paymentMethod || "نقداً",
      paidFromWallet: Boolean(d["مدفوع من المحفظة"] ?? d.paidFromWallet ?? false),
      status: stageMeta.key,
      stageLabel: d["وصف المرحلة"] || stageMeta.label,
      stageStep: stageMeta.step,
      captainName: d.captainName || d["اسم الكابتن"] || "",
      captainPhone: d.captainPhone || d["هاتف الكابتن"] || "",
      captainCar: d.captainCar || d["مركبة الكابتن"] || "",
      customerCoords: cCoords,
      dropoffCoords: dCoords,
      timestamp: Number(d["الطابع الزمني"] ?? d.timestamp ?? 0),
      isDemo: false
    };
  }

  function generateVoucherCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const seg = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
    return `SR-${seg()}-${seg()}-${seg()}`;
  }

  // خريطة ذكية محدثة مع احتياطي تلقائي لبلاط الخريطة
  function addSmartMapTiles(mapInstance) {
    if (!mapInstance || typeof L === "undefined") return;
    let fallbackAdded = false;
    const primaryLayer = L.tileLayer(PRIMARY_TILE_URL, {
      attribution: "© CartoDB © OpenStreetMap",
      subdomains: "abcd",
      maxZoom: 19
    });
    primaryLayer.on("tileerror", function () {
      if (fallbackAdded) return;
      fallbackAdded = true;
      try { mapInstance.removeLayer(primaryLayer); } catch (_) {}
      L.tileLayer(FALLBACK_TILE_URL, {
        attribution: "© OpenStreetMap",
        maxZoom: 19
      }).addTo(mapInstance);
    });
    primaryLayer.addTo(mapInstance);
  }

  function haversineDistanceKm(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 2 || b.length !== 2) return 0;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b[0] - a[0]);
    const dLon = toRad(b[1] - a[1]);
    const lat1 = toRad(a[0]);
    const lat2 = toRad(b[0]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  // تتبع موقع سيارة الكابتن الحي
  function startCaptainLiveLocationTracking(onUpdate) {
    if (navigator.geolocation && captainWatchId === null) {
      captainWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          liveCaptainCoords = [
            Number(pos.coords.latitude.toFixed(6)),
            Number(pos.coords.longitude.toFixed(6))
          ];
          if (typeof onUpdate === "function") onUpdate(liveCaptainCoords);
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 6000 }
      );
    }
  }

  // 2. استخراج الإحداثيات الحقيقية من الخريطة أو النص أو البحث الجغرافي في بغداد
  function normalizeCoordPair(val) {
    if (!val) return null;
    if (Array.isArray(val) && val.length === 2 && !isNaN(val[0]) && !isNaN(val[1])) {
      return [Number(val[0]), Number(val[1])];
    }
    if (typeof val.lat === "number" && typeof val.lng === "number") {
      return [val.lat, val.lng];
    }
    if (typeof val.lat === "function" && typeof val.lng === "function") {
      return [val.lat(), val.lng()];
    }
    return null;
  }

  function extractCoordsFromText(txt) {
    if (!txt) return null;
    const m = String(txt).match(/(-?\d{2}\.\d+)\s*,\s*(-?\d{2}\.\d+)/);
    if (m) {
      return [Number(m[1]), Number(m[2])];
    }
    return null;
  }

  function scanCustomerMapMarkers() {
    const gPick = normalizeCoordPair(window.pickupLatLng || window.sareePickupCoords || window.pickupMarker?.getLatLng?.());
    const gDrop = normalizeCoordPair(window.dropoffLatLng || window.sareeDropoffCoords || window.dropoffMarker?.getLatLng?.());
    if (gPick) liveMapPickupCoords = gPick;
    if (gDrop) liveMapDropoffCoords = gDrop;

    if ((!liveMapPickupCoords || !liveMapDropoffCoords) && window.map && typeof window.map.eachLayer === "function") {
      const foundMarkers = [];
      window.map.eachLayer((layer) => {
        if (layer && typeof layer.getLatLng === "function" && layer._icon) {
          const ll = layer.getLatLng();
          if (ll && typeof ll.lat === "number" && typeof ll.lng === "number") {
            foundMarkers.push([ll.lat, ll.lng]);
          }
        }
      });
      if (!liveMapPickupCoords && foundMarkers[0]) liveMapPickupCoords = foundMarkers[0];
      if (!liveMapDropoffCoords && foundMarkers[1]) liveMapDropoffCoords = foundMarkers[1];
    }
  }

  function attachCustomerMapTracker() {
    if (!window.map) return;
    if (!window.map.__sareeSmartTiles) {
      window.map.__sareeSmartTiles = true;
      addSmartMapTiles(window.map);
    }
    if (window.map.__sareeTracked) return;
    window.map.__sareeTracked = true;

    window.map.on("click", function (e) {
      if (!e || !e.latlng) return;
      const clicked = [Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))];
      const activeEl = document.activeElement;
      if (activeEl && activeEl.id === "dropoffInput") {
        liveMapDropoffCoords = clicked;
      } else if (!liveMapPickupCoords) {
        liveMapPickupCoords = clicked;
      } else {
        liveMapDropoffCoords = clicked;
      }
    });
  }

  async function geocodeAddressInIraq(addressText) {
    if (!addressText || addressText.length < 2) return null;
    const inlineCoords = extractCoordsFromText(addressText);
    if (inlineCoords) return inlineCoords;

    try {
      const query = encodeURIComponent(`${addressText}, بغداد, العراق`);
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${query}`;
      const res = await fetch(url, { headers: { "Accept-Language": "ar" } });
      if (!res.ok) return null;
      const list = await res.json();
      if (Array.isArray(list) && list[0] && list[0].lat && list[0].lon) {
        return [Number(list[0].lat), Number(list[0].lon)];
      }
    } catch (_) {}
    return null;
  }

  async function resolveRealRideCoordinates(pickupText, dropoffText) {
    attachCustomerMapTracker();
    scanCustomerMapMarkers();

    let pickupCoords = liveMapPickupCoords || extractCoordsFromText(pickupText);
    let dropoffCoords = liveMapDropoffCoords || extractCoordsFromText(dropoffText);

    if (!pickupCoords && pickupText) {
      pickupCoords = await geocodeAddressInIraq(pickupText);
    }
    if (!pickupCoords && navigator.geolocation) {
      try {
        const pos = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 3500 });
        });
        pickupCoords = [Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6))];
      } catch (_) {}
    }

    if (!dropoffCoords && dropoffText) {
      dropoffCoords = await geocodeAddressInIraq(dropoffText);
    }

    return { customerCoords: pickupCoords, dropoffCoords: dropoffCoords };
  }

  // 3. حقن التنسيقات ومنع السحب للأسفل من إعادة التوجيه للرئيسية
  const customStyle = document.createElement("style");
  customStyle.id = "saree-overlay-style";
  customStyle.textContent = `
    html, body, .app-shell { overscroll-behavior-y: none !important; }
    .app-shell { background: #F5F6F8 !important; padding-bottom: 88px !important; }
    #customerView .leaflet-container, #customerView [id*="map"] { min-height: 230px !important; }
    .saree-home-grid { padding: 16px; }
    .saree-box { background: #fff; border-radius: 24px; padding: 14px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; box-shadow: 0 4px 16px rgba(0,0,0,0.03); }
    .saree-sub-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .saree-card { background: #fff; border-radius: 18px; padding: 16px 8px; display: flex; flex-direction: column; align-items: center; gap: 8px; cursor: pointer; font-weight: 800; font-size: 13px; color: #1F2937; box-shadow: 0 3px 12px rgba(0,0,0,0.03); transition: transform 0.14s ease; }
    .saree-card:active { transform: scale(0.96); }
    .saree-sub-header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: #fff; border-bottom: 1px solid #ECEEF2; gap: 8px; }
    .saree-back-btn { background: #F3F4F6; border: none; padding: 7px 12px; border-radius: 10px; font-weight: 800; font-size: 13px; color: #1F2937; cursor: pointer; }
    .saree-panel { margin: 16px; padding: 16px; background: #fff; border-radius: 20px; border: 1px solid #ECEEF2; box-shadow: 0 3px 12px rgba(0,0,0,0.02); }
    .saree-row-item { display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid #F3F4F6; gap: 10px; }
    .saree-row-item:last-child { border-bottom: none; }
    .saree-promo-box { background: #FFF4EC; border: 1px dashed #FF7A1A; border-radius: 14px; padding: 12px; margin-bottom: 12px; }
    .saree-code-badge { display: inline-block; background: #fff; color: #FF7A1A; border: 1px solid #FFD8BF; padding: 4px 10px; border-radius: 8px; font-size: 12px; font-weight: 900; margin-top: 6px; }
    .saree-input-group { margin-bottom: 12px; }
    .saree-input-group label { display: block; font-size: 12px; font-weight: 800; color: #374151; margin-bottom: 5px; }
    .saree-input-group input, .saree-input-group select { width: 100%; padding: 10px 12px; border: 1.5px solid #E5E7EB; border-radius: 12px; font-size: 14px; font-weight: 700; outline: none; background: #fff; }
    .saree-input-group input:focus, .saree-input-group select:focus { border-color: #FF7A1A; }
    .wallet-warning-banner { display: none; margin-bottom: 12px; padding: 10px 12px; border-radius: 12px; background: #FEF2F2; border: 1px solid #FECACA; color: #B91C1C; font-size: 12px; font-weight: 800; line-height: 1.5; }
    .single-voucher-result { margin-top: 12px; padding: 12px; background: #FFF4EC; border: 1.5px solid #FF7A1A; border-radius: 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .copy-voucher-btn { background: #FF7A1A; color: #fff; border: none; border-radius: 10px; padding: 8px 12px; font-size: 12px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .customer-live-tracker { margin: 12px 0; padding: 14px; border-radius: 16px; background: #EFF6FF; border: 1.5px solid #93C5FD; display: none; }
    .stage-pill-live { display: inline-block; padding: 5px 12px; border-radius: 999px; background: #1D4ED8; color: #fff; font-size: 12px; font-weight: 900; margin: 6px 0; }
    .captain-radar-section { margin-top: 14px; padding: 12px; border-radius: 16px; background: #F8FAFC; border: 1px solid #E5E7EB; }
    .radar-legend-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 8px; font-size: 11px; font-weight: 800; color: #334155; }
    #captain-radar-map { width: 100%; height: 245px; border-radius: 14px; overflow: hidden; border: 1px solid #E5E7EB; z-index: 1; }
    .captain-timer-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 900; background: #FFF4EC; color: #E56509; border: 1px solid #FFD8BF; }
    .captain-timer-badge.urgent { background: #FEF2F2; color: #DC2626; border-color: #FECACA; }
    .captain-request-card { margin-top: 12px; padding: 14px; border-radius: 16px; background: #FFFFFF; border: 1.5px solid #FFD8BF; box-shadow: 0 3px 12px rgba(0,0,0,0.03); }
    .captain-empty-box { margin-top: 12px; padding: 18px; border-radius: 16px; background: #FFFFFF; border: 1px dashed #CBD5E1; text-align: center; color: #64748B; font-size: 13px; font-weight: 800; }
    .captain-active-trip { margin-top: 14px; padding: 14px; border-radius: 16px; background: #FFF4EC; border: 1.5px solid #FFD8BF; display: none; }
    .trip-route-box { background: #FFFFFF; border-radius: 12px; padding: 10px 12px; border: 1px solid #F0F2F6; margin: 8px 0 10px; }
    .trip-point-row { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 800; color: #1F2937; padding: 4px 0; }
    .dot-from { width: 10px; height: 10px; border-radius: 50%; background: #FF7A1A; flex-shrink: 0; }
    .dot-to { width: 10px; height: 10px; border-radius: 3px; background: #1D4ED8; flex-shrink: 0; }
    #captain-map { width: 100%; height: 225px; border-radius: 14px; overflow: hidden; border: 1px solid #E5E7EB; z-index: 1; margin-top: 8px; }
    .saree-bottom-nav { position: fixed; bottom: 0; left: 50%; transform: translateX(-50%); width: 100%; max-width: 480px; background: #fff; border-top: 1px solid #ECEEF2; display: flex; justify-content: space-around; padding: 8px 0 10px; z-index: 1600; }
    .saree-nav-btn { background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 3px; font-weight: 800; font-size: 12px; color: #6B7280; cursor: pointer; flex: 1; }
    .saree-nav-btn.active { color: #111827; }
    .saree-nav-btn.active span:first-child { background: #E5E7EB; padding: 3px 18px; border-radius: 999px; }
  `;
  document.head.appendChild(customStyle);

  // منع السحب للأسفل في أعلى الشاشة من إعادة التحميل أو الرجوع للشاشة الرئيسية
  let pullStartY = 0;
  document.addEventListener("touchstart", function (e) {
    if (e.touches && e.touches.length === 1) {
      pullStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  document.addEventListener("touchmove", function (e) {
    if (!e.touches || e.touches.length !== 1) return;
    const currentY = e.touches[0].clientY;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollTop <= 0 && currentY > pullStartY + 8) {
      e.preventDefault();
    }
  }, { passive: false });

  // 4. بناء الشاشات الإضافية
  shell.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));

  const extraViewsContainer = document.createElement("div");
  extraViewsContainer.id = "sareeExtraViews";
  extraViewsContainer.innerHTML = `
    <div id="sareeHomePatch" class="view-section active">
      <div class="saree-home-grid">
        <div class="saree-box">
          <div class="saree-card" id="patchFoodBtn"><span style="font-size:34px;">🍔</span><span>طعام</span></div>
          <div class="saree-card" id="patchTaxiBtn"><span style="font-size:34px;">🚖</span><span>تكسي</span></div>
        </div>
        <div class="saree-sub-grid">
          <div class="saree-card" id="patchLaterBtn"><span style="font-size:24px;">🕒</span><span>ادفع بعدين</span></div>
          <div class="saree-card" id="patchCaptainBtn"><span style="font-size:24px;">🛞</span><span>سجل كابتن</span></div>
          <div class="saree-card" id="patchCardsBtn"><span style="font-size:24px;">💳</span><span>بطاقات</span></div>
        </div>
      </div>
    </div>

    <div id="sareeDiscountsPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">الخصومات والعروض</strong><span></span>
      </div>
      <div class="saree-panel">
        <div class="saree-promo-box">
          <strong style="font-size:14px;color:#1F2937;display:block;">خصم على رحلات بغداد</strong>
          <p style="font-size:12px;color:#6B7280;margin-top:4px;">استخدم الرمز الترويجي عند تأكيد رحلتك القادمة.</p>
          <span class="saree-code-badge">BAGHDAD20</span>
        </div>
        <div class="saree-row-item">
          <div><strong style="font-size:13px;">قسيمة الترحيب الأولى</strong><p style="font-size:11px;color:#6B7280;">صالحة لرحلة واحدة داخل بغداد</p></div>
          <button type="button" class="primary-btn" style="width:auto;padding:8px 14px;font-size:12px;" id="copyPromoBtn">نسخ الرمز</button>
        </div>
      </div>
    </div>

    <div id="sareeAccountPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">الحساب</strong><span></span>
      </div>
      <div class="saree-panel">
        <div class="saree-row-item">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:46px;height:46px;border-radius:50%;background:#FFF4EC;color:#FF7A1A;display:flex;align-items:center;justify-content:center;font-size:22px;">👤</div>
            <div>
              <strong style="font-size:15px;display:block;" id="patchAccName">مستخدم تكسي سريع</strong>
              <span style="font-size:12px;color:#6B7280;font-weight:700;" id="patchAccRole">حساب زبون • بغداد</span>
            </div>
          </div>
        </div>
        <div class="saree-row-item" id="accGoTaxiRow" style="cursor:pointer;"><span style="font-size:13px;font-weight:800;">🚖 حجز رحلة تكسي</span><span>←</span></div>
        <div class="saree-row-item" id="accGoCardsRow" style="cursor:pointer;"><span style="font-size:13px;font-weight:800;">💳 المحفظة وكرتات الرحلات</span><span>←</span></div>
        <div class="saree-row-item" id="accGoCaptainRow" style="cursor:pointer;"><span style="font-size:13px;font-weight:800;">🛞 وضع الكابتن والتسجيل</span><span>←</span></div>
      </div>
    </div>

    <div id="sareeCardsPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">المحفظة وكرتات الرحلات</strong><span></span>
      </div>
      <div class="saree-panel" style="background:linear-gradient(135deg,#FF7A1A,#E56509);color:#fff;border:none;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;opacity:0.92;font-weight:700;">الرصيد المتاح في المحفظة</span>
          <span id="walletSyncBadge" style="font-size:10px;background:rgba(255,255,255,0.22);padding:3px 8px;border-radius:999px;">جاري الاتصال...</span>
        </div>
        <div style="font-size:28px;font-weight:900;margin:6px 0;" id="walletBalanceDisplay">0 د.ع</div>
        <span style="font-size:11px;opacity:0.9;">معرّف المحفظة: ${getUserId()}</span>
      </div>
      <div class="saree-panel">
        <strong style="font-size:14px;display:block;margin-bottom:8px;">🎟️ تعبئة المحفظة بكرت رحلات</strong>
        <div class="saree-input-group">
          <label>أدخل رمز الكرت (12 خانة)</label>
          <input type="text" id="voucherCodeInput" placeholder="SR-XXXX-XXXX-XXXX" style="text-transform:uppercase;letter-spacing:1px;text-align:center;" />
        </div>
        <button type="button" class="primary-btn" id="redeemVoucherBtn">تفعيل الكرت وإضافة الرصيد</button>
      </div>
      <div class="saree-panel" id="captainBuyVoucherPanel" style="border:1.5px solid #FF7A1A;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong style="font-size:14px;color:#1F2937;">🛞 شراء كارتات</strong>
          <span id="capWalletBalanceBadge" style="font-size:11px;font-weight:800;color:#1D4ED8;background:#EFF6FF;padding:3px 8px;border-radius:8px;">رصيد المحفظة: 0 د.ع</span>
        </div>
        <div class="saree-input-group">
          <label>اختر فئة الكرت (د.ع)</label>
          <select id="capVoucherTier">
            <option value="5000">5,000 د.ع</option>
            <option value="10000">10,000 د.ع</option>
            <option value="25000">25,000 د.ع</option>
          </select>
        </div>
        <div id="walletLowWarningBox" class="wallet-warning-banner"></div>
        <button type="button" class="primary-btn" id="buyCaptainVoucherBtn">شراء الكرت</button>
        <div id="singlePurchasedVoucherBox" class="single-voucher-result" style="display:none;">
          <div>
            <span style="font-size:11px;color:#6B7280;font-weight:700;display:block;">رمز الكرت المولّد</span>
            <strong id="singleVoucherCodeText" style="font-family:monospace;font-size:15px;color:#111827;"></strong>
          </div>
          <button type="button" class="copy-voucher-btn" id="copySingleVoucherBtn">نسخ الرمز</button>
        </div>
      </div>
      <div class="saree-panel">
        <strong style="font-size:14px;display:block;margin-bottom:8px;">📋 سجل الحركات المالية</strong>
        <div id="walletHistoryList"><p style="font-size:12px;color:#6B7280;">لا توجد حركات مالية حتى الآن.</p></div>
      </div>
    </div>

    <div id="sareePayLaterPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">ادفع بعدين</strong><span></span>
      </div>
      <div class="saree-panel" style="text-align:center;">
        <div style="font-size:38px;margin-bottom:8px;">🕒</div>
        <h3 style="font-size:16px;font-weight:900;margin-bottom:6px;">خدمة الدفع الآجل</h3>
        <p style="font-size:12px;color:#6B7280;margin-bottom:8px;">تنقل الآن وسدد قيمة الرحلة لاحقاً ضمن رصيدك المسموح.</p>
        <div id="payLaterStatusBadge" style="font-size:12px;font-weight:800;color:#1D4ED8;margin-bottom:14px;">الحالة: غير مفعّل</div>
        <button type="button" class="primary-btn" id="activatePayLaterBtn">تفعيل الدفع بعدين</button>
      </div>
    </div>

    <div id="sareeCaptainRegPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">تسجيل الكابتن</strong><span></span>
      </div>
      <div class="saree-panel">
        <div class="saree-input-group"><label>اسم الكابتن</label><input type="text" id="patchCapName" placeholder="أدخل اسم الكابتن" /></div>
        <div class="saree-input-group"><label>رقم الهاتف</label><input type="tel" id="patchCapPhone" placeholder="07700000000" /></div>
        <div class="saree-input-group"><label>نوع المركبة</label><input type="text" id="patchCapCar" placeholder="مثال: النترا 2022" /></div>
        <button type="button" class="primary-btn" id="saveCapBtn">حفظ والانتقال للوحة الكابتن</button>
      </div>
    </div>
  `;

  const header = shell.querySelector(".top-header");
  if (header) {
    header.insertAdjacentElement("afterend", extraViewsContainer);
  } else {
    shell.prepend(extraViewsContainer);
  }

  // 5. مزامنة ملف المستخدم وحالة ادفع بعدين
  function updatePayLaterUI(isEnabled) {
    payLaterEnabledCloud = Boolean(isEnabled);
    localStorage.setItem("saree_pay_later_enabled", payLaterEnabledCloud ? "true" : "false");
    const statusEl = document.getElementById("payLaterStatusBadge");
    const btnEl = document.getElementById("activatePayLaterBtn");
    if (statusEl) {
      statusEl.textContent = payLaterEnabledCloud ? "الحالة: مفعّل في السحابة ✓" : "الحالة: غير مفعّل";
      statusEl.style.color = payLaterEnabledCloud ? "#16A34A" : "#1D4ED8";
    }
    if (btnEl) {
      btnEl.textContent = payLaterEnabledCloud ? "مفعّل في السحابة ✓" : "تفعيل الدفع بعدين";
    }
  }

  async function syncUserProfileToCloud(extraFields = {}) {
    const userId = getUserId();
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    const payload = {
      userId,
      role: cap ? "captain" : "customer",
      payLaterEnabled: payLaterEnabledCloud,
      updatedAt: new Date().toLocaleString("ar-IQ"),
      timestamp: Date.now(),
      ...extraFields
    };
    localStorage.setItem("saree_user_profile", JSON.stringify(payload));
    const cloudDb = await ensureFirestore();
    if (cloudDb) {
      await cloudDb.collection("users").doc(userId).set(payload, { merge: true });
    }
  }

  async function loadUserProfileFromCloud() {
    updatePayLaterUI(localStorage.getItem("saree_pay_later_enabled") === "true");
    try {
      const cloudDb = await ensureFirestore();
      if (!cloudDb) return;
      const doc = await cloudDb.collection("users").doc(getUserId()).get();
      if (doc.exists) {
        updatePayLaterUI(Boolean(doc.data().payLaterEnabled));
      }
    } catch (_) {}
  }

  // 6. إدارة المحفظة والكرتات
  let lastPaidTrip = null;

  function getLocalWallet() {
    return {
      balance: Number(localStorage.getItem("saree_wallet_balance") || 0),
      vouchers: JSON.parse(localStorage.getItem("saree_vouchers_db") || "[]"),
      history: JSON.parse(localStorage.getItem("saree_wallet_history") || "[]")
    };
  }

  function saveLocalWallet(w) {
    localStorage.setItem("saree_wallet_balance", String(w.balance));
    localStorage.setItem("saree_vouchers_db", JSON.stringify(w.vouchers));
    localStorage.setItem("saree_wallet_history", JSON.stringify(w.history));
  }

  function getLocalCaptainWallet() {
    return JSON.parse(localStorage.getItem("saree_cap_wallet") || '{"balance":0,"history":[]}');
  }

  function saveLocalCaptainWallet(w) {
    localStorage.setItem("saree_cap_wallet", JSON.stringify(w));
  }

  function getLocalOwnerLedger() {
    return JSON.parse(localStorage.getItem("saree_owner_ledger") || '{"balance":0,"sales":[]}');
  }

  function saveLocalOwnerLedger(ledger) {
    localStorage.setItem("saree_owner_ledger", JSON.stringify(ledger));
  }

  function buildInsufficientWarningText(selectedAmount, availableBal) {
    if (availableBal <= 0) {
      return `⚠️ تحذير: لا تملك أي رصيد في المحفظة حالياً (الرصيد: 0 د.ع) لشراء كرت بقيمة ${formatIQD(selectedAmount)}.`;
    }
    return `⚠️ تحذير: رصيد المحفظة الحالي (${formatIQD(availableBal)}) لا يغطي سعر الكرت (${formatIQD(selectedAmount)}).`;
  }

  function syncWalletWarningState() {
    const tierSelect = document.getElementById("capVoucherTier");
    const selectedAmount = Number(tierSelect ? tierSelect.value : 5000);
    const availableBal = getActivePurchaseWalletBalance();
    const badge = document.getElementById("capWalletBalanceBadge");
    const warnBox = document.getElementById("walletLowWarningBox");

    if (badge) badge.textContent = `رصيد المحفظة: ${formatIQD(availableBal)}`;
    if (warnBox) {
      if (availableBal < selectedAmount) {
        warnBox.textContent = buildInsufficientWarningText(selectedAmount, availableBal);
        warnBox.style.display = "block";
      } else {
        warnBox.style.display = "none";
        warnBox.textContent = "";
      }
    }
  }

  function renderHistoryList(items) {
    const histEl = document.getElementById("walletHistoryList");
    if (!histEl) return;
    if (!items || items.length === 0) {
      histEl.innerHTML = `<p style="font-size:12px;color:#6B7280;">لا توجد حركات مالية حتى الآن.</p>`;
      return;
    }
    histEl.innerHTML = items.map(item => `
      <div class="saree-row-item">
        <div>
          <strong style="font-size:13px;display:block;">${item.title}</strong>
          <span style="font-size:11px;color:#6B7280;">${item.dateStr || item.date || ""}</span>
        </div>
        <strong style="font-size:13px;color:${item.type === "in" ? "#16A34A" : "#DC2626"};">
          ${item.type === "in" ? "+" : "-"}${formatIQD(item.amount)}
        </strong>
      </div>
    `).join("");
  }

  function applyLocalWalletFallback(badge, balDisplay, hintEl) {
    if (badge) badge.textContent = "وضع محلي";
    const local = getLocalWallet();
    const capLocal = getLocalCaptainWallet();
    currentUserBalance = Number(local.balance || 0);
    currentCaptainBalance = Number(capLocal.balance || 0);
    if (balDisplay) balDisplay.textContent = formatIQD(currentUserBalance);
    if (hintEl) hintEl.textContent = `رصيد المحفظة: ${formatIQD(currentUserBalance)}`;
    syncWalletWarningState();
    renderHistoryList(local.history.slice().reverse());
  }

  async function refreshWalletDisplays() {
    const badge = document.getElementById("walletSyncBadge");
    const balDisplay = document.getElementById("walletBalanceDisplay");
    const hintEl = document.getElementById("liveWalletHint");

    try {
      const cloudDb = await ensureFirestore();
      if (!cloudDb) {
        applyLocalWalletFallback(badge, balDisplay, hintEl);
        return;
      }

      if (badge) badge.textContent = "متصل بالسحابة ✓";
      const userId = getUserId();
      const capId = getCaptainWalletId();

      cloudDb.collection("wallets").doc(userId).onSnapshot((doc) => {
        const bal = doc.exists ? Number(doc.data().balance || 0) : 0;
        currentUserBalance = bal;
        if (balDisplay) balDisplay.textContent = formatIQD(bal);
        if (hintEl) hintEl.textContent = `رصيد المحفظة: ${formatIQD(bal)}`;
        syncWalletWarningState();
      }, () => {
        if (badge) badge.textContent = "تعذر مزامنة المحفظة";
      });

      cloudDb.collection("captain_wallets").doc(capId).onSnapshot((doc) => {
        currentCaptainBalance = doc.exists ? Number(doc.data().balance || 0) : 0;
        syncWalletWarningState();
      }, () => {});

      cloudDb.collection("wallets").doc(userId).collection("transactions")
        .orderBy("timestamp", "desc").limit(20).onSnapshot((snap) => {
          renderHistoryList(snap.docs.map(d => d.data()));
        }, () => {});
    } catch (_) {
      applyLocalWalletFallback(badge, balDisplay, hintEl);
    }
  }

  function showSinglePurchasedVoucher(code) {
    const box = document.getElementById("singlePurchasedVoucherBox");
    const codeText = document.getElementById("singleVoucherCodeText");
    if (!box || !codeText) return;
    codeText.textContent = code;
    box.style.display = "flex";
  }

  document.getElementById("capVoucherTier").addEventListener("change", syncWalletWarningState);

  document.getElementById("copySingleVoucherBtn").addEventListener("click", function () {
    const codeText = document.getElementById("singleVoucherCodeText");
    const val = codeText ? codeText.textContent.trim() : "";
    if (!val) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    notify("تم نسخ رمز الكرت: " + val);
  });

  document.getElementById("buyCaptainVoucherBtn").addEventListener("click", async function () {
    const amount = Number(document.getElementById("capVoucherTier").value || 5000);
    const availableBal = getActivePurchaseWalletBalance();

    if (availableBal <= 0 || availableBal < amount) {
      const warnMsg = buildInsufficientWarningText(amount, availableBal);
      const warnBox = document.getElementById("walletLowWarningBox");
      if (warnBox) {
        warnBox.textContent = warnMsg;
        warnBox.style.display = "block";
      }
      notify(warnMsg);
      return;
    }

    const buyBtn = document.getElementById("buyCaptainVoucherBtn");
    buyBtn.disabled = true;
    buyBtn.textContent = "جاري الخصم وإصدار الكرت...";

    try {
      const buyer = getCaptainProfile();
      const userId = getUserId();
      const capId = getCaptainWalletId();
      const code = generateVoucherCode();
      const dateStr = new Date().toLocaleString("ar-IQ");
      const nowTs = Date.now();
      const cloudDb = await ensureFirestore();

      const voucherObj = {
        code,
        amount,
        used: false,
        usedBy: null,
        usedAt: null,
        paymentMethod: "wallet_deduction",
        issuedToCaptain: buyer.name,
        captainPhone: buyer.phone,
        createdAt: dateStr,
        timestamp: nowTs
      };

      if (cloudDb) {
        const userWalletRef = cloudDb.collection("wallets").doc(userId);
        const capWalletRef = cloudDb.collection("captain_wallets").doc(capId);
        const ownerRef = cloudDb.collection("owner_ledger").doc(OWNER_ACCOUNT_ID);
        const voucherRef = cloudDb.collection("vouchers").doc(code);

        await cloudDb.runTransaction(async (tx) => {
          const uDoc = await tx.get(userWalletRef);
          const cDoc = await tx.get(capWalletRef);
          const uBal = uDoc.exists ? Number(uDoc.data().balance || 0) : 0;
          const cBal = cDoc.exists ? Number(cDoc.data().balance || 0) : 0;

          if (cBal >= amount) {
            tx.set(capWalletRef, { balance: cBal - amount, updatedAt: dateStr }, { merge: true });
            tx.set(capWalletRef.collection("transactions").doc(), {
              title: `شراء كرت رحلات (${code})`,
              amount,
              type: "out",
              dateStr,
              timestamp: nowTs
            });
          } else if (uBal >= amount) {
            tx.set(userWalletRef, { balance: uBal - amount, updatedAt: dateStr }, { merge: true });
            tx.set(userWalletRef.collection("transactions").doc(), {
              title: `شراء كرت رحلات (${code})`,
              amount,
              type: "out",
              dateStr,
              timestamp: nowTs
            });
          } else {
            throw new Error(buildInsufficientWarningText(amount, Math.max(uBal, cBal)));
          }

          const ownerDoc = await tx.get(ownerRef);
          const ownerBal = ownerDoc.exists ? Number(ownerDoc.data().balance || 0) : 0;
          tx.set(ownerRef, { balance: ownerBal + amount, updatedAt: dateStr }, { merge: true });
          tx.set(ownerRef.collection("sales").doc(), {
            voucherCode: code,
            amount,
            paymentMethod: "wallet_deduction",
            buyerName: buyer.name,
            buyerPhone: buyer.phone,
            dateStr,
            timestamp: nowTs
          });

          tx.set(voucherRef, voucherObj);
        });
      } else {
        const capLocal = getLocalCaptainWallet();
        const localWallet = getLocalWallet();
        const cBal = Number(capLocal.balance || 0);
        const uBal = Number(localWallet.balance || 0);

        if (cBal >= amount) {
          capLocal.balance = cBal - amount;
          capLocal.history.unshift({ title: `شراء كرت رحلات (${code})`, amount, type: "out", dateStr });
          saveLocalCaptainWallet(capLocal);
          const updatedLocal = getLocalWallet();
          updatedLocal.vouchers.push(voucherObj);
          saveLocalWallet(updatedLocal);
        } else if (uBal >= amount) {
          localWallet.balance = uBal - amount;
          localWallet.history.push({ title: `شراء كرت رحلات (${code})`, amount, type: "out", dateStr });
          localWallet.vouchers.push(voucherObj);
          saveLocalWallet(localWallet);
        } else {
          throw new Error(buildInsufficientWarningText(amount, Math.max(uBal, cBal)));
        }

        const ownerLedger = getLocalOwnerLedger();
        ownerLedger.balance = Number(ownerLedger.balance || 0) + amount;
        ownerLedger.sales.unshift({
          voucherCode: code,
          amount,
          paymentMethod: "wallet_deduction",
          buyerName: buyer.name,
          buyerPhone: buyer.phone,
          dateStr,
          timestamp: nowTs
        });
        saveLocalOwnerLedger(ownerLedger);
      }

      showSinglePurchasedVoucher(code);
      await refreshWalletDisplays();
      notify(`تم خصم ${formatIQD(amount)} وإصدار الكرت ${code}`);
    } catch (err) {
      const msg = err.message || "تعذر إتمام شراء الكرت";
      const warnBox = document.getElementById("walletLowWarningBox");
      if (warnBox) {
        warnBox.textContent = msg;
        warnBox.style.display = "block";
      }
      notify(msg);
    } finally {
      buyBtn.disabled = false;
      buyBtn.textContent = "شراء الكرت";
    }
  });

  document.getElementById("redeemVoucherBtn").addEventListener("click", async () => {
    const inputEl = document.getElementById("voucherCodeInput");
    const code = inputEl.value.trim().toUpperCase();
    if (!code) {
      notify("أدخل رمز الكرت أولاً");
      return;
    }

    const redeemBtn = document.getElementById("redeemVoucherBtn");
    redeemBtn.disabled = true;
    redeemBtn.textContent = "جاري التحقق...";

    try {
      const cloudDb = await ensureFirestore();
      const userId = getUserId();
      const dateStr = new Date().toLocaleString("ar-IQ");

      if (cloudDb) {
        const voucherRef = cloudDb.collection("vouchers").doc(code);
        const walletRef = cloudDb.collection("wallets").doc(userId);

        const added = await cloudDb.runTransaction(async (tx) => {
          const vDoc = await tx.get(voucherRef);
          if (!vDoc.exists) throw new Error("رمز الكرت غير صحيح أو غير موجود");
          const vData = vDoc.data();
          if (vData.used === true) throw new Error("هذا الكرت مستخدم مسبقاً ولا يمكن تكراره");

          const wDoc = await tx.get(walletRef);
          const curBal = wDoc.exists ? Number(wDoc.data().balance || 0) : 0;
          const amt = Number(vData.amount || 0);

          tx.update(voucherRef, { used: true, usedBy: userId, usedAt: dateStr });
          tx.set(walletRef, { balance: curBal + amt, updatedAt: dateStr }, { merge: true });
          tx.set(walletRef.collection("transactions").doc(), {
            title: `شحن كرت (${code})`,
            amount: amt,
            type: "in",
            dateStr,
            timestamp: Date.now()
          });
          return amt;
        });

        inputEl.value = "";
        notify(`تم شحن المحفظة بمبلغ ${formatIQD(added)}`);
      } else {
        const local = getLocalWallet();
        const v = local.vouchers.find(item => item.code === code);
        if (!v) {
          notify("رمز الكرت غير صحيح أو غير موجود");
          return;
        }
        if (v.used) {
          notify(`هذا الكرت مستخدم مسبقاً (${v.usedAt}) ولا يمكن تكراره`);
          return;
        }
        v.used = true;
        v.usedAt = dateStr;
        local.balance += Number(v.amount || 0);
        local.history.push({ title: `شحن كرت (${code})`, amount: Number(v.amount || 0), type: "in", dateStr });
        saveLocalWallet(local);
        inputEl.value = "";
        await refreshWalletDisplays();
        notify(`تم شحن المحفظة بمبلغ ${formatIQD(v.amount)}`);
      }
    } catch (err) {
      notify(err.message || "تعذر تفعيل الكرت");
    } finally {
      redeemBtn.disabled = false;
      redeemBtn.textContent = "تفعيل الكرت وإضافة الرصيد";
    }
  });

  async function deductCustomerFare(amount, tripLabel) {
    const dateStr = new Date().toLocaleString("ar-IQ");
    const cloudDb = await ensureFirestore();
    const userId = getUserId();

    if (cloudDb) {
      const walletRef = cloudDb.collection("wallets").doc(userId);
      await cloudDb.runTransaction(async (tx) => {
        const wDoc = await tx.get(walletRef);
        const curBal = wDoc.exists ? Number(wDoc.data().balance || 0) : 0;
        if (curBal < amount) {
          throw new Error(`رصيد المحفظة (${formatIQD(curBal)}) أقل من الأجرة (${formatIQD(amount)})`);
        }
        tx.set(walletRef, { balance: curBal - amount, updatedAt: dateStr }, { merge: true });
        tx.set(walletRef.collection("transactions").doc(), {
          title: tripLabel,
          amount,
          type: "out",
          dateStr,
          timestamp: Date.now()
        });
      });
      return { ok: true };
    }

    const local = getLocalWallet();
    if (local.balance < amount) {
      return { ok: false, message: `رصيد المحفظة (${formatIQD(local.balance)}) غير كافٍ` };
    }
    local.balance -= amount;
    local.history.push({ title: tripLabel, amount, type: "out", dateStr });
    saveLocalWallet(local);
    await refreshWalletDisplays();
    return { ok: true };
  }

  async function creditCaptainOnTripComplete(tripObj) {
    if (!tripObj || !tripObj.paidFromWallet || !tripObj.fareNumber || tripObj.fareNumber <= 0) return;
    const netAmount = Math.max(0, Math.round(tripObj.fareNumber * (1 - CAPTAIN_COMMISSION_RATE)));
    const dateStr = new Date().toLocaleString("ar-IQ");
    const capId = getCaptainWalletId();
    const cloudDb = await ensureFirestore();

    if (cloudDb) {
      const capWalletRef = cloudDb.collection("captain_wallets").doc(capId);
      await cloudDb.runTransaction(async (tx) => {
        const doc = await tx.get(capWalletRef);
        const curBal = doc.exists ? Number(doc.data().balance || 0) : 0;
        tx.set(capWalletRef, { balance: curBal + netAmount, updatedAt: dateStr }, { merge: true });
        tx.set(capWalletRef.collection("transactions").doc(), {
          title: `أجرة رحلة (${tripObj.from} ← ${tripObj.to})`,
          amount: netAmount,
          type: "in",
          dateStr,
          timestamp: Date.now()
        });
      });
    } else {
      const capLocal = getLocalCaptainWallet();
      capLocal.balance += netAmount;
      capLocal.history.push({
        title: `أجرة رحلة (${tripObj.from} ← ${tripObj.to})`,
        amount: netAmount,
        type: "in",
        dateStr
      });
      saveLocalCaptainWallet(capLocal);
    }

    tripObj.paidFromWallet = false;
    await refreshWalletDisplays();
    notify(`تم تحويل ${formatIQD(netAmount)} إلى محفظة الكابتن`);
  }

  // 7. شاشة الزبون: فصل تأكيد نقطة الانطلاق + إظهار الوجهة + متابعة المرحلة الحقيقية
  function renderCustomerActiveRideTracker(ride) {
    const tracker = document.getElementById("customerActiveRideTracker");
    if (!tracker) return;

    if (!ride) {
      tracker.style.display = "none";
      return;
    }

    tracker.style.display = "block";
    document.getElementById("custTrackRoute").textContent = `${ride.from} ← ${ride.to}`;
    document.getElementById("custTrackStage").textContent = ride.stageLabel;
    document.getElementById("custTrackFare").textContent = ride.fareText;

    const capInfoEl = document.getElementById("custTrackCaptainInfo");
    if (ride.captainName) {
      capInfoEl.style.display = "block";
      capInfoEl.textContent = `الكابتن: ${ride.captainName} • ${ride.captainCar || ""} (${ride.captainPhone || ""})`;
    } else {
      capInfoEl.style.display = "none";
    }
  }

  async function watchCustomerLatestRide(rideId) {
    if (!rideId) return;
    localStorage.setItem("saree_active_customer_ride_id", rideId);
    const cloudDb = await ensureFirestore();
    if (!cloudDb) return;

    if (unsubscribeCustomerActiveRide) unsubscribeCustomerActiveRide();
    unsubscribeCustomerActiveRide = cloudDb.collection(RIDES_COLLECTION).doc(rideId)
      .onSnapshot((doc) => {
        if (!doc.exists) {
          renderCustomerActiveRideTracker(null);
          return;
        }
        const ride = normalizeRideDoc(doc);
        renderCustomerActiveRideTracker(ride);
      }, () => {});
  }

  async function publishRideRequestToCloud(ridePayload) {
    const cloudDb = await ensureFirestore();
    if (!cloudDb) return null;
    const docRef = await cloudDb.collection(RIDES_COLLECTION).add(ridePayload);
    return docRef.id;
  }

  const customerView = document.getElementById("customerView");
  if (customerView && !document.getElementById("sareePayMethodBox")) {
    const trackerBox = document.createElement("div");
    trackerBox.id = "customerActiveRideTracker";
    trackerBox.className = "customer-live-tracker";
    trackerBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="font-size:13px;color:#1E3A8A;">📡 حالة طلبك الحالي</strong>
        <strong id="custTrackFare" style="font-size:13px;color:#1D4ED8;">0 د.ع</strong>
      </div>
      <div id="custTrackRoute" style="font-size:12px;font-weight:800;color:#1F2937;margin-top:4px;"></div>
      <div id="custTrackStage" class="stage-pill-live">1️⃣ بانتظار قبول الكابتن</div>
      <div id="custTrackCaptainInfo" style="font-size:12px;font-weight:800;color:#0F172A;margin-top:4px;display:none;"></div>
    `;

    const payBox = document.createElement("div");
    payBox.id = "sareePayMethodBox";
    payBox.style.cssText = `
      margin: 10px 0;
      padding: 10px 12px;
      background: #FFF4EC;
      border: 1px solid #FFD8BF;
      border-radius: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      font-weight: 800;
    `;
    payBox.innerHTML = `
      <div>
        <span style="display:block;color:#1F2937;">طريقة الدفع للرحلة:</span>
        <span id="liveWalletHint" style="color:#E56509;font-size:11px;">رصيد المحفظة: 0 د.ع</span>
      </div>
      <select id="ridePaymentMethod" style="padding:7px 10px;border-radius:10px;border:1px solid #FDBA74;background:#fff;font-weight:800;font-size:12px;color:#1F2937;">
        <option value="cash">نقداً للكابتن</option>
        <option value="wallet">المحفظة (خصم تلقائي)</option>
      </select>
    `;

    const fareEl = document.getElementById("fareAmount");
    if (fareEl) {
      fareEl.textContent = normalizeFareText(fareEl.textContent, 5000);
      if (fareEl.parentElement) {
        fareEl.parentElement.insertAdjacentElement("afterend", payBox);
        payBox.insertAdjacentElement("afterend", trackerBox);
      } else {
        customerView.prepend(trackerBox);
        customerView.prepend(payBox);
      }
    } else {
      customerView.prepend(trackerBox);
      customerView.prepend(payBox);
    }

    const savedRideId = localStorage.getItem("saree_active_customer_ride_id");
    if (savedRideId) watchCustomerLatestRide(savedRideId);

    customerView.addEventListener("click", async function (e) {
      const btn = e.target.closest("button");
      if (!btn) return;
      const txt = (btn.textContent || "").trim();

      if (txt.includes("نقطة الانطلاق") || txt.includes("العودة")) {
        const pickupEl = document.getElementById("pickupInput");
        const pickupVal = (pickupEl?.value || pickupEl?.textContent || "").trim();
        const parsedPick = extractCoordsFromText(pickupVal);
        if (parsedPick) liveMapPickupCoords = parsedPick;

        setTimeout(() => {
          attachCustomerMapTracker();
          scanCustomerMapMarkers();
          if (window.map && typeof window.map.invalidateSize === "function") {
            window.map.invalidateSize();
          }
        }, 150);
        return;
      }

      const isFinalOrderBtn = txt.includes("تأكيد الرحلة") || txt.includes("طلب تكسي") || txt.includes("احجز") || txt === "تأكيد";
      if (!isFinalOrderBtn || btn.dataset.cloudPass === "true") return;

      const pickupInputEl = document.getElementById("pickupInput");
      const dropoffInputEl = document.getElementById("dropoffInput");
      const pickup = (pickupInputEl?.value || pickupInputEl?.textContent || "").trim();
      const dropoff = (dropoffInputEl?.value || dropoffInputEl?.textContent || "").trim();

      if (!pickup || !dropoff) {
        return;
      }

      e.preventDefault();
      e.stopImmediatePropagation();

      const methodEl = document.getElementById("ridePaymentMethod");
      const payMethod = methodEl ? methodEl.value : "cash";
      const fareNum = parseFareAmount() || 5000;
      const label = `رحلة: ${pickup} ← ${dropoff}`;

      btn.disabled = true;
      const prevLabel = btn.textContent;
      btn.textContent = "جاري تحديد الموقع وإرسال الطلب...";

      try {
        let coords = await resolveRealRideCoordinates(pickup, dropoff);
        if (!coords.customerCoords && pickup) {
          coords.customerCoords = await geocodeAddressInIraq(pickup);
        }
        if (!coords.dropoffCoords && dropoff) {
          coords.dropoffCoords = await geocodeAddressInIraq(dropoff);
        }

        if (!coords.customerCoords || !coords.dropoffCoords) {
          notify("يرجى تحديد نقطة الانطلاق والوجهة على الخريطة أو كتابة اسم المنطقتين بوضوح");
          return;
        }

        let paidFromWallet = false;
        if (payMethod === "wallet") {
          const res = await deductCustomerFare(fareNum, label);
          if (!res.ok) {
            notify(res.message || "رصيد المحفظة غير كافٍ");
            return;
          }
          paidFromWallet = true;
          await refreshWalletDisplays();
        }

        const initialStage = RIDE_STAGES.pending;
        const ridePayload = {
          "معرف العميل": getUserId(),
          "من": pickup,
          "إلى": dropoff,
          "رقم الأجرة": fareNum,
          fareText: formatIQD(fareNum),
          "طريقة الدفع": payMethod === "wallet" ? "المحفظة" : "نقداً",
          "مدفوع من المحفظة": paidFromWallet,
          "الحالة": initialStage.statusAr,
          status: "pending",
          "المرحلة": "pending",
          "وصف المرحلة": initialStage.label,
          "إحداثيات العميل": coords.customerCoords,
          "إحداثيات نقطة الإسقاط": coords.dropoffCoords,
          "تم إنشاؤه في": new Date().toLocaleString("ar-IQ"),
          "الطابع الزمني": Date.now()
        };

        const reqId = await publishRideRequestToCloud(ridePayload);
        lastPaidTrip = {
          id: reqId,
          from: pickup,
          to: dropoff,
          fareNumber: fareNum,
          fareText: formatIQD(fareNum),
          paidFromWallet,
          customerCoords: coords.customerCoords,
          dropoffCoords: coords.dropoffCoords
        };

        if (reqId) {
          watchCustomerLatestRide(reqId);
          await syncUserProfileToCloud({ lastRideId: reqId });
          notify("تم إرسال طلبك الحقيقي بنجاح ✓");
        } else {
          notify("تعذر الاتصال بالسحابة لإرسال الطلب");
        }

        btn.dataset.cloudPass = "true";
        btn.disabled = false;
        btn.textContent = prevLabel;
        btn.click();
        setTimeout(() => { delete btn.dataset.cloudPass; }, 400);
      } catch (err) {
        notify(err.message || "تعذر إرسال الطلب");
      } finally {
        btn.disabled = false;
        btn.textContent = prevLabel;
      }
    }, true);
  }

  // 8. لوحة الكابتن: رادار مباشر عند التبديل العلوي + سيارة الكابتن + الطلبات القريبة
  let nearbyRequestsQueue = [];
  let unsubscribeRideRequests = null;
  let currentQueueIndex = 0;
  let countdownInterval = null;
  let remainingAcceptSeconds = ACCEPT_WINDOW_SECONDS;
  let activeTripData = null;

  let radarMapInstance = null;
  let radarCaptainMarker = null;
  let radarRequestMarkers = [];
  let radarRouteLayer = null;

  let captainMapInstance = null;
  let tripCarMarker = null;
  let customerPinMarker = null;
  let dropoffPinMarker = null;
  let captainRouteLayer = null;

  function isCaptainModeVisible() {
    const drv = document.getElementById("driverView");
    if (!drv) return false;
    if (drv.classList.contains("active")) return true;
    const style = window.getComputedStyle(drv);
    const roleLabelText = (document.getElementById("roleLabel")?.textContent || "");
    const headerText = (document.querySelector(".top-header")?.textContent || "");
    const isRoleCap = roleLabelText.includes("الكابتن") || headerText.includes("وضع الكابتن");
    return isRoleCap && style.display !== "none" && drv.offsetParent !== null;
  }

  async function listenToCloudRideRequests() {
    try {
      const cloudDb = await ensureFirestore();
      if (!cloudDb) return;

      if (unsubscribeRideRequests) {
        try { unsubscribeRideRequests(); } catch (_) {}
        unsubscribeRideRequests = null;
      }

      unsubscribeRideRequests = cloudDb.collection(RIDES_COLLECTION)
        .onSnapshot((snap) => {
          const allDocs = snap.docs.map(normalizeRideDoc);

          const cap = getCaptainProfile();
          const ongoingTrip = allDocs.find(
            item => (item.status === "accepted" || item.status === "in_progress") &&
              (!item.captainPhone || item.captainPhone === cap.phone)
          );

          activeTripData = ongoingTrip || null;

          const pendingReqs = allDocs
            .filter(item => item.status === "pending")
            .map(item => {
              const cCoords = Array.isArray(item.customerCoords) && item.customerCoords.length === 2
                ? item.customerCoords
                : BAGHDAD_CENTER;
              const dCoords = Array.isArray(item.dropoffCoords) && item.dropoffCoords.length === 2
                ? item.dropoffCoords
                : [33.3406, 44.3955];
              const distKm = haversineDistanceKm(liveCaptainCoords, cCoords);
              return {
                ...item,
                from: item.from || "نقطة الانطلاق - بغداد",
                to: item.to || "الوجهة - بغداد",
                customerCoords: cCoords,
                dropoffCoords: dCoords,
                distanceKm: distKm
              };
            });

          pendingReqs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

          nearbyRequestsQueue = pendingReqs;
          if (currentQueueIndex >= nearbyRequestsQueue.length) {
            currentQueueIndex = 0;
          }

          const countBadge = document.getElementById("radarRequestsCountBadge");
          if (countBadge) {
            countBadge.textContent = `${nearbyRequestsQueue.length} طلب نشط`;
          }

          if (activeTripData) {
            showAcceptedTripInCaptain(activeTripData);
          } else {
            const accBox = document.getElementById("captainAcceptedTripBox");
            if (accBox) accBox.style.display = "none";
            startRequestCountdownForCurrentItem();
          }
        }, () => {
          nearbyRequestsQueue = [];
        });
    } catch (_) {
      nearbyRequestsQueue = [];
    }
  }

  async function fetchRoadRouteCoords(fromCoords, toCoords) {
    const fallback = [fromCoords, toCoords];
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${fromCoords[1]},${fromCoords[0]};${toCoords[1]},${toCoords[0]}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      if (!res.ok) return fallback;
      const data = await res.json();
      const line = data && data.routes && data.routes[0] && data.routes[0].geometry && data.routes[0].geometry.coordinates;
      if (!Array.isArray(line) || line.length === 0) return fallback;
      return line.map(pt => [pt[1], pt[0]]);
    } catch (_) {
      return fallback;
    }
  }

  const driverView = document.getElementById("driverView");
  if (driverView) {
    const oldIncoming = document.getElementById("incomingRequests");
    if (oldIncoming) oldIncoming.style.display = "none";

    if (!document.getElementById("captainRadarAndDispatchBox")) {
      const dispatchBox = document.createElement("div");
      dispatchBox.id = "captainRadarAndDispatchBox";
      dispatchBox.innerHTML = `
        <div class="captain-radar-section">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13px;color:#1F2937;">🗺️ رادار الطلبات الحقيقية المباشرة</strong>
            <span style="font-size:11px;font-weight:800;color:#1D4ED8;" id="radarRequestsCountBadge">0 طلب نشط</span>
          </div>
          <div id="captain-radar-map"></div>
          <div class="radar-legend-row">
            <span id="captainCarPinStatus">🚗 سيارة الكابتن: محدّثة على الخريطة</span>
            <span id="nearestRequestDistLabel">📍 الطلبات القريبة: 0</span>
          </div>
        </div>

        <div class="captain-empty-box" id="captainNoRequestsBox">
          لا توجد طلبات ركوب حقيقية معلقة حالياً — بانتظار طلب جديد من الزبائن...
        </div>

        <div class="captain-request-card" id="captainLiveRequestCard" style="display:none;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="font-size:14px;color:#FF7A1A;" id="liveReqBadgeTitle">طلب زبون مباشر ☁️</strong>
            <span id="captainAcceptTimerBadge" class="captain-timer-badge">⏱️ 30 ثانية للقبول</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px;">
            <span style="font-size:11px;font-weight:800;color:#1D4ED8;" id="liveReqStageText">1️⃣ بانتظار قبول الكابتن</span>
            <span style="font-size:11px;font-weight:800;color:#0F766E;" id="liveReqDistText"></span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
            <span style="font-size:12px;font-weight:800;color:#6B7280;">الأجرة المطلوبة</span>
            <strong id="liveReqFareText" style="font-size:16px;font-weight:900;color:#1D4ED8;">0 د.ع</strong>
          </div>
          <div class="trip-route-box">
            <div class="trip-point-row">
              <span class="dot-from"></span>
              <span>من أين: <strong id="liveReqFromText"></strong></span>
            </div>
            <div class="trip-point-row">
              <span class="dot-to"></span>
              <span>إلى أين: <strong id="liveReqToText"></strong></span>
            </div>
          </div>
          <button type="button" class="primary-btn" id="captainAcceptLiveBtn">قبول الرحلة</button>
        </div>

        <div class="captain-active-trip" id="captainAcceptedTripBox">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:14px;color:#FF7A1A;" id="activeTripStageHeading">2️⃣ الكابتن في الطريق إلى نقطة الانطلاق</strong>
            <span id="acceptedTripFare" style="font-size:14px;font-weight:900;color:#1D4ED8;">0 د.ع</span>
          </div>
          <div class="trip-route-box">
            <div class="trip-point-row">
              <span class="dot-from"></span>
              <span>من أين: <strong id="acceptedFromText"></strong></span>
            </div>
            <div class="trip-point-row">
              <span class="dot-to"></span>
              <span>إلى أين: <strong id="acceptedToText"></strong></span>
            </div>
          </div>
          <div style="font-size:12px;font-weight:800;color:#374151;">📍 مسار الرحلة الفعلي وسيارة الكابتن على الخريطة:</div>
          <div id="captain-map"></div>
          <button type="button" class="primary-btn" style="margin-top:10px;padding:10px;font-size:13px;" id="startCaptainTripBtn">تأكيد الوصول للزبون وبدء الرحلة</button>
          <button type="button" class="primary-btn blue" style="margin-top:8px;padding:10px;font-size:13px;display:none;" id="completeCaptainTripBtn">إتمام الرحلة والوصول</button>
        </div>
      `;

      const driverCard = driverView.querySelector(".driver-card") || driverView;
      driverCard.appendChild(dispatchBox);
    }
  }

  function getActiveRequestItem() {
    if (!nearbyRequestsQueue.length) return null;
    return nearbyRequestsQueue[currentQueueIndex % nearbyRequestsQueue.length];
  }

  async function drawRouteOnMap(mapObj, existingLayerRefSetter, fromCoords, toCoords, color) {
    if (!mapObj || typeof L === "undefined" || !fromCoords || !toCoords) return null;
    const coords = await fetchRoadRouteCoords(fromCoords, toCoords);
    const poly = L.polyline(coords, {
      color: color || "#FF7A1A",
      weight: 4,
      opacity: 0.9
    }).addTo(mapObj);
    existingLayerRefSetter(poly);
    return poly;
  }

  function buildCaptainCarMarkerIcon() {
    const cap = getCaptainProfile();
    const carLabel = cap.car ? ` • ${cap.car}` : "";
    return L.divIcon({
      className: "",
      html: `<div style="background:#111827;color:#FBBF24;font-size:11px;font-weight:900;padding:4px 9px;border-radius:999px;border:2px solid #FBBF24;white-space:nowrap;box-shadow:0 3px 8px rgba(0,0,0,0.32);">🚗 كابتن${carLabel}</div>`,
      iconSize: [120, 28],
      iconAnchor: [60, 14]
    });
  }

  async function renderRadarMapWithRequests(selectedReq) {
    if (typeof L === "undefined") return;
    const radarEl = document.getElementById("captain-radar-map");
    if (!radarEl) return;

    const countBadge = document.getElementById("radarRequestsCountBadge");
    if (countBadge) countBadge.textContent = `${nearbyRequestsQueue.length} طلب نشط`;

    const nearLabel = document.getElementById("nearestRequestDistLabel");
    if (nearLabel) {
      nearLabel.textContent = nearbyRequestsQueue.length
        ? `📍 الطلبات القريبة: ${nearbyRequestsQueue.length} (أقرب مسافة ${selectedReq ? selectedReq.distanceKm.toFixed(1) : "0.0"} كم)`
        : "📍 الطلبات القريبة: 0";
    }

    const carPinStatus = document.getElementById("captainCarPinStatus");
    if (carPinStatus) {
      const cap = getCaptainProfile();
      carPinStatus.textContent = `🚗 ${cap.name} (${cap.car || "مركبة"})`;
    }

    if (!radarMapInstance) {
      radarMapInstance = L.map("captain-radar-map", { zoomControl: false }).setView(liveCaptainCoords || BAGHDAD_CENTER, 12);
      addSmartMapTiles(radarMapInstance);
    }

    if (radarCaptainMarker) {
      radarMapInstance.removeLayer(radarCaptainMarker);
      radarCaptainMarker = null;
    }
    radarCaptainMarker = L.marker(liveCaptainCoords || BAGHDAD_CENTER, {
      icon: buildCaptainCarMarkerIcon(),
      zIndexOffset: 1000
    }).addTo(radarMapInstance);

    radarRequestMarkers.forEach(m => radarMapInstance.removeLayer(m));
    radarRequestMarkers = [];

    const boundsPoints = [liveCaptainCoords || BAGHDAD_CENTER];

    nearbyRequestsQueue.forEach((req, idx) => {
      if (!Array.isArray(req.customerCoords)) return;
      boundsPoints.push(req.customerCoords);
      const isSelected = selectedReq && req.id === selectedReq.id;
      const pinIcon = L.divIcon({
        className: "",
        html: `<div style="background:${isSelected ? "#FF7A1A" : "#1D4ED8"};color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">طلب ${idx + 1} • ${req.fareText}</div>`,
        iconSize: [110, 26],
        iconAnchor: [55, 13]
      });

      const marker = L.marker(req.customerCoords, { icon: pinIcon }).addTo(radarMapInstance);
      marker.on("click", function () {
        currentQueueIndex = idx;
        startRequestCountdownForCurrentItem();
      });
      radarRequestMarkers.push(marker);
    });

    if (radarRouteLayer) {
      radarMapInstance.removeLayer(radarRouteLayer);
      radarRouteLayer = null;
    }

    if (selectedReq && Array.isArray(selectedReq.customerCoords) && Array.isArray(selectedReq.dropoffCoords)) {
      boundsPoints.push(selectedReq.dropoffCoords);
      const routePoly = await drawRouteOnMap(
        radarMapInstance,
        (layer) => { radarRouteLayer = layer; },
        selectedReq.customerCoords,
        selectedReq.dropoffCoords,
        "#FF7A1A"
      );
      if (routePoly) {
        const b = L.latLngBounds(boundsPoints);
        radarMapInstance.fitBounds(b, { padding: [28, 28], maxZoom: 15 });
      }
    } else if (boundsPoints.length > 1) {
      radarMapInstance.fitBounds(L.latLngBounds(boundsPoints), { padding: [28, 28], maxZoom: 15 });
    }

    setTimeout(() => {
      if (radarMapInstance) radarMapInstance.invalidateSize();
    }, 200);
  }

  function updateTimerBadgeUI(sec) {
    const badge = document.getElementById("captainAcceptTimerBadge");
    if (!badge) return;
    badge.textContent = `⏱️ ${sec} ثانية للقبول`;
    if (sec <= 10) {
      badge.classList.add("urgent");
    } else {
      badge.classList.remove("urgent");
    }
  }

  function stopRequestCountdown() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  }

  function startRequestCountdownForCurrentItem() {
    stopRequestCountdown();
    const item = getActiveRequestItem();
    const cardEl = document.getElementById("captainLiveRequestCard");
    const emptyEl = document.getElementById("captainNoRequestsBox");

    if (!item) {
      if (cardEl) cardEl.style.display = "none";
      if (emptyEl) emptyEl.style.display = "block";
      renderRadarMapWithRequests(null);
      return;
    }

    if (emptyEl) emptyEl.style.display = "none";
    remainingAcceptSeconds = ACCEPT_WINDOW_SECONDS;

    document.getElementById("liveReqBadgeTitle").textContent = "طلب زبون مباشر ☁️";
    document.getElementById("liveReqStageText").textContent = item.stageLabel;
    const distEl = document.getElementById("liveReqDistText");
    if (distEl) distEl.textContent = `📏 المسافة: ${Number(item.distanceKm || 0).toFixed(1)} كم`;
    document.getElementById("liveReqFromText").textContent = item.from;
    document.getElementById("liveReqToText").textContent = item.to;
    document.getElementById("liveReqFareText").textContent = item.fareText;
    if (cardEl) cardEl.style.display = "block";

    updateTimerBadgeUI(remainingAcceptSeconds);
    renderRadarMapWithRequests(item);

    countdownInterval = setInterval(() => {
      remainingAcceptSeconds -= 1;
      updateTimerBadgeUI(Math.max(0, remainingAcceptSeconds));

      if (remainingAcceptSeconds <= 0) {
        stopRequestCountdown();
        if (nearbyRequestsQueue.length > 1) {
          currentQueueIndex = (currentQueueIndex + 1) % nearbyRequestsQueue.length;
        }
        startRequestCountdownForCurrentItem();
      }
    }, 1000);
  }

  async function renderCaptainMap(trip) {
    if (typeof L === "undefined" || !trip) return;
    const mapEl = document.getElementById("captain-map");
    if (!mapEl) return;

    const custPos = Array.isArray(trip.customerCoords) ? trip.customerCoords : BAGHDAD_CENTER;
    const dropPos = Array.isArray(trip.dropoffCoords) ? trip.dropoffCoords : custPos;
    const carPos = liveCaptainCoords || custPos;

    if (!captainMapInstance) {
      captainMapInstance = L.map("captain-map", { zoomControl: false }).setView(custPos, 13);
      addSmartMapTiles(captainMapInstance);
    }

    if (tripCarMarker) captainMapInstance.removeLayer(tripCarMarker);
    if (customerPinMarker) captainMapInstance.removeLayer(customerPinMarker);
    if (dropoffPinMarker) captainMapInstance.removeLayer(dropoffPinMarker);
    if (captainRouteLayer) captainMapInstance.removeLayer(captainRouteLayer);

    tripCarMarker = L.marker(carPos, { icon: buildCaptainCarMarkerIcon(), zIndexOffset: 1000 }).addTo(captainMapInstance);

    const customerIcon = L.divIcon({
      className: "",
      html: `<div style="background:#FF7A1A;color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">من أين • الزبون</div>`,
      iconSize: [98, 26],
      iconAnchor: [49, 13]
    });

    const dropoffIcon = L.divIcon({
      className: "",
      html: `<div style="background:#1D4ED8;color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">إلى أين • الوجهة</div>`,
      iconSize: [98, 26],
      iconAnchor: [49, 13]
    });

    customerPinMarker = L.marker(custPos, { icon: customerIcon }).addTo(captainMapInstance);
    dropoffPinMarker = L.marker(dropPos, { icon: dropoffIcon }).addTo(captainMapInstance);

    const routeFrom = trip.status === "accepted" ? carPos : custPos;
    const routeTo = trip.status === "accepted" ? custPos : dropPos;

    const routePoly = await drawRouteOnMap(
      captainMapInstance,
      (layer) => { captainRouteLayer = layer; },
      routeFrom,
      routeTo,
      "#FF7A1A"
    );

    if (routePoly) {
      captainMapInstance.fitBounds(L.latLngBounds([carPos, custPos, dropPos]), { padding: [30, 30] });
    }
    setTimeout(() => {
      if (captainMapInstance) captainMapInstance.invalidateSize();
    }, 200);
  }

  function showAcceptedTripInCaptain(trip) {
    const box = document.getElementById("captainAcceptedTripBox");
    const reqCard = document.getElementById("captainLiveRequestCard");
    const emptyEl = document.getElementById("captainNoRequestsBox");
    if (!box) return;

    if (reqCard) reqCard.style.display = "none";
    if (emptyEl) emptyEl.style.display = "none";

    const isStarted = trip.status === "in_progress";
    document.getElementById("activeTripStageHeading").textContent = isStarted
      ? RIDE_STAGES.in_progress.label
      : RIDE_STAGES.accepted.label;
    document.getElementById("acceptedFromText").textContent = trip.from;
    document.getElementById("acceptedToText").textContent = trip.to;
    document.getElementById("acceptedTripFare").textContent = trip.fareText;

    const startBtn = document.getElementById("startCaptainTripBtn");
    const completeBtn = document.getElementById("completeCaptainTripBtn");
    if (startBtn) startBtn.style.display = isStarted ? "none" : "block";
    if (completeBtn) completeBtn.style.display = isStarted ? "block" : "none";

    box.style.display = "block";
    renderCaptainMap(trip);
  }

  const acceptLiveBtn = document.getElementById("captainAcceptLiveBtn");
  if (acceptLiveBtn) {
    acceptLiveBtn.addEventListener("click", async function () {
      const item = getActiveRequestItem();
      if (!item) return;

      stopRequestCountdown();
      const cap = getCaptainProfile();
      const stageInfo = RIDE_STAGES.accepted;

      activeTripData = {
        ...item,
        status: "accepted",
        stageLabel: stageInfo.label
      };

      const cloudDb = await ensureFirestore();
      if (cloudDb && item.id) {
        await cloudDb.collection(RIDES_COLLECTION).doc(item.id).update({
          "الحالة": stageInfo.statusAr,
          status: "accepted",
          "المرحلة": "accepted",
          "وصف المرحلة": stageInfo.label,
          captainName: cap.name,
          captainPhone: cap.phone,
          captainCar: cap.car,
          acceptedAt: new Date().toLocaleString("ar-IQ")
        }).catch(() => {});
      }

      showAcceptedTripInCaptain(activeTripData);
      notify("تم قبول الرحلة — المرحلة الآن: الكابتن في الطريق");
    });
  }

  const startTripBtn = document.getElementById("startCaptainTripBtn");
  if (startTripBtn) {
    startTripBtn.addEventListener("click", async function () {
      if (!activeTripData) return;
      const stageInfo = RIDE_STAGES.in_progress;
      activeTripData.status = "in_progress";
      activeTripData.stageLabel = stageInfo.label;

      const cloudDb = await ensureFirestore();
      if (cloudDb && activeTripData.id) {
        await cloudDb.collection(RIDES_COLLECTION).doc(activeTripData.id).update({
          "الحالة": stageInfo.statusAr,
          status: "in_progress",
          "المرحلة": "in_progress",
          "وصف المرحلة": stageInfo.label,
          startedAt: new Date().toLocaleString("ar-IQ")
        }).catch(() => {});
      }

      showAcceptedTripInCaptain(activeTripData);
      notify("تم بدء الرحلة إلى الوجهة ✓");
    });
  }

  const completeTripBtn = document.getElementById("completeCaptainTripBtn");
  if (completeTripBtn) {
    completeTripBtn.addEventListener("click", async function () {
      if (!activeTripData) return;
      await creditCaptainOnTripComplete(activeTripData);

      const stageInfo = RIDE_STAGES.completed;
      const cloudDb = await ensureFirestore();
      if (cloudDb && activeTripData.id) {
        await cloudDb.collection(RIDES_COLLECTION).doc(activeTripData.id).update({
          "الحالة": stageInfo.statusAr,
          status: "completed",
          "المرحلة": "completed",
          "وصف المرحلة": stageInfo.label,
          completedAt: new Date().toLocaleString("ar-IQ")
        }).catch(() => {});
      }

      activeTripData = null;
      if (lastPaidTrip) lastPaidTrip.paidFromWallet = false;
      document.getElementById("captainAcceptedTripBox").style.display = "none";
      startRequestCountdownForCurrentItem();
      notify("تم إتمام الرحلة بنجاح ✓");
    });
  }

  // 9. شريط التنقل السفلي ومزامنة التبديل العلوي للوضع
  const bottomBar = document.createElement("nav");
  bottomBar.className = "saree-bottom-nav";
  bottomBar.id = "sareeBottomNav";
  bottomBar.innerHTML = `
    <button type="button" class="saree-nav-btn active" id="pNavHome"><span>🏠</span><span>الرئيسية</span></button>
    <button type="button" class="saree-nav-btn" id="pNavDiscounts"><span>🏷️</span><span>الخصومات</span></button>
    <button type="button" class="saree-nav-btn" id="pNavAccount"><span>👤</span><span>الحساب</span></button>
  `;
  shell.appendChild(bottomBar);

  function setBottomActive(id) {
    bottomBar.querySelectorAll(".saree-nav-btn").forEach(btn => btn.classList.remove("active"));
    const el = document.getElementById(id);
    if (el) el.classList.add("active");
  }

  function refreshAccountInfo() {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    const nameEl = document.getElementById("patchAccName");
    const roleEl = document.getElementById("patchAccRole");
    if (cap && nameEl && roleEl) {
      nameEl.textContent = cap.name;
      roleEl.textContent = `كابتن مسجل • ${cap.car}`;
    } else if (nameEl && roleEl) {
      nameEl.textContent = "مستخدم تكسي سريع";
      roleEl.textContent = "حساب زبون • بغداد";
    }
  }

  function syncCaptainViewActivation() {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    const drvTitle = document.querySelector("#driverView h3");
    if (cap && drvTitle) {
      drvTitle.textContent = `لوحة الكابتن - ${cap.name} (${cap.car})`;
    }
    startCaptainLiveLocationTracking(() => {
      if (activeTripData) {
        renderCaptainMap(activeTripData);
      } else {
        renderRadarMapWithRequests(getActiveRequestItem());
      }
    });
    listenToCloudRideRequests();
    if (activeTripData) {
      showAcceptedTripInCaptain(activeTripData);
    } else {
      startRequestCountdownForCurrentItem();
    }
    setTimeout(() => {
      if (radarMapInstance) radarMapInstance.invalidateSize();
      if (captainMapInstance) captainMapInstance.invalidateSize();
    }, 220);
  }

  function openPatchView(viewId, bottomTabId) {
    localStorage.setItem("saree_last_active_view", viewId);
    shell.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
    const target = document.getElementById(viewId);
    if (target) target.classList.add("active");
    if (bottomTabId) setBottomActive(bottomTabId);

    if (viewId === "customerView") {
      refreshWalletDisplays();
      attachCustomerMapTracker();
      if (typeof window.map !== "undefined" && window.map) {
        setTimeout(() => window.map.invalidateSize(), 200);
      }
    }
    if (viewId === "driverView") {
      syncCaptainViewActivation();
    } else {
      stopRequestCountdown();
    }
    if (viewId === "sareeCardsPatch") refreshWalletDisplays();
    if (viewId === "sareeAccountPatch") refreshAccountInfo();
  }

  function openCaptainFlow() {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    if (cap) {
      const roleLabel = document.getElementById("roleLabel");
      if (roleLabel) roleLabel.textContent = "وضع الكابتن (تبديل)";
      openPatchView("driverView", "pNavAccount");
    } else {
      openPatchView("sareeCaptainRegPatch", "pNavAccount");
    }
  }

  // مراقبة التبديل المباشر من أعلى الشاشة إلى وضع الكابتن
  if (header) {
    header.addEventListener("click", function () {
      setTimeout(() => {
        if (isCaptainModeVisible()) {
          localStorage.setItem("saree_last_active_view", "driverView");
          syncCaptainViewActivation();
        }
      }, 120);
    });
  }

  if (driverView) {
    const drvObserver = new MutationObserver(() => {
      if (isCaptainModeVisible()) {
        localStorage.setItem("saree_last_active_view", "driverView");
        syncCaptainViewActivation();
      } else {
        stopRequestCountdown();
      }
    });
    drvObserver.observe(driverView, { attributes: true, attributeFilter: ["class", "style"] });
  }

  shell.querySelectorAll("[data-back-home]").forEach(btn => {
    btn.addEventListener("click", () => openPatchView("sareeHomePatch", "pNavHome"));
  });

  document.getElementById("patchTaxiBtn").addEventListener("click", () => openPatchView("customerView", "pNavHome"));
  document.getElementById("patchFoodBtn").addEventListener("click", () => notify("قسم الطعام قيد التفعيل في تطبيق تكسي سريع"));
  document.getElementById("patchLaterBtn").addEventListener("click", () => openPatchView("sareePayLaterPatch", "pNavHome"));
  document.getElementById("patchCaptainBtn").addEventListener("click", openCaptainFlow);
  document.getElementById("patchCardsBtn").addEventListener("click", () => openPatchView("sareeCardsPatch", "pNavHome"));

  document.getElementById("pNavHome").addEventListener("click", () => openPatchView("sareeHomePatch", "pNavHome"));
  document.getElementById("pNavDiscounts").addEventListener("click", () => openPatchView("sareeDiscountsPatch", "pNavDiscounts"));
  document.getElementById("pNavAccount").addEventListener("click", () => openPatchView("sareeAccountPatch", "pNavAccount"));

  document.getElementById("accGoTaxiRow").addEventListener("click", () => openPatchView("customerView", "pNavHome"));
  document.getElementById("accGoCardsRow").addEventListener("click", () => openPatchView("sareeCardsPatch", "pNavAccount"));
  document.getElementById("accGoCaptainRow").addEventListener("click", openCaptainFlow);

  document.getElementById("copyPromoBtn").addEventListener("click", () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText("BAGHDAD20").catch(() => {});
    }
    notify("تم نسخ رمز الخصم BAGHDAD20");
  });

  document.getElementById("activatePayLaterBtn").addEventListener("click", async () => {
    updatePayLaterUI(true);
    try {
      await syncUserProfileToCloud({ payLaterEnabled: true, payLaterActivatedAt: new Date().toLocaleString("ar-IQ") });
      notify("تم تفعيل خدمة ادفع بعدين وحفظها في السحابة ✓");
    } catch (_) {
      notify("تم التفعيل محلياً وسيتم الحفظ عند توفر الاتصال بالسحابة");
    }
  });

  document.getElementById("saveCapBtn").addEventListener("click", async () => {
    const name = document.getElementById("patchCapName").value.trim();
    const phone = document.getElementById("patchCapPhone").value.trim();
    const car = document.getElementById("patchCapCar").value.trim();
    if (!name || !phone || !car) {
      notify("يرجى إكمال حقول الكابتن");
      return;
    }

    const saveBtn = document.getElementById("saveCapBtn");
    saveBtn.disabled = true;
    saveBtn.textContent = "جاري الحفظ في السحابة...";

    try {
      const capPayload = {
        name,
        phone,
        car,
        status: "active",
        registeredAt: new Date().toLocaleString("ar-IQ"),
        timestamp: Date.now()
      };

      localStorage.setItem("saree_cap_data", JSON.stringify(capPayload));

      const cloudDb = await ensureFirestore();
      if (cloudDb) {
        const cleanPhone = phone.replace(/[^\d]/g, "") || getCaptainWalletId();
        await cloudDb.collection("captains").doc("cap_" + cleanPhone).set(capPayload, { merge: true });
      }
      await syncUserProfileToCloud({ role: "captain", captainName: name, captainPhone: phone, captainCar: car });

      notify("تم تسجيل الكابتن وحفظه في السحابة بنجاح ✓");
      openCaptainFlow();
    } catch (err) {
      notify("تم الحفظ محلياً، تعذر الاتصال بالسحابة: " + (err.message || ""));
      openCaptainFlow();
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "حفظ والانتقال للوحة الكابتن";
    }
  });

  loadUserProfileFromCloud();
  refreshWalletDisplays();
  listenToCloudRideRequests();
});
// === ربط تطبيق تكسي سريع بـ OpenStreetMap (خرائط + تحديد نقاط + مسار) ===
(function initOpenStreetMapBridge() {
  const BAGHDAD_CENTER = [33.3152, 44.3661];
  const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const OSM_ATTRIBUTION = "&copy; OpenStreetMap contributors";

  let customerOsmMap = null;
  let osmPickupMarker = null;
  let osmDropoffMarker = null;
  let osmRoutePolyline = null;
  let pickingStage = "pickup"; // "pickup" ثم "dropoff"

  function ensureLeafletAssets() {
    return new Promise((resolve, reject) => {
      if (!document.querySelector('link[href*="leaflet.css"]')) {
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(css);
      }

      if (typeof L !== "undefined") {
        resolve(L);
        return;
      }

      const existingScript = document.querySelector('script[src*="leaflet.js"]');
      if (existingScript) {
        existingScript.addEventListener("load", () => resolve(L));
        existingScript.addEventListener("error", reject);
        return;
      }

      const js = document.createElement("script");
      js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      js.onload = () => resolve(L);
      js.onerror = reject;
      document.head.appendChild(js);
    });
  }

  function addOsmTileLayer(mapInstance) {
    const layer = L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19
    });
    layer.on("tileerror", function () {
      if (typeof showToast === "function") {
        showToast("تعذر تحميل بعض أجزاء خريطة OpenStreetMap، تحقق من الاتصال");
      }
    });
    layer.addTo(mapInstance);
    return layer;
  }

  function ensureCustomerMapContainer() {
    const customerView = document.getElementById("customerView");
    if (!customerView) return null;

    let mapBox = document.getElementById("sareeOsmCustomerMap");
    if (!mapBox) {
      mapBox = document.createElement("div");
      mapBox.id = "sareeOsmCustomerMap";
      mapBox.style.cssText = `
        width: 100%;
        height: 230px;
        border-radius: 16px;
        overflow: hidden;
        border: 1px solid #E5E7EB;
        margin: 10px 0;
        z-index: 1;
      `;

      const pickupInput = document.getElementById("pickupInput");
      if (pickupInput && pickupInput.parentElement) {
        pickupInput.parentElement.insertAdjacentElement("afterend", mapBox);
      } else {
        customerView.prepend(mapBox);
      }
    }
    return mapBox;
  }

  async function drawOsmTripRoute(fromLatLng, toLatLng) {
    if (!customerOsmMap || !fromLatLng || !toLatLng) return;

    if (osmRoutePolyline) {
      customerOsmMap.removeLayer(osmRoutePolyline);
      osmRoutePolyline = null;
    }

    let coords = [fromLatLng, toLatLng];
    let distanceKm = null;

    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${fromLatLng[1]},${fromLatLng[0]};${toLatLng[1]},${toLatLng[0]}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const route = data && data.routes && data.routes[0];
        if (route && route.geometry && Array.isArray(route.geometry.coordinates)) {
          coords = route.geometry.coordinates.map(pt => [pt[1], pt[0]]);
        }
        if (route && typeof route.distance === "number") {
          distanceKm = route.distance / 1000;
        }
      }
    } catch (_) {
      // استخدام الخط المباشر الاحتياطي عند تعذر الاتصال بـ OSRM
    }

    osmRoutePolyline = L.polyline(coords, {
      color: "#FF7A1A",
      weight: 4,
      opacity: 0.92
    }).addTo(customerOsmMap);

    customerOsmMap.fitBounds(osmRoutePolyline.getBounds(), { padding: [24, 24] });

    if (distanceKm !== null) {
      const estimatedFare = Math.max(3000, Math.round((2000 + distanceKm * 1000) / 500) * 500);
      const fareEl = document.getElementById("fareAmount");
      if (fareEl && (!fareEl.textContent || fareEl.textContent.trim() === "0 د.ع")) {
        fareEl.textContent = estimatedFare.toLocaleString() + " د.ع";
      }
    }
  }

  function setOsmPoint(type, latLng) {
    const pickupInput = document.getElementById("pickupInput");
    const dropoffInput = document.getElementById("dropoffInput");
    const coordLabel = `${latLng[0].toFixed(4)}, ${latLng[1].toFixed(4)}`;

    if (type === "pickup") {
      if (osmPickupMarker) customerOsmMap.removeLayer(osmPickupMarker);
      osmPickupMarker = L.marker(latLng).addTo(customerOsmMap).bindPopup("نقطة الانطلاق").openPopup();
      if (pickupInput && !pickupInput.value.trim()) {
        pickupInput.value = `موقع محدد (${coordLabel})`;
      }
      window.startLatLng = latLng;
      pickingStage = "dropoff";
    } else {
      if (osmDropoffMarker) customerOsmMap.removeLayer(osmDropoffMarker);
      osmDropoffMarker = L.marker(latLng).addTo(customerOsmMap).bindPopup("الوجهة").openPopup();
      if (dropoffInput && !dropoffInput.value.trim()) {
        dropoffInput.value = `وجهة محددة (${coordLabel})`;
      }
      window.endLatLng = latLng;
      pickingStage = "pickup";
    }

    if (window.startLatLng && window.endLatLng) {
      drawOsmTripRoute(window.startLatLng, window.endLatLng);
    }
  }

  async function mountCustomerOsmMap() {
    const mapContainer = ensureCustomerMapContainer();
    if (!mapContainer) return;

    await ensureLeafletAssets();

    if (!customerOsmMap) {
      customerOsmMap = L.map(mapContainer.id, { zoomControl: true }).setView(BAGHDAD_CENTER, 12);
      addOsmTileLayer(customerOsmMap);
      window.map = customerOsmMap;

      customerOsmMap.on("click", function (e) {
        const clicked = [e.latlng.lat, e.latlng.lng];
        setOsmPoint(pickingStage, clicked);
      });

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            const userPos = [pos.coords.latitude, pos.coords.longitude];
            customerOsmMap.setView(userPos, 14);
            if (!window.startLatLng) {
              setOsmPoint("pickup", userPos);
            }
          },
          function () {
            customerOsmMap.setView(BAGHDAD_CENTER, 12);
          },
          { enableHighAccuracy: true, timeout: 6000 }
        );
      }
    }

    setTimeout(() => {
      if (customerOsmMap) customerOsmMap.invalidateSize();
    }, 250);
  }

  function hookCustomerViewActivation() {
    const taxiBtn = document.getElementById("patchTaxiBtn");
    const accTaxiRow = document.getElementById("accGoTaxiRow");
    const navHome = document.getElementById("pNavHome");

    [taxiBtn, accTaxiRow, navHome].forEach(el => {
      if (el) {
        el.addEventListener("click", () => {
          setTimeout(mountCustomerOsmMap, 120);
        });
      }
    });

    const customerView = document.getElementById("customerView");
    if (customerView) {
      new MutationObserver(() => {
        if (customerView.classList.contains("active")) {
          mountCustomerOsmMap();
        }
      }).observe(customerView, { attributes: true, attributeFilter: ["class"] });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hookCustomerViewActivation);
  } else {
    hookCustomerViewActivation();
  }
})();
