/* =====================================================================
   تكسي سريع - شاشة الكابتن + التسجيل الموثق (الجزء 1 من 3)
   ===================================================================== */
window.addEventListener("load", function () {
  /* ---------- إعدادات يمكنك تعديلها ---------- */
  const SUPPORT_PHONE = "07700000000";      // ← ضع رقم الدعم الحقيقي هنا
  const SUPPORT_WHATSAPP = "9647700000000"; // ← رقم واتساب الدعم بصيغة دولية بدون +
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
  const TRIP_KEY = "saree_cap_active_trip";
  const CAP_DATA_KEY = "saree_cap_data";
  const DEST_PRESETS = [
    { name: "أي وجهة", lat: null, lng: null },
    { name: "المنصور", lat: 33.3145, lng: 44.3418 },
    { name: "الكرادة", lat: 33.3000, lng: 44.4300 },
    { name: "الأعظمية", lat: 33.3718, lng: 44.3615 },
    { name: "الكاظمية", lat: 33.3798, lng: 44.3375 },
    { name: "الجادرية", lat: 33.2725, lng: 44.3782 },
    { name: "زيونة", lat: 33.3256, lng: 44.4485 },
    { name: "مطار بغداد", lat: 33.2625, lng: 44.2346 }
  ];

  const App = window.SareeApp || {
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
  };

  /* ---------- الحالة ---------- */
  let isOnline = false;
  let capBalance = 0;
  let capMap = null;
  let ordersLayer = null;
  let tripLayer = null;
  let carMarker = null;
  let accCircle = null;
  let unsubOrders = null;
  let unsubWallet = null;
  let unsubTripChat = null;
  let watchId = null;
  let activeTrip = null;
  let follow = true;
  let gotFirstFix = false;
  let lastPublish = 0;
  let lastRender = 0;
  let allPending = [];
  let selectedId = null;
  const skipped = new Set();

  const FALLBACK_POS = [App.BAGHDAD_LAT, App.BAGHDAD_LNG];
  let capPos = (function () {
    try {
      const p = JSON.parse(localStorage.getItem("saree_cap_last_pos") || "null");
      if (Array.isArray(p) && p.length === 2) return p;
    } catch (e) {}
    return FALLBACK_POS.slice();
  })();

  const prefs = (function () {
    const d = { radius: 5, cats: { "توفير": true, "سوبر": true, "بلس": true }, intercity: false, destIdx: 0 };
    try {
      const s = JSON.parse(localStorage.getItem("saree_cap_prefs") || "null");
      if (s) return Object.assign(d, s, { cats: Object.assign(d.cats, s.cats || {}) });
    } catch (e) {}
    return d;
  })();
  function savePrefs() { localStorage.setItem("saree_cap_prefs", JSON.stringify(prefs)); }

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

  // التحقق من صيغة الهاتف العراقي +9647XXXXXXXXX
  function normalizeIraqPhone(raw) {
    let digits = String(raw || "").replace(/[^\d]/g, "");
    if (digits.startsWith("00964")) digits = digits.slice(5);
    else if (digits.startsWith("964")) digits = digits.slice(3);
    else if (digits.startsWith("0")) digits = digits.slice(1);
    if (!/^7[3-9]\d{8}$/.test(digits)) return null;
    return "+964" + digits;
  }

  function isCaptainRegistered() {
    try {
      const c = JSON.parse(localStorage.getItem(CAP_DATA_KEY) || "null");
      return !!(c && c.name && c.car && c.color && normalizeIraqPhone(c.phone));
    } catch (_) { return false; }
  }

  // مزامنة ملف الكابتن في Firestore ليتوافق مع قواعد الأمان (captains / captain_profiles / users)
  async function syncCaptainDocToFirestore(capData) {
    const db = getDb();
    const user = await ensureAuthUser();
    if (!db || !user || !capData) return false;
    const docPayload = {
      uid: user.uid,
      role: "captain",
      isCaptain: true,
      active: true,
      name: capData.name,
      fullName: capData.name,
      phone: capData.phone,
      car: capData.car,
      carType: capData.car,
      color: capData.color,
      carColor: capData.color,
      plate: capData.plate || "غير محدد",
      plateNumber: capData.plate || "غير محدد",
      updatedAt: Date.now()
    };
    try {
      await db.collection("captains").doc(user.uid).set(docPayload, { merge: true });
    } catch (_) {}
    try {
      await db.collection("captain_profiles").doc(user.uid).set(docPayload, { merge: true });
    } catch (_) {}
    try {
      await db.collection("users").doc(user.uid).set({ role: "captain", isCaptain: true, phone: capData.phone, name: capData.name }, { merge: true });
    } catch (_) {}
    return true;
  }

  function distKm(a, b) {
    const R = 6371, rad = (x) => x * Math.PI / 180;
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  function fmtDist(km) { return km < 1 ? Math.round(km * 1000) + " م" : km.toFixed(1) + " كم"; }
  function fmtEta(km) { return Math.max(1, Math.round(km / 25 * 60)) + " د"; }
  function validPt(p) { return Array.isArray(p) && p.length === 2 && isFinite(Number(p[0])) && isFinite(Number(p[1])); }
  function capIdOf(cap) {
    if (typeof firebase !== "undefined" && firebase.auth && firebase.auth().currentUser) {
      return firebase.auth().currentUser.uid;
    }
    return "cap_" + String((cap && cap.phone) || "9647700000000").replace(/[^\d]/g, "");
  }

  function renderDrawerAvatar(cap) {
    const box = $("cDrawerAvatar");
    if (!box) return;
    const photo = cap && (cap.avatarUrl || cap.photoURL || cap.photo || cap.image);
    if (photo) {
      box.innerHTML = '<img src="' + esc(photo) + '" alt="' + esc((cap && cap.name) || "كابتن") + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block">';
      const img = box.querySelector("img");
      if (img) img.onerror = function () { box.textContent = "👤"; };
    } else {
      box.textContent = "👤";
    }
  }

  function loadCaptainProfile() {
    let cap = null;
    try { cap = JSON.parse(localStorage.getItem(CAP_DATA_KEY) || "null"); } catch (e) {}
    if (cap) {
      $("cProfName").textContent = cap.name || "كابتن سريع";
      $("cProfPhone").textContent = cap.phone || "+9647700000000";
      if ($("cProfCarInfo")) {
        $("cProfCarInfo").textContent = (cap.car || "") + (cap.color ? " • " + cap.color : "");
      }
      renderDrawerAvatar(cap);
    } else {
      renderDrawerAvatar(null);
    }
    return cap;
     }  /* ---------- التنسيقات ---------- */
  const st = document.createElement("style");
  st.textContent = `
    #toast { z-index: 99999 !important; }

    #sareeCaptainScreen {
      position: fixed !important; inset: 0 !important; max-width: 480px; margin: 0 auto;
      background: #E5E7EB; z-index: 9500 !important; display: none; flex-direction: column; overflow: hidden;
    }
    #sareeCaptainScreen.active { display: flex !important; }
    #capFullMap { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }

    /* شاشة تسجيل الكابتن */
    .c-reg-overlay {
      position: absolute; inset: 0; z-index: 800; background: #F8FAFC;
      display: none; flex-direction: column; overflow-y: auto; padding: 20px 18px 28px; text-align: right;
    }
    .c-reg-overlay.open { display: flex; }
    .c-reg-card {
      background: #fff; border-radius: 20px; padding: 20px 16px;
      box-shadow: 0 6px 24px rgba(0,0,0,.08); border: 1px solid #E2E8F0;
    }
    .c-reg-field { margin-bottom: 14px; }
    .c-reg-field label { display: block; font-size: 12px; font-weight: 900; color: #1E293B; margin-bottom: 6px; }
    .c-reg-inp {
      width: 100%; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 12px;
      font-size: 14px; font-weight: 800; color: #0F172A; background: #fff; box-sizing: border-box;
    }
    .c-reg-inp:focus { outline: none; border-color: #0D25E8; }
    .c-phone-wrap {
      display: flex; align-items: center; direction: ltr; border: 1.5px solid #CBD5E1;
      border-radius: 12px; overflow: hidden; background: #fff;
    }
    .c-phone-wrap:focus-within { border-color: #0D25E8; }
    .c-phone-prefix {
      background: #EFF6FF; color: #0D25E8; font-weight: 900; font-size: 14px;
      padding: 12px 12px; border-right: 1.5px solid #CBD5E1; user-select: none;
    }
    .c-phone-inp {
      flex: 1; border: none; padding: 12px; font-size: 15px; font-weight: 900;
      letter-spacing: 0.5px; color: #0F172A; outline: none;
    }

    .c-top-bar {
      position: absolute; top: 14px; left: 14px; right: 14px; z-index: 500;
      display: flex; justify-content: space-between; align-items: flex-start; pointer-events: none;
    }
    .c-left-col { pointer-events: auto; display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .c-sq-btn {
      pointer-events: auto; width: 44px; height: 44px; border-radius: 12px; background: #fff;
      border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 18px; font-weight: 900; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
    }
    .c-rating-pill { background: #fff; border-radius: 8px; padding: 2px 10px; font-size: 11px; font-weight: 900; color: #1F2937; box-shadow: 0 2px 8px rgba(0,0,0,.12); }
    .c-bal-card { pointer-events: auto; background: #fff; border-radius: 16px; padding: 10px 14px; box-shadow: 0 6px 18px rgba(0,0,0,.15); min-width: 205px; text-align: center; }
    .c-bal-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; font-weight: 900; font-size: 15px; }
    .c-bal-exp { display: none; margin-top: 10px; padding-top: 8px; border-top: 1px solid #F3F4F6; }
    .c-bal-exp.open { display: block; }
    .c-slider-wrap { position: relative; margin: 18px 0 6px; }
    .c-prog { height: 7px; background: #E5E7EB; border-radius: 99px; overflow: hidden; }
    .c-prog-fill { height: 100%; background: #10B981; width: 70%; transition: all .25s; }
    .c-prog-fill.neg { background: #DC2626; width: 35%; }
    .c-bal-bubble { position: absolute; top: -22px; right: 22%; background: #059669; color: #fff; font-size: 10px; font-weight: 900; padding: 2px 7px; border-radius: 99px; }
    .c-bal-bubble.neg { background: #DC2626; }

    .c-gps-banner {
      position: absolute; left: 14px; right: 14px; top: 78px; z-index: 480; display: none;
      background: #FEF3C7; color: #92400E; border-radius: 12px; padding: 8px 12px; font-size: 12px; font-weight: 800;
      align-items: center; justify-content: space-between; gap: 8px; box-shadow: 0 3px 10px rgba(0,0,0,.12);
    }
    .c-gps-banner.show { display: flex; }
    .c-gps-banner button { background: #92400E; color: #fff; border: none; border-radius: 8px; padding: 5px 10px; font-weight: 800; font-size: 11px; cursor: pointer; }

    .c-gps-btn, .c-near-btn {
      position: absolute; bottom: 176px; z-index: 500; border: none; background: #fff;
      box-shadow: 0 4px 12px rgba(0,0,0,.15); cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .c-gps-btn { right: 14px; width: 42px; height: 42px; border-radius: 50%; font-size: 18px; }
    .c-gps-btn.following { background: #0D25E8; color: #fff; }
    .c-near-btn { left: 14px; height: 42px; border-radius: 21px; padding: 0 14px; gap: 6px; font-size: 12px; font-weight: 900; color: #111827; }
    .c-near-btn b { background: #FF6B00; color: #fff; border-radius: 99px; min-width: 20px; height: 20px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; padding: 0 5px; }

    .c-float-pills { position: absolute; left: 14px; right: 14px; bottom: 80px; z-index: 500; display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none; }
    .c-pill { pointer-events: auto; background: #fff; border: none; border-radius: 12px; padding: 10px 14px; font-size: 12px; font-weight: 800; color: #374151; box-shadow: 0 4px 12px rgba(0,0,0,.12); display: flex; align-items: center; gap: 6px; cursor: pointer; margin-top: 8px; }
    .c-pill.on { background: #0D25E8; color: #fff; }

    .c-nav { position: absolute; left: 0; right: 0; bottom: 0; height: 68px; background: #fff; z-index: 560; display: flex; justify-content: space-around; align-items: center; border-top: 1px solid #E5E7EB; padding: 0 6px; }
    .c-nitem { background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 3px; font-size: 11px; font-weight: 800; color: #6B7280; cursor: pointer; flex: 1; position: relative; }
    .c-nitem.active { color: #111827; }
    .c-nitem .c-dot { position: absolute; top: -2px; right: 28%; background: #EF4444; color: #fff; border-radius: 99px; min-width: 16px; height: 16px; font-size: 10px; display: none; align-items: center; justify-content: center; padding: 0 4px; }
    .c-nitem .c-dot.show { display: inline-flex; }
    .c-power-btn { width: 52px; height: 52px; border-radius: 50%; background: #0D25E8; color: #fff; border: 4px solid #fff; box-shadow: 0 4px 14px rgba(13,37,232,.38); display: flex; align-items: center; justify-content: center; margin-top: -16px; cursor: pointer; }
    .c-power-btn.online { background: #10B981; box-shadow: 0 4px 14px rgba(16,185,129,.45); }
    .c-power-btn svg { width: 24px; height: 24px; }

    .c-req-sheet { position: absolute; left: 12px; right: 12px; bottom: 78px; z-index: 650; background: #fff; border-radius: 20px; padding: 16px; box-shadow: 0 8px 28px rgba(0,0,0,.22); border: 2px solid #0D25E8; display: none; max-height: 75vh; overflow-y: auto; }
    .c-req-sheet.open { display: block; }
    .c-req-meta { display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
    .c-chip { background: #EFF6FF; color: #1D4ED8; border-radius: 99px; padding: 3px 10px; font-size: 11px; font-weight: 900; }
    .c-chip.warn { background: #FFF1E6; color: #C2410C; }
    .c-trip-chat { margin-top: 10px; border-top: 1px solid #E5E7EB; padding-top: 10px; }
    .c-trip-chat-msgs { max-height: 110px; overflow-y: auto; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px; margin-bottom: 8px; font-size: 12px; }
    .c-trip-chat-row { display: flex; gap: 6px; }
    .c-trip-chat-inp { flex: 1; border: 1.5px solid #D1D5DB; border-radius: 10px; padding: 8px 10px; font-size: 12px; font-weight: 700; }

    .c-near-sheet { position: absolute; left: 0; right: 0; bottom: 68px; max-height: 58%; z-index: 640; background: #fff; border-radius: 22px 22px 0 0; box-shadow: 0 -8px 28px rgba(0,0,0,.2); display: none; flex-direction: column; }
    .c-near-sheet.open { display: flex; }
    .c-near-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px 8px; font-weight: 900; font-size: 15px; }
    .c-near-list { overflow-y: auto; padding: 0 12px 12px; }
    .c-near-item { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px; border: 1px solid #ECEEF2; border-radius: 14px; margin-bottom: 8px; cursor: pointer; background: #FAFBFD; }
    .c-near-item:active { background: #EFF6FF; }
    .c-near-empty { text-align: center; padding: 28px 12px; color: #6B7280; font-size: 13px; font-weight: 700; }

    .c-panel { position: absolute; left: 0; right: 0; top: 0; bottom: 68px; z-index: 540; background: #F5F6F8; display: none; flex-direction: column; overflow-y: auto; }
    .c-panel.open { display: flex; }
    .c-panel-head { background: #fff; padding: 16px; font-weight: 900; font-size: 17px; border-bottom: 1px solid #ECEEF2; text-align: right; position: sticky; top: 0; }
    .c-card { background: #fff; border-radius: 16px; padding: 14px; margin: 12px 14px 0; box-shadow: 0 2px 10px rgba(0,0,0,.04); text-align: right; }
    .c-act { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: calc(100% - 28px); margin: 10px 14px 0; background: #fff; border: none; border-radius: 16px; padding: 16px; font-weight: 900; font-size: 14px; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.04); color: #111827; }
    .c-faq summary { font-weight: 800; font-size: 13px; cursor: pointer; padding: 6px 0; }
    .c-faq p { font-size: 12px; color: #4B5563; padding: 4px 0 8px; line-height: 1.7; }
    .c-msg { border-right: 4px solid #0D25E8; }
    .c-msg small { color: #9CA3AF; font-size: 11px; }

    .c-modal-bg { position: absolute; inset: 0; background: rgba(0,0,0,.55); z-index: 700; display: none; align-items: flex-end; }
    .c-modal-bg.open { display: flex; }
    .c-modal { width: 100%; background: #fff; border-radius: 22px 22px 0 0; padding: 18px 16px 22px; max-height: 85%; overflow-y: auto; text-align: right; }
    .c-modal h3 { font-size: 16px; font-weight: 900; margin-bottom: 12px; }
    .c-lbl { font-size: 12px; font-weight: 800; color: #374151; margin: 12px 0 6px; display: block; }
    .c-seg { display: flex; gap: 6px; flex-wrap: wrap; }
    .c-seg button { flex: 1; min-width: 56px; border: 1.5px solid #E5E7EB; background: #fff; border-radius: 10px; padding: 9px 6px; font-weight: 800; font-size: 12px; cursor: pointer; }
    .c-seg button.on { background: #0D25E8; border-color: #0D25E8; color: #fff; }
    .c-select { width: 100%; padding: 10px; border: 1.5px solid #E5E7EB; border-radius: 10px; font-weight: 700; font-size: 13px; background: #fff; }
    .c-primary { width: 100%; background: #0D25E8; color: #fff; border: none; padding: 13px; border-radius: 12px; font-weight: 900; font-size: 14px; cursor: pointer; margin-top: 16px; }

    .c-ord-pin { background: #FF6B00; color: #fff; font-weight: 900; font-size: 11px; padding: 3px 8px; border-radius: 99px; border: 2px solid #fff; box-shadow: 0 3px 8px rgba(0,0,0,.3); white-space: nowrap; transform: translate(-50%, -50%); display: inline-block; }
    .c-ord-pin.rush { background: #DC2626; }
    .c-ord-pin.sel { background: #0D25E8; transform: translate(-50%, -50%) scale(1.2); }
    .c-car-pin { font-size: 30px; filter: drop-shadow(0 3px 6px rgba(0,0,0,.4)); }
    .c-car-wrap { position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; }
    .c-head { position: absolute; inset: 0; opacity: 0; transition: transform .4s linear, opacity .3s; pointer-events: none; }
    .c-head.on { opacity: 1; }
    .c-head::before { content: ""; position: absolute; top: -5px; left: 50%; margin-left: -8px; border-left: 8px solid transparent; border-right: 8px solid transparent; border-bottom: 14px solid #0D25E8; filter: drop-shadow(0 1px 2px rgba(0,0,0,.35)); }
    .c-cust-pin, .c-flag-pin { width: 38px; height: 38px; border-radius: 50%; background: #fff; border: 3px solid #FF6B00; box-shadow: 0 4px 12px rgba(255,107,0,.5); display: flex; align-items: center; justify-content: center; font-size: 20px; }
    .c-flag-pin { border-color: #0D25E8; box-shadow: 0 4px 12px rgba(13,37,232,.45); }
    .leaflet-tooltip.c-tip { font-weight: 900; font-size: 11px; border-radius: 8px; padding: 2px 8px; border: none; box-shadow: 0 2px 8px rgba(0,0,0,.25); }

    .c-drawer-bg { position: fixed; inset: 0; background: rgba(0,0,0,.6); z-index: 9600; display: none; }
    .c-drawer-bg.open { display: flex; }
    .c-drawer { width: 86%; max-width: 350px; background: #18191C; color: #fff; height: 100%; padding: 20px 16px; display: flex; flex-direction: column; margin-left: auto; }
    .c-ditem { display: flex; align-items: center; justify-content: space-between; padding: 16px 8px; border-bottom: 1px solid #27292E; font-size: 14px; font-weight: 700; cursor: pointer; }
    .c-ditem.highlight { border: 1.5px solid #EF4444; border-radius: 10px; margin: 4px 0; }

    .c-fin-modal { position: fixed; inset: 0; max-width: 480px; margin: 0 auto; background: #141518; color: #fff; z-index: 9700; display: none; flex-direction: column; overflow-y: auto; }
    .c-fin-modal.open { display: flex; }
    .c-tx-row { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid #24262B; }
    .c-badge-in { background: #10B981; color: #052E16; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
    .c-badge-out { background: #374151; color: #E5E7EB; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
  `;
  document.head.appendChild(st);

  /* ---------- بناء الشاشة ---------- */
  const POWER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/></svg>';
  const capView = document.createElement("div");
  capView.id = "sareeCaptainScreen";
  capView.className = "saree-overlay-screen";
  capView.innerHTML = `
    <div id="capFullMap"></div>

    <!-- شاشة التسجيل ككابتن -->
    <div class="c-reg-overlay" id="cRegOverlay">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <button type="button" id="cRegCloseBtn" style="background:#E2E8F0;border:none;border-radius:10px;padding:8px 12px;font-weight:900;font-size:12px;cursor:pointer">رجوع للزبون ✕</button>
        <strong style="font-size:17px;color:#0D25E8">🚖 التسجيل ككابتن</strong>
      </div>

      <div class="c-reg-card">
        <p style="font-size:12px;color:#475569;font-weight:700;margin-bottom:16px;line-height:1.6">
          أكمل بياناتك وبيانات مركبتك لتفعيل حساب الكابتن واستقبال طلبات الزبائن مباشرة.
        </p>

        <div class="c-reg-field">
          <label for="cRegName">الاسم الثلاثي الكامل *</label>
          <input type="text" id="cRegName" class="c-reg-inp" placeholder="مثال: علي حسين محمد">
        </div>

        <div class="c-reg-field">
          <label for="cRegPhone">رقم الهاتف العراقي (+964) *</label>
          <div class="c-phone-wrap">
            <span class="c-phone-prefix">+964</span>
            <input type="tel" id="cRegPhone" class="c-phone-inp" maxlength="11" placeholder="7701234567" inputmode="numeric">
          </div>
          <small style="display:block;color:#64748B;font-size:11px;margin-top:4px">أدخل 10 أرقام تبدأ بـ 7 (بدون الصفر الأول)</small>
        </div>

        <div class="c-reg-field">
          <label for="cRegCar">نوع وموديل السيارة *</label>
          <input type="text" id="cRegCar" class="c-reg-inp" placeholder="مثال: كيا سيراتو 2022 / إلنترا">
        </div>

        <div class="c-reg-field">
          <label for="cRegColor">لون السيارة *</label>
          <select id="cRegColor" class="c-reg-inp">
            <option value="">-- اختر لون السيارة --</option>
            <option value="أبيض">أبيض</option>
            <option value="أسود">أسود</option>
            <option value="فضي">فضي</option>
            <option value="رمادي">رمادي</option>
            <option value="أزرق">أزرق</option>
            <option value="أحمر">أحمر</option>
            <option value="ذهبي">ذهبي</option>
            <option value="أخضر">أخضر</option>
            <option value="بني">بني</option>
          </select>
        </div>

        <div class="c-reg-field">
          <label for="cRegPlate">رقم لوحة السيارة (اختياري)</label>
          <input type="text" id="cRegPlate" class="c-reg-inp" placeholder="مثال: بغداد 12345 أ">
        </div>

        <button type="button" id="cRegSubmitBtn" class="c-primary" style="margin-top:8px">حفظ وتفعيل حساب الكابتن ✓</button>
      </div>
    </div>

    <div class="c-top-bar">
      <div class="c-left-col">
        <button type="button" class="c-sq-btn" id="cStatBtn" title="الأرباح">📊</button>
        <div class="c-rating-pill" id="cRatingVal">4.9</div>
      </div>
      <div class="c-bal-card">
        <div class="c-bal-row" id="cToggleBal">
          <span style="font-size:12px">⌃</span>
          <span id="cTopBalVal" style="color:#059669">0 دينار</span>
          <span style="color:#6B7280;font-size:12px">الرصيد:</span>
        </div>
        <div class="c-bal-exp open" id="cBalExp">
          <div class="c-slider-wrap">
            <span class="c-bal-bubble" id="cBalBubble">0</span>
            <div class="c-prog"><div class="c-prog-fill" id="cBalFill"></div></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#6B7280;margin-bottom:8px">
            <span>-10,000</span><span>الحد المتاح</span>
          </div>
          <button type="button" id="cTopUpBtn" style="width:100%;background:none;color:#0D25E8;border:none;padding:4px;font-weight:900;font-size:14px;cursor:pointer">زيادة الحساب</button>
        </div>
      </div>
      <button type="button" class="c-sq-btn" id="cOpenMenuBtn" title="القائمة">☰</button>
    </div>

    <div class="c-gps-banner" id="cGpsBanner">
      <span id="cGpsBannerTxt">فعّل الموقع (GPS) ليظهر موقع سيارتك الفعلي</span>
      <button type="button" id="cGpsRetry">إعادة المحاولة</button>
    </div>

    <button type="button" class="c-gps-btn following" id="cGpsBtn" title="موقعي">🎯</button>
    <button type="button" class="c-near-btn" id="cNearBtn">📍 الطلبات القريبة <b id="cNearCount">0</b></button>

    <div class="c-float-pills">
      <div>
        <button type="button" class="c-pill" id="cDestFilterBtn">⭐ اختيار نقطة الوصول</button>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end">
        <button type="button" class="c-pill" id="cIntercityBtn">🛣️ بين المحافظات</button>
        <button type="button" class="c-pill" id="cTripSettingsBtn">⚙️ إعدادات الرحلة</button>
      </div>
    </div>

    <div class="c-near-sheet" id="cNearSheet">
      <div class="c-near-head">
        <button type="button" id="cNearClose" style="background:none;border:none;font-size:18px;cursor:pointer">✕</button>
        <span id="cNearTitle">الطلبات القريبة</span>
      </div>
      <div class="c-near-list" id="cNearList"></div>
    </div>

    <div class="c-req-sheet" id="cReqSheet">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <strong style="font-size:15px;color:#0D25E8" id="cReqTitle">🔔 طلب رحلة جديد</strong>
        <strong style="font-size:16px;color:#059669" id="cReqFare">2,500 دينار</strong>
      </div>
      <div class="c-req-meta" id="cReqMeta"></div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:4px" id="cReqFrom">🟠 من: بغداد</div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:12px" id="cReqTo">🔵 إلى: بغداد</div>
      <div style="display:flex;gap:8px" id="cReqActions"></div>
      <div class="c-tr
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null;
    }
    function isRegisteredCaptain() {
      return signedIn() && (
        exists(/databases/$(database)/documents/captains/$(request.auth.uid)) ||
        exists(/databases/$(database)/documents/captain_profiles/$(request.auth.uid))
      );
    }

    match /captains/{uid} {
      allow read: if signedIn();
      allow write: if signedIn() && request.auth.uid == uid;
    }
    match /captain_profiles/{uid} {
      allow read: if signedIn();
      allow write: if signedIn() && request.auth.uid == uid;
    }
    match /captain_locations/{uid} {
      allow read: if signedIn();
      allow write: if signedIn() && request.auth.uid == uid;
    }
    match /طلبات_الركوب/{rideId} {
      allow create: if signedIn();
      allow read: if signedIn() && (
        resource.data.customerAuthUid == request.auth.uid ||
        resource.data.captainAuthUid == request.auth.uid ||
        isRegisteredCaptain()
      );
      allow update: if signedIn() && (
        resource.data.customerAuthUid == request.auth.uid ||
        resource.data.captainAuthUid == request.auth.uid ||
        (isRegisteredCaptain() && (resource.data.status == 'searching' || resource.data.status == 'pending'))
      );
    }
    match /rides/{rideId} {
      allow read, write: if signedIn();
      match /messages/{msgId} {
        allow read, write: if signedIn();
      }
    }
    match /wallets/{uid} {
      allow read, write: if signedIn() && request.auth.uid == uid;
    }
    match /captain_transactions/{txId} {
      allow read, create: if signedIn();
    }
  }
}
                                  
