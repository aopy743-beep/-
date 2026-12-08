/* =====================================================================
   تكسي سريع - واجهة الكابتن الموحدة (Saree Captain)
   ===================================================================== */
(function () {
  "use strict";
  const App = window.SareeApp;
  if (!App) return;

  const $ = (id) => document.getElementById(id);

  // 1. حقن تنسيقات شاشة الكابتن
  const style = document.createElement("style");
  style.textContent = `
    #sareeCaptainScreen {
      position: fixed; inset: 0; z-index: 9500;
      display: none; flex-direction: column;
      background: #E5E7EB; overflow: hidden;
    }
    #sareeCaptainScreen.active { display: flex; }
    #sareeCapMap { position: absolute; inset: 0; z-index: 1; }

    .cap-top {
      position: absolute; top: 12px; left: 12px; right: 12px; z-index: 10;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .cap-icon-btn {
      width: 44px; height: 44px; border-radius: 50%; border: none;
      background: #fff; box-shadow: 0 4px 14px rgba(0,0,0,0.14);
      display: grid; place-items: center; cursor: pointer; position: relative; flex-shrink: 0;
    }
    .cap-badge {
      position: absolute; top: -2px; right: -2px;
      min-width: 18px; height: 18px; padding: 0 5px; border-radius: 99px;
      background: #EF4444; color: #fff; font-size: 11px; font-weight: 900;
      display: none; place-items: center;
    }
    .cap-badge.show { display: grid; }
    .cap-bal-pill {
      background: #fff; border-radius: 99px; padding: 7px 14px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.14);
      display: flex; align-items: center; gap: 6px; font-weight: 900; font-size: 13px; cursor: pointer;
    }
    .cap-bal-pill small { color: #6B7280; font-weight: 700; font-size: 11px; }
    .cap-bal-val { color: #059669; }
    .cap-topup-btn {
      background: #0D25E8; color: #fff; border: none; border-radius: 99px;
      padding: 6px 11px; font-family: inherit; font-weight: 800; font-size: 11px; cursor: pointer;
    }

    .cap-locate {
      position: absolute; right: 14px; bottom: 265px; z-index: 10;
      width: 42px; height: 42px; border-radius: 50%; border: none;
      background: #fff; box-shadow: 0 4px 14px rgba(0,0,0,0.16);
      display: grid; place-items: center; cursor: pointer;
    }
    .cap-bal-bubble {
      position: absolute; left: 14px; bottom: 265px; z-index: 10;
      width: 58px; height: 58px; border-radius: 50%;
      background: #fff; border: 3px solid #10B981;
      box-shadow: 0 4px 14px rgba(0,0,0,0.16);
      display: grid; place-items: center; text-align: center;
      font-weight: 900; font-size: 12px; color: #065F46; line-height: 1.1; cursor: pointer;
    }
    .cap-bal-bubble.neg { border-color: #EF4444; color: #DC2626; }

    .cap-power {
      position: absolute; left: 50%; bottom: 165px; transform: translateX(-50%); z-index: 11;
      width: 78px; height: 78px; border-radius: 50%; border: 5px solid #fff;
      background: #EF4444; color: #fff;
      box-shadow: 0 10px 26px rgba(239,68,68,0.45);
      display: grid; place-items: center; cursor: pointer; transition: 0.25s;
    }
    .cap-power.online {
      background: #10B981; box-shadow: 0 10px 26px rgba(16,185,129,0.5);
    }
    .cap-power.online::after {
      content: ""; position: absolute; inset: -10px; border-radius: 50%;
      border: 2px solid rgba(16,185,129,0.55); animation: capPulse 1.6s infinite;
    }
    @keyframes capPulse {
      0% { transform: scale(0.95); opacity: 0.9; }
      100% { transform: scale(1.32); opacity: 0; }
    }

    .cap-bottom {
      position: absolute; left: 0; right: 0; bottom: 0; z-index: 10;
      background: #fff; border-radius: 26px 26px 0 0;
      padding: 46px 16px 16px; box-shadow: 0 -8px 28px rgba(0,0,0,0.14);
    }
    .cap-bar-label {
      display: flex; justify-content: space-between; font-size: 11px; color: #6B7280; font-weight: 700; margin-bottom: 5px;
    }
    .cap-bar-track { height: 7px; border-radius: 99px; background: #F3F4F6; overflow: hidden; margin-bottom: 12px; }
    .cap-bar-fill { height: 100%; width: 25%; background: linear-gradient(90deg, #10B981, #059669); border-radius: 99px; transition: 0.3s; }
    .cap-bar-fill.neg { background: linear-gradient(90deg, #F87171, #DC2626); }

    .cap-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .cap-stat {
      background: #F8FAFC; border: 1px solid #E5E7EB; border-radius: 14px;
      padding: 9px 6px; text-align: center;
    }
    .cap-stat b { display: block; font-size: 13px; color: #111827; font-weight: 900; }
    .cap-stat span { font-size: 11px; color: #6B7280; font-weight: 700; }

    /* بطاقة الطلب الوارد */
    #capReqModal {
      position: fixed; inset: 0; z-index: 9700;
      background: rgba(15, 23, 42, 0.62); backdrop-filter: blur(4px);
      display: none; align-items: flex-end; justify-content: center; padding: 14px;
    }
    #capReqModal.open { display: flex; }
    .cap-req-card {
      width: 100%; max-width: 440px; background: #fff; border-radius: 24px;
      padding: 18px; box-shadow: 0 20px 50px rgba(0,0,0,0.3);
    }
    .cap-req-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .cap-req-tag { background: #DBEAFE; color: #1E40AF; padding: 4px 10px; border-radius: 99px; font-weight: 900; font-size: 12px; }
    .cap-req-fare { font-size: 20px; font-weight: 900; color: #059669; }
    .cap-req-row { font-size: 13px; color: #1F2937; padding: 6px 0; border-bottom: 1px dashed #E5E7EB; font-weight: 700; }
    .cap-req-timer { height: 5px; background: #E5E7EB; border-radius: 99px; overflow: hidden; margin: 12px 0; }
    .cap-req-timer > i { display: block; height: 100%; width: 100%; background: #0D25E8; transition: width 0.25s linear; }
    .cap-req-actions { display: grid; grid-template-columns: 1fr 1.6fr; gap: 10px; }
    .cap-btn-rej { padding: 13px; border: none; border-radius: 14px; background: #FEE2E2; color: #B91C1C; font-family: inherit; font-weight: 900; font-size: 14px; cursor: pointer; }
    .cap-btn-acc { padding: 13px; border: none; border-radius: 14px; background: #10B981; color: #fff; font-family: inherit; font-weight: 900; font-size: 15px; cursor: pointer; }

    /* لوحة الرحلة الجارية */
    #capTripPanel {
      position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 15;
      background: #fff; border-radius: 22px; padding: 14px;
      box-shadow: 0 10px 34px rgba(0,0,0,0.22); display: none;
    }
    #capTripPanel.open { display: block; }
    .cap-trip-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .cap-trip-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
    .cap-tbtn { padding: 12px; border: none; border-radius: 13px; font-family: inherit; font-weight: 900; font-size: 13px; cursor: pointer; }
    .cap-tbtn.nav { background: #EFF6FF; color: #1D4ED8; }
    .cap-tbtn.call { background: #ECFDF5; color: #047857; }
    .cap-tbtn.main { grid-column: 1 / -1; background: #0D25E8; color: #fff; font-size: 15px; padding: 14px; }
    .cap-tbtn.done { grid-column: 1 / -1; background: #10B981; color: #fff; font-size: 15px; padding: 14px; }

    /* القائمة الجانبية */
    #capDrawerBg {
      position: fixed; inset: 0; z-index: 9800; background: rgba(0,0,0,0.45); display: none;
    }
    #capDrawerBg.open { display: block; }
    .cap-drawer {
      width: 82%; max-width: 310px; height: 100%; background: #fff;
      padding: 20px 16px; display: flex; flex-direction: column; gap: 10px;
      box-shadow: 4px 0 24px rgba(0,0,0,0.2);
    }
    .cap-d-head { background: linear-gradient(135deg, #0D25E8, #1E3A8A); color: #fff; border-radius: 18px; padding: 14px; }
    .cap-d-item {
      padding: 12px 14px; border-radius: 13px; border: 1px solid #E5E7EB; background: #F9FAFB;
      font-family: inherit; font-weight: 800; font-size: 14px; text-align: right; cursor: pointer;
    }
    .cap-d-item.danger { background: #FEF2F2; color: #B91C1C; border-color: #FECACA; margin-top: auto; }
  `;
  document.head.appendChild(style);
  const screen = document.createElement("div");
  screen.id = "sareeCaptainScreen";
  screen.innerHTML = `
    <div id="sareeCapMap"></div>

    <div class="cap-top">
      <button class="cap-icon-btn" id="cInboxBtn" title="صندوق الوارد">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111827" stroke-width="2.2"><path d="M4 4h16v12H5.17L4 17.17V4z"/><path d="M4 13h4l2 3h4l2-3h4"/></svg>
        <span class="cap-badge" id="cInboxBadge">0</span>
      </button>

      <div class="cap-bal-pill" id="cTopBal">
        <small>رصيدك</small>
        <span class="cap-bal-val" id="cTopBalVal">0 دينار</span>
        <button class="cap-topup-btn" id="cTopUpBtn">شحن +</button>
      </div>

      <button class="cap-icon-btn" id="cMenuBtn" title="القائمة">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#111827" stroke-width="2.4"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
      </button>
    </div>

    <button class="cap-locate" id="cLocateBtn" title="موقعي">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0D25E8" stroke-width="2.3"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
    </button>

    <div class="cap-bal-bubble" id="cBalBubble" title="المحفظة والسجل المالي">0</div>

    <button class="cap-power" id="cPowerBtn" title="بدء / إيقاف استقبال الطلبات">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><path d="M12 2v10"/><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/></svg>
    </button>

    <div class="cap-bottom" id="capIdleBottom">
      <div class="cap-bar-label">
        <span>حد الرصيد السالب: -5,000</span>
        <span id="cCapNameBar">كابتن سريع</span>
        <span>سقف الشحن: 15,000</span>
      </div>
      <div class="cap-bar-track"><div class="cap-bar-fill" id="cBalFill"></div></div>
      <div class="cap-stats">
        <div class="cap-stat"><b id="cStatTrips">0</b><span>رحلات اليوم</span></div>
        <div class="cap-stat"><b id="cStatRate">4.9 ★</b><span>تقييمك</span></div>
        <div class="cap-stat"><b id="cStatCar">تكسي</b><span>المركبة</span></div>
      </div>
    </div>

    <div id="capTripPanel">
      <div class="cap-trip-top">
        <span class="cap-req-tag" id="cTripStageTag">في الطريق للزبون</span>
        <b class="cap-req-fare" id="cTripFare">0 دينار</b>
      </div>
      <div style="font-size:13px;font-weight:800;color:#111827" id="cTripCust">الزبون: —</div>
      <div style="font-size:12px;color:#4B5563;margin-top:3px" id="cTripAddr">الوجهة: —</div>
      <div class="cap-trip-btns">
        <button class="cap-tbtn nav" id="cNavBtn">فتح الخريطة 🧭</button>
        <button class="cap-tbtn call" id="cCallBtn">اتصال بالزبون 📞</button>
        <button class="cap-tbtn main" id="cArrivedBtn">وصلت لموقع الزبون 📍</button>
        <button class="cap-tbtn main" id="cStartTripBtn" style="display:none">بدء الرحلة 🚕</button>
        <button class="cap-tbtn done" id="cDoneTrip" style="display:none">إنهاء الرحلة ✅</button>
      </div>
    </div>
  `;
  document.body.appendChild(screen);

  const reqModal = document.createElement("div");
  reqModal.id = "capReqModal";
  reqModal.innerHTML = `
    <div class="cap-req-card">
      <div class="cap-req-head">
        <span class="cap-req-tag" id="rService">طلب تكسي جديد</span>
        <span class="cap-req-fare" id="rFare">0 دينار</span>
      </div>
      <div class="cap-req-row" id="rCust">الزبون: —</div>
      <div class="cap-req-row" id="rFrom">الانطلاق: —</div>
      <div class="cap-req-row" id="rTo">الوجهة: —</div>
      <div class="cap-req-row" id="rDist">المسافة: —</div>
      <div class="cap-req-timer"><i id="rTimerBar"></i></div>
      <div class="cap-req-actions">
        <button class="cap-btn-rej" id="rRejectBtn">رفض</button>
        <button class="cap-btn-acc" id="rAcceptBtn">قبول الرحلة ✓</button>
      </div>
    </div>
  `;
  document.body.appendChild(reqModal);

  const drawerBg = document.createElement("div");
  drawerBg.id = "capDrawerBg";
  drawerBg.innerHTML = `
    <div class="cap-drawer">
      <div class="cap-d-head">
        <b style="font-size:16px" id="dCapName">كابتن سريع</b>
        <div style="font-size:12px;opacity:.9;margin-top:3px" id="dCapMeta">—</div>
      </div>
      <button class="cap-d-item" id="dFinBtn">💰 المحفظة والسجل المالي</button>
      <button class="cap-d-item" id="dProfileBtn">🪪 تعديل بيانات الكابتن والمركبة</button>
      <button class="cap-d-item" id="dCustomerBtn">🚕 التبديل إلى وضع الزبون</button>
      <button class="cap-d-item danger" id="dExitCapBtn">تسجيل الخروج من وضع الكابتن</button>
    </div>
  `;
  document.body.appendChild(drawerBg);

  // المتغيرات العامة للكابتن
  let capMap = null;
  let capMarker = null;
  let routeLine = null;
  let watchId = null;
  let currentLat = 33.3152;
  let currentLng = 44.3661;
  let isOnline = false;
  let unsubOrders = null;
  let unsubWallet = null;
  let unsubActiveTrip = null;
  let incomingOrder = null;
  let incomingTimer = null;
  let activeTrip = null;
  let tripPhase = "idle";
  let capBalance = 0;
  let lastPublish = 0;
  const rejectedIds = new Set();

  function getDb() {
    try { return firebase.apps.length ? firebase.firestore() : null; } catch (e) { return null; }
  }

  function loadCaptainProfile() {
    try { return JSON.parse(localStorage.getItem("saree_cap_data") || "null"); } catch (e) { return null; }
  }

  function capIdOf(p) {
    const ph = (p && p.phone) ? p.phone : "07700000000";
    return "cap_" + String(ph).replace(/[^\d]/g, "");
  }

  function initCapMap() {
    if (capMap || typeof L === "undefined") return;
    capMap = L.map("sareeCapMap", { zoomControl: false }).setView([currentLat, currentLng], 15);
    L.tileLayer("https://{s}about:sanitized{z}/{x}/{y}{r}.png", { maxZoom: 19 }).addTo(capMap);
    const carIcon = L.divIcon({
      className: "",
      html: `<div style="width:40px;height:40px;border-radius:50%;background:#0D25E8;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.3);display:grid;place-items:center;color:#fff;font-size:18px">🚕</div>`,
      iconSize:, iconAnchor: [20, 20]
    });
    capMarker = L.marker([currentLat, currentLng], { icon: carIcon }).addTo(capMap);
  }

  function startGps() {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      currentLat = pos.coords.latitude;
      currentLng = pos.coords.longitude;
      if (capMarker) capMarker.setLatLng([currentLat, currentLng]);
      if (capMap) capMap.setView([currentLat, currentLng], 15);
    }, () => {}, { enableHighAccuracy: true, timeout: 8000 });

    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = navigator.geolocation.watchPosition((pos) => {
      currentLat = pos.coords.latitude;
      currentLng = pos.coords.longitude;
      if (capMarker) capMarker.setLatLng([currentLat, currentLng]);
      if (isOnline || activeTrip) publishLocation();
    }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 });
  }

  function publishLocation() {
    const now = Date.now();
    if (now - lastPublish < 4000) return;
    lastPublish = now;
    const db = getDb();
    const p = loadCaptainProfile();
    if (!db || !p) return;
    const capId = capIdOf(p);

    db.collection("captains_live").doc(capId).set({
      capId,
      name: p.name || "كابتن سريع",
      phone: p.phone || "",
      car: p.car || "",
      plate: p.plate || "",
      lat: currentLat,
      lng: currentLng,
      online: isOnline,
      busy: !!activeTrip,
      updatedAt: now
    }, { merge: true }).catch(() => {});

    if (activeTrip && activeTrip.id) {
      db.collection("طلبات_الركوب").doc(activeTrip.id).update({
        "موقع_الكابتن": { lat: currentLat, lng: currentLng },
        captainLat: currentLat,
        captainLng: currentLng
      }).catch(() => {});
    }
  }

  function beepRequest() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [880, 1100, 880].forEach((f, idx) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.16);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.14);
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + idx * 0.16);
        o.stop(ctx.currentTime + idx * 0.16 + 0.15);
      });
    } catch (e) {}
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function showIncomingOrder(order) {
    if (incomingOrder || activeTrip) return;
    incomingOrder = order;
    $("rService").textContent = "طلب " + (order["نوع الخدمة"] || "تكسي");
    $("rFare").textContent = App.fmtDinar(order["رقم الأجرة"] || 0);
    $("rCust").textContent = "الزبون: " + (order["اسم الزبون"] || "زبون سريع");
    $("rFrom").textContent = "الانطلاق: " + (order["نقطة الانطلاق"] || "موقع الزبون");
    $("rTo").textContent = "الوجهة: " + (order["الوجهة"] || "غير محددة");
    $("rDist").textContent = "المسافة: " + (order["المسافة"] || "—");
    reqModal.classList.add("open");
    beepRequest();

    let left = 20;
    $("rTimerBar").style.width = "100%";
    clearInterval(incomingTimer);
    incomingTimer = setInterval(() => {
      left -= 0.25;
      $("rTimerBar").style.width = Math.max(0, (left / 20) * 100) + "%";
      if (left <= 0) {
        clearInterval(incomingTimer);
        if (incomingOrder) rejectedIds.add(incomingOrder.id);
        closeIncoming();
      }
    }, 250);
  }

  function closeIncoming() {
    clearInterval(incomingTimer);
    incomingOrder = null;
    reqModal.classList.remove("open");
  }

  $("rRejectBtn").onclick = () => {
    if (incomingOrder) rejectedIds.add(incomingOrder.id);
    closeIncoming();
  };

  $("rAcceptBtn").onclick = async () => {
    if (!incomingOrder) return;
    const order = incomingOrder;
    const db = getDb();
    const p = loadCaptainProfile() || {};
    if (!db) return;

    $("rAcceptBtn").disabled = true;
    $("rAcceptBtn").textContent = "جاري التثبيت...";

    try {
      const ref = db.collection("طلبات_الركوب").doc(order.id);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error("not-found");
        const st = snap.data()["الحالة"];
        if (st && st !== "قيد الانتظار") throw new Error("taken");
        tx.update(ref, {
          "الحالة": "مقبول",
          status: "accepted",
          "المرحلة": "toPickup",
          "اسم الكابتن": p.name || "كابتن سريع",
          "هاتف الكابتن": p.phone || "",
          "سيارة الكابتن": p.car || "مركبة سريع",
          "لوحة الكابتن": p.plate || "",
          "تقييم الكابتن": "4.9",
          "موقع_الكابتن": { lat: currentLat, lng: currentLng },
          captainId: capIdOf(p),
          acceptedAt: Date.now()
        });
      });

      await db.collection("rides").doc(order.id).set({
        status: "accepted",
        captainName: p.name || "كابتن سريع",
        captainPhone: p.phone || "",
        captainCar: p.car || "مركبة سريع",
        captainPlate: p.plate || "",
        updatedAt: Date.now()
      }, { merge: true }).catch(() => {});

      closeIncoming();
      enterActiveTrip(order, "toPickup");
      App.toast("تم قبول الرحلة ✓ توجّه لموقع الزبون");
    } catch (e) {
      closeIncoming();
      App.toast("عذراً، سبقك كابتن آخر لهذا الطلب");
    } finally {
      $("rAcceptBtn").disabled = false;
      $("rAcceptBtn").textContent = "قبول الرحلة ✓";
    }
  };

  function listenRides() {
    const db = getDb();
    if (!db) return;
    if (unsubOrders) unsubOrders();
    unsubOrders = db.collection("طلبات_الركوب")
      .where("الحالة", "==", "قيد الانتظار")
      .onSnapshot((snap) => {
        if (!isOnline || activeTrip || incomingOrder) return;
        const candidates = [];
        snap.forEach((doc) => {
          const d = { id: doc.id, ...doc.data() };
          if (rejectedIds.has(d.id)) return;
          const pLat = d.pickupLat || (d["إحداثيات_الانطلاق"] && d["إحداثيات_الانطلاق"].lat);
          const pLng = d.pickupLng || (d["إحداثيات_الانطلاق"] && d["إحداثيات_الانطلاق"].lng);
          const km = (pLat && pLng) ? haversineKm(currentLat, currentLng, pLat, pLng) : 1;
          if (km <= 15) candidates.push({ order: d, km });
        });
        candidates.sort((a, b) => a.km - b.km);
        if (candidates.length) showIncomingOrder(candidates[0].order);
      });
  }

  function enterActiveTrip(order, phase) {
    activeTrip = order;
    tripPhase = phase || "toPickup";
    $("capIdleBottom").style.display = "none";
    $("cPowerBtn").style.display = "none";
    $("capTripPanel").classList.add("open");
    $("cTripFare").textContent = App.fmtDinar(order["رقم الأجرة"] || 0);
    $("cTripCust").textContent = "الزبون: " + (order["اسم الزبون"] || "زبون سريع") + " (" + (order["هاتف الزبون"] || "") + ")";
    $("cTripAddr").textContent = "من: " + (order["نقطة الانطلاق"] || "—") + " ← إلى: " + (order["الوجهة"] || "—");
    updateTripPhaseUI();
    drawTripRoute();
    publishLocation();

    const db = getDb();
    if (db && order.id) {
      if (unsubActiveTrip) unsubActiveTrip();
      unsubActiveTrip = db.collection("طلبات_الركوب").doc(order.id).onSnapshot((doc) => {
        if (!doc.exists) return;
        const d = doc.data();
        if (d["الحالة"] === "ملغي") {
          App.toast("قام الزبون بإلغاء الطلب");
          clearTripUI();
        }
      });
    }
  }

  function updateTripPhaseUI() {
    $("cArrivedBtn").style.display = tripPhase === "toPickup" ? "block" : "none";
    $("cStartTripBtn").style.display = tripPhase === "arrived" ? "block" : "none";
    $("cDoneTrip").style.display = tripPhase === "inTrip" ? "block" : "none";
    $("cTripStageTag").textContent =
      tripPhase === "toPickup" ? "في الطريق للزبون" :
      tripPhase === "arrived" ? "بانتظار صعود الزبون" : "الرحلة جارية نحو الوجهة";
  }

  function drawTripRoute() {
    if (!capMap || !activeTrip || typeof L === "undefined") return;
    if (routeLine) { capMap.removeLayer(routeLine); routeLine = null; }
    const pLat = activeTrip.pickupLat || (activeTrip["إحداثيات_الانطلاق"] && activeTrip["إحداثيات_الانطلاق"].lat);
    const pLng = activeTrip.pickupLng || (activeTrip["إحداثيات_الانطلاق"] && activeTrip["إحداثيات_الانطلاق"].lng);
    const dLat = activeTrip.dropLat || (activeTrip["إحداثيات_الوجهة"] && activeTrip["إحداثيات_الوجهة"].lat);
    const dLng = activeTrip.dropLng || (activeTrip["إحداثيات_الوجهة"] && activeTrip["إحداثيات_الوجهة"].lng);

    const pts = [[currentLat, currentLng]];
    if (tripPhase !== "inTrip" && pLat && pLng) pts.push([pLat, pLng]);
    if (dLat && dLng) pts.push([dLat, dLng]);
    if (pts.length > 1) {
      routeLine = L.polyline(pts, { color: "#0D25E8", weight: 5 }).addTo(capMap);
      capMap.fitBounds(routeLine.getBounds(), { padding: [50, 50] });
    }
  }

  async function setTripStage(stage, arStatus) {
    if (!activeTrip) return;
    tripPhase = stage;
    updateTripPhaseUI();
    drawTripRoute();
    const db = getDb();
    if (!db) return;
    await db.collection("طلبات_الركوب").doc(activeTrip.id).update({
      "المرحلة": stage,
      "الحالة": arStatus,
      status: stage
    }).catch(() => {});
  }

  $("cArrivedBtn").onclick = () => {
    setTripStage("arrived", "وصل الكابتن");
    App.toast("تم إشعار الزبون بوصولك 📍");
  };

  $("cStartTripBtn").onclick = () => {
    setTripStage("inTrip", "جارية");
    App.toast("بدأت الرحلة 🚕");
  };

  // إنهاء الرحلة عبر النظام المالي الموحد (SareeFinance)
  $("cDoneTrip").onclick = async () => {
    if (!activeTrip || tripPhase !== "inTrip") return;
    const order = activeTrip;
    const capId = capIdOf(loadCaptainProfile());
    const btn = $("cDoneTrip");
    btn.disabled = true;
    btn.textContent = "جاري إنهاء الرحلة...";

    try {
      if (window.SareeFinance && window.SareeFinance.completeTrip) {
        const res = await window.SareeFinance.completeTrip(order, capId);
        clearTripUI();
        App.toast(res.message);
        pushInbox(res.message);
      } else {
        throw new Error("finance-not-loaded");
      }
    } catch (e) {
      btn.disabled = false;
      btn.textContent = "إنهاء الرحلة ✅";
      App.toast("تعذر إنهاء الرحلة، تحقق من الإنترنت وحاول مجدداً");
    }
  };

  function clearTripUI() {
    if (unsubActiveTrip) { unsubActiveTrip(); unsubActiveTrip = null; }
    if (routeLine && capMap) { capMap.removeLayer(routeLine); routeLine = null; }
    activeTrip = null;
    tripPhase = "idle";
    $("capTripPanel").classList.remove("open");
    $("capIdleBottom").style.display = "block";
    $("cPowerBtn").style.display = "grid";
    $("cDoneTrip").disabled = false;
    $("cDoneTrip").textContent = "إنهاء الرحلة ✅";
    publishLocation();
  }

  $("cNavBtn").onclick = () => {
    if (!activeTrip) return;
    const lat = tripPhase === "inTrip"
      ? (activeTrip.dropLat || activeTrip["إحداثيات_الوجهة"]?.lat)
      : (activeTrip.pickupLat || activeTrip["إحداثيات_الانطلاق"]?.lat);
    const lng = tripPhase === "inTrip"
      ? (activeTrip.dropLng || activeTrip["إحداثيات_الوجهة"]?.lng)
      : (activeTrip.pickupLng || activeTrip["إحداثيات_الانطلاق"]?.lng);
    if (lat && lng) window.open(`https://google.com{lat},${lng}`, "_blank");
  };

  $("cCallBtn").onclick = () => {
    const ph = activeTrip && activeTrip["هاتف الزبون"];
    if (ph) window.location.href = "tel:" + ph;
    else App.toast("رقم هاتف الزبون غير متوفر");
  };

  // مزامنة محفظة الكابتن مع النظام المالي الموحد
  function syncCaptainWallet() {
    const db = getDb();
    if (!db) return;
    const capId = capIdOf(loadCaptainProfile());
    if (unsubWallet) unsubWallet();
    unsubWallet = db.collection("wallets").doc(capId).onSnapshot((doc) => {
      capBalance = doc.exists ? Number(doc.data().balance || 0) : 0;
      const isNeg = capBalance < 0;
      const topEl = $("cTopBalVal");
      topEl.textContent = App.fmtDinar(capBalance);
      topEl.style.color = isNeg ? "#DC2626" : "#059669";
      $("cBalBubble").textContent = capBalance.toLocaleString("en-US");
      $("cBalBubble").classList.toggle("neg", isNeg);

      if (window.SareeFinance && window.SareeFinance.onBalance) {
        window.SareeFinance.onBalance(capBalance);
      }
    });
  }

  function openWalletSheet() {
    drawerBg.classList.remove("open");
    if (window.SareeFinance && window.SareeFinance.openTopup) {
      window.SareeFinance.openTopup();
    }
  }

  // تشغيل وإيقاف استقبال الطلبات
  function goOnline() {
    if (window.SareeFinance && !window.SareeFinance.canWork()) {
      window.SareeFinance.showBlocked();
      return;
    }
    isOnline = true;
    $("cPowerBtn").classList.add("online");
    App.toast("أنت متصل الآن • جاري البحث عن الطلبات القريبة ✓");
    lastPublish = 0;
    publishLocation();
    listenRides();
  }

  function goOffline() {
    isOnline = false;
    $("cPowerBtn").classList.remove("online");
    if (unsubOrders) { unsubOrders(); unsubOrders = null; }
    const db = getDb();
    const p = loadCaptainProfile();
    if (db && p) {
      db.collection("captains_live").doc(capIdOf(p)).set({ online: false, updatedAt: Date.now() }, { merge: true }).catch(() => {});
    }
    App.toast("تم إيقاف استقبال الطلبات");
  }

  $("cPowerBtn").onclick = () => (isOnline ? goOffline() : goOnline());
  $("cLocateBtn").onclick = () => { if (capMap) capMap.setView([currentLat, currentLng], 16); };

  // صندوق الوارد
  const inboxMsgs = [];
  function pushInbox(txt) {
    inboxMsgs.unshift({ txt, time: new Date().toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" }) });
    const b = $("cInboxBadge");
    b.textContent = inboxMsgs.length;
    b.classList.add("show");
  }

  $("cInboxBtn").onclick = () => {
    $("cInboxBadge").classList.remove("show");
    App.toast(inboxMsgs.length ? inboxMsgs[0].txt : "لا توجد إشعارات جديدة");
  };

  // ربط أزرار المحفظة والقائمة الجانبية
  $("cTopBal").onclick = openWalletSheet;
  $("cTopUpBtn").onclick = (e) => { e.stopPropagation(); openWalletSheet(); };
  $("cBalBubble").onclick = openWalletSheet;
  $("dFinBtn").onclick = openWalletSheet;

  $("cMenuBtn").onclick = () => drawerBg.classList.add("open");
  drawerBg.onclick = (e) => { if (e.target === drawerBg) drawerBg.classList.remove("open"); };

  $("dProfileBtn").onclick = () => {
    drawerBg.classList.remove("open");
    if (App.openCapRegister) App.openCapRegister();
  };

  $("dCustomerBtn").onclick = () => {
    drawerBg.classList.remove("open");
    goOffline();
    screen.classList.remove("active");
    if (App.setMode) App.setMode("customer");
  };

  $("dExitCapBtn").onclick = () => {
    drawerBg.classList.remove("open");
    goOffline();
    localStorage.removeItem("saree_cap_approved");
    screen.classList.remove("active");
    if (App.setMode) App.setMode("customer");
    App.toast("تم تسجيل الخروج من وضع الكابتن");
  };

  // فتح شاشة الكابتن وتحديث بياناتها
  function openCaptainScreen() {
    const p = loadCaptainProfile() || {};
    $("cCapNameBar").textContent = p.name || "كابتن سريع";
    $("cStatCar").textContent = p.car || "تكسي";
    $("dCapName").textContent = p.name || "كابتن سريع";
    $("dCapMeta").textContent = (p.car || "") + (p.plate ? " • " + p.plate : "");
    screen.classList.add("active");
    initCapMap();
    setTimeout(() => { if (capMap) capMap.invalidateSize(); }, 120);
    startGps();
    syncCaptainWallet();
  }

  App.openCaptainScreen = openCaptainScreen;
  App.stopCaptainSearch = goOffline;

  window.addEventListener("load", () => {
    if (localStorage.getItem("saree_mode") === "captain" && localStorage.getItem("saree_cap_approved") === "1") {
      openCaptainScreen();
    }
  });
})();


