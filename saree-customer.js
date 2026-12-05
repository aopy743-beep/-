/**
 * تطبيق تكسي سريع (com.saree.taxi) - ملف واجهة وتشغيل الزبون المحدّث
 * يعتمد الواجهة الثانية (خريطة كاملة + تأكيد نقطة الانطلاق) كواجهة افتتاحية أولى
 */

import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy,
  limit,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DEFAULT_CENTER = { lat: 33.3152, lng: 44.3661 }; // بغداد
const FARE_CONFIG = Object.freeze({
  baseFare: 1500,
  perKm: 650,
  minFare: 3000,
});

const CUSTOMER_DISCOUNTS = Object.freeze({
  SAREE20: { code: "SAREE20", amount: 500 },
  BAGHDAD20: { code: "BAGHDAD20", amount: 750 },
});

const RIDE_STATES = Object.freeze({
  PENDING: "pending",
  ACCEPTED: "accepted",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
});

function getOrCreateCustomerId() {
  const key = "saree_customer_uid_v1";
  let uid = localStorage.getItem(key);
  if (!uid) {
    uid = "cust_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
    localStorage.setItem(key, uid);
  }
  return uid;
}

function haversineKm(a, b) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s1));
}

function estimateFareFromKm(distanceKm, discountCode = "") {
  const rawFare = Math.max(
    FARE_CONFIG.minFare,
    Math.round((FARE_CONFIG.baseFare + distanceKm * FARE_CONFIG.perKm) / 250) * 250
  );
  const normalized = String(discountCode || "").trim().toUpperCase();
  const discount = CUSTOMER_DISCOUNTS[normalized]?.amount || 0;
  return {
    baseFare: rawFare,
    discount,
    finalFare: Math.max(0, rawFare - discount),
  };
}

async function fetchWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export class SareeCustomerController {
  constructor({ app, db = null, rootContainerId = "sareeCustomerRoot" } = {}) {
    this.db = db || (app ? getFirestore(app) : null);
    this.rootId = rootContainerId;
    this.uid = getOrCreateCustomerId();

    this.map = null;
    this.pickupMarker = null;
    this.dropoffMarker = null;
    this.captainMarker = null;
    this.routeLine = null;

    this.step = "pickup"; // 'pickup' | 'destination' | 'confirm' | 'active_ride'
    this.pickup = { ...DEFAULT_CENTER, address: "بغداد، وسط المدينة" };
    this.dropoff = null;
    this.distanceKm = 0;
    this.durationMin = 0;
    this.paymentMethod = "cash"; // 'cash' | 'wallet'
    this.walletBalance = 0;
    this.discountCode = "";

    this.activeRideId = null;
    this.activeRideData = null;
    this.unsubRide = null;
    this.unsubMessages = null;
    this.unsubWallet = null;
    this.reverseGeocodeTimer = null;
  }

  init() {
    this.renderLayout();
    this.initMap();
    this.bindEvents();
    this.subscribeWallet();
    this.locateUser(true);
  }

  renderLayout() {
    const container =
      document.getElementById(this.rootId) ||
      (() => {
        const el = document.createElement("div");
        el.id = this.rootId;
        document.body.prepend(el);
        return el;
      })();

    container.innerHTML = `
      <style>
        #${this.rootId} {
          position: relative;
          width: 100%;
          height: 100dvh;
          overflow: hidden;
          background: #f3f4f6;
          font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif;
          color: #111827;
        }
        .sc-map {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          z-index: 1;
        }
        .sc-center-pin {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -100%);
          z-index: 12;
          pointer-events: none;
          display: flex;
          flex-direction: column;
          align-items: center;
          transition: transform 0.15s ease;
        }
        .sc-center-pin.hidden { display: none; }
        .sc-pin-head {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: #ff6a00;
          border: 4px solid #ffffff;
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.28);
        }
        .sc-pin-stem {
          width: 4px;
          height: 14px;
          background: #ff6a00;
          border-radius: 2px;
          margin-top: -2px;
        }
        .sc-top-bar {
          position: absolute;
          top: 14px;
          left: 14px;
          right: 14px;
          z-index: 25;
          display: flex;
          justify-content: space-between;
          align-items: center;
          pointer-events: none;
        }
        .sc-circle-btn {
          pointer-events: auto;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          border: none;
          background: #ffffff;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
          font-size: 18px;
          cursor: pointer;
          display: grid;
          place-items: center;
        }
        .sc-gps-btn {
          position: absolute;
          bottom: 186px;
          left: 14px;
          z-index: 25;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          border: none;
          background: #ffffff;
          color: #ef4444;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16);
          font-size: 20px;
          cursor: pointer;
          transition: bottom 0.2s ease;
        }
        .sc-bottom-sheet {
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          z-index: 30;
          background: #ffffff;
          border-top-left-radius: 24px;
          border-top-right-radius: 24px;
          padding: 16px 16px 24px;
          box-shadow: 0 -6px 26px rgba(0, 0, 0, 0.14);
          max-height: 76dvh;
          overflow-y: auto;
        }
        .sc-search-row {
          width: 100%;
          border: 1px solid #e5e7eb;
          background: #f3f4f6;
          border-radius: 14px;
          padding: 13px 15px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          cursor: pointer;
          text-align: right;
          margin-bottom: 12px;
        }
        .sc-address-text {
          flex: 1;
          font-size: 14px;
          font-weight: 700;
          color: #111827;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sc-dot-orange {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #ff6a00;
          flex-shrink: 0;
        }
        .sc-dot-blue {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #1d4ed8;
          flex-shrink: 0;
        }
        .sc-btn-primary {
          width: 100%;
          border: none;
          border-radius: 14px;
          padding: 14px 16px;
          background: #1632ff;
          color: #ffffff;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
        }
        .sc-btn-secondary {
          width: 100%;
          border: 1px solid #d1d5db;
          border-radius: 12px;
          padding: 10px 14px;
          background: #ffffff;
          color: #1f2937;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
        }
        .sc-btn-danger {
          width: 100%;
          border: none;
          border-radius: 12px;
          padding: 11px 14px;
          background: #fee2e2;
          color: #b91c1c;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
        }
        .sc-panel-box {
          background: #f9fafb;
          border: 1px solid #e5e7eb;
          border-radius: 14px;
          padding: 12px;
          margin-bottom: 12px;
        }
        .sc-fare-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 8px;
          font-size: 14px;
        }
        .sc-fare-total {
          font-size: 18px;
          font-weight: 800;
          color: #ff6a00;
        }
        .sc-search-results {
          max-height: 160px;
          overflow-y: auto;
          border: 1px solid #e5e7eb;
          border-radius: 12px;
          background: #ffffff;
          margin-bottom: 10px;
          display: none;
        }
        .sc-search-item {
          padding: 10px 12px;
          border-bottom: 1px solid #f3f4f6;
          font-size: 13px;
          cursor: pointer;
        }
        .sc-search-item:hover { background: #fff7ed; }
        .sc-chat-box {
          border: 1px solid #e5e7eb;
          border-radius: 12px;
          background: #f9fafb;
          padding: 10px;
          margin-top: 10px;
        }
        .sc-chat-messages {
          max-height: 120px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-bottom: 8px;
        }
        .sc-msg {
          padding: 6px 10px;
          border-radius: 10px;
          font-size: 12px;
          max-width: 85%;
        }
        .sc-msg.me {
          background: #ff6a00;
          color: #ffffff;
          align-self: flex-start;
        }
        .sc-msg.other {
          background: #e5e7eb;
          color: #111827;
          align-self: flex-end;
        }
        .sc-toast {
          position: fixed;
          top: 70px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 60;
          background: rgba(17, 24, 39, 0.92);
          color: #ffffff;
          padding: 8px 16px;
          border-radius: 999px;
          font-size: 13px;
          display: none;
        }
      </style>

      <div id="scToast" class="sc-toast"></div>

      <div class="sc-top-bar">
        <button type="button" id="scBtnHome" class="sc-circle-btn" title="الرئيسية">🏠</button>
        <button type="button" id="scBtnAccount" class="sc-circle-btn" title="الحساب والمحفظة">👤</button>
      </div>

      <div id="scMap" class="sc-map"></div>

      <div id="scCenterPin" class="sc-center-pin">
        <div class="sc-pin-head"></div>
        <div class="sc-pin-stem"></div>
      </div>

      <button type="button" id="scBtnLocate" class="sc-gps-btn" title="موقعي الحالي">◎</button>

      <div id="scBottomSheet" class="sc-bottom-sheet" dir="rtl">
        <!-- المرحلة الأولى: تأكيد نقطة الانطلاق (الواجهة الافتراضية الثانية) -->
        <div id="scStepPickup">
          <button type="button" id="scOpenPickupSearch" class="sc-search-row">
            <span>🔍</span>
            <span id="scPickupAddress" class="sc-address-text">${this.pickup.address}</span>
            <span class="sc-dot-orange"></span>
          </button>
          <div id="scSearchPanel" style="display:none; margin-bottom:10px;">
            <input type="text" id="scSearchInput" placeholder="ابحث عن حي أو شارع أو معلم في بغداد..."
              style="width:100%; padding:10px 12px; border:1px solid #d1d5db; border-radius:10px; font-size:14px; box-sizing:border-box;" />
            <div id="scSearchResults" class="sc-search-results"></div>
          </div>
          <button type="button" id="scBtnConfirmPickup" class="sc-btn-primary">تأكيد نقطة الانطلاق</button>
        </div>

        <!-- المرحلة الثانية: اختيار الوجهة وحساب الأجرة -->
        <div id="scStepDestination" style="display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <strong>تحديد الوجهة</strong>
            <button type="button" id="scBackToPickup" style="border:none; background:none; color:#1d4ed8; font-weight:700; cursor:pointer;">← تعديل الانطلاق</button>
          </div>
          <div class="sc-panel-box" style="font-size:13px;">
            <div>🟠 الانطلاق: <strong id="scSummaryPickup">${this.pickup.address}</strong></div>
            <div style="margin-top:6px;">🔵 الوجهة: <strong id="scSummaryDropoff">حرّك الخريطة أو ابحث عن وجهتك</strong></div>
          </div>
          <input type="text" id="scDropoffSearchInput" placeholder="ابحث عن مكان الوصول في بغداد..."
            style="width:100%; padding:10px 12px; border:1px solid #d1d5db; border-radius:10px; font-size:14px; box-sizing:border-box; margin-bottom:8px;" />
          <div id="scDropoffResults" class="sc-search-results"></div>
          <button type="button" id="scBtnSetDropoffCenter" class="sc-btn-primary">تأكيد الوجهة من موقع الدبوس</button>
        </div>

        <!-- المرحلة الثالثة: مراجعة السعر والدفع وإرسال الطلب -->
        <div id="scStepConfirm" style="display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <strong>تأكيد طلب التكسي</strong>
            <button type="button" id="scBackToDestination" style="border:none; background:none; color:#1d4ed8; font-weight:700; cursor:pointer;">← تغيير الوجهة</button>
          </div>
          <div class="sc-panel-box">
            <div style="font-size:13px;">🟠 من: <span id="scFinalPickup"></span></div>
            <div style="font-size:13px; margin-top:4px;">🔵 إلى: <span id="scFinalDropoff"></span></div>
            <div class="sc-fare-row">
              <span>المسافة التقريبية: <strong id="scDistanceText">0 كم</strong></span>
              <span>المدة: <strong id="scDurationText">0 د</strong></span>
            </div>
            <div class="sc-fare-row" style="margin-top:10px; gap:8px;">
              <select id="scPaymentSelect" style="flex:1; padding:8px; border-radius:10px; border:1px solid #d1d5db;">
                <option value="cash">نقداً للكابتن</option>
                <option value="wallet">محفظة سريع</option>
              </select>
              <input type="text" id="scDiscountInput" placeholder="كود خصم (SAREE20)"
                style="width:130px; padding:8px; border-radius:10px; border:1px solid #d1d5db; text-transform:uppercase;" />
            </div>
            <div style="font-size:12px; color:#4b5563; margin-top:6px;">
              رصيد المحفظة: <strong id="scWalletBalanceText">0</strong> د.ع
            </div>
            <div class="sc-fare-row">
              <span>الأجرة النهائية:</span>
              <span id="scFinalFareText" class="sc-fare-total">0 د.ع</span>
            </div>
          </div>
          <button type="button" id="scBtnRequestRide" class="sc-btn-primary">طلب كابتن الآن</button>
        </div>

        <!-- المرحلة الرابعة: متابعة الرحلة النشطة والشات -->
        <div id="scStepActiveRide" style="display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <strong id="scRideStatusBadge">بانتظار قبول الكابتن...</strong>
            <span id="scRideFareBadge" style="font-weight:800; color:#ff6a00;"></span>
          </div>
          <div id="scCaptainInfoBox" class="sc-panel-box" style="font-size:13px;">
            جاري البحث عن أقرب كابتن متاح في منطقتك...
          </div>

          <div class="sc-chat-box">
            <div id="scChatMessages" class="sc-chat-messages"></div>
            <div style="display:flex; gap:6px;">
              <input type="text" id="scChatInput" placeholder="اكتب رسالة للكابتن..."
                style="flex:1; padding:8px 10px; border:1px solid #d1d5db; border-radius:10px; font-size:13px;" />
              <button type="button" id="scBtnSendChat"
                style="border:none; background:#1632ff; color:#fff; border-radius:10px; padding:0 14px; font-weight:700; cursor:pointer;">إرسال</button>
            </div>
          </div>

          <div style="margin-top:10px; display:flex; gap:8px;">
            <button type="button" id="scBtnCancelRide" class="sc-btn-danger">إلغاء الرحلة</button>
            <button type="button" id="scBtnNewRide" class="sc-btn-secondary" style="display:none;">رحلة جديدة</button>
          </div>
        </div>
      </div>
    `;
  }

  showToast(msg) {
    const el = document.getElementById("scToast");
    if (!el) return;
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.style.display = "none";
    }, 2600);
  }

  initMap() {
    if (!window.L) {
      this.showToast("مكتبة الخرائط غير محملة بعد.");
      return;
    }
    this.map = L.map("scMap", {
      center: [this.pickup.lat, this.pickup.lng],
      zoom: 15,
      zoomControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(this.map);

    setTimeout(() => this.map.invalidateSize(), 150);

    this.map.on("movestart", () => {
      document.getElementById("scCenterPin")?.style.setProperty("transform", "translate(-50%, -112%)");
    });

    this.map.on("moveend", () => {
      document.getElementById("scCenterPin")?.style.setProperty("transform", "translate(-50%, -100%)");
      const center = this.map.getCenter();
      if (this.step === "pickup") {
        this.pickup.lat = center.lat;
        this.pickup.lng = center.lng;
        this.scheduleReverseGeocode(center.lat, center.lng, "pickup");
      } else if (this.step === "destination") {
        this.scheduleReverseGeocode(center.lat, center.lng, "dropoff");
      }
    });
  }

  invalidateMapSize() {
    if (!this.map) return;
    setTimeout(() => this.map.invalidateSize(), 120);
  }

  scheduleReverseGeocode(lat, lng, target) {
    clearTimeout(this.reverseGeocodeTimer);
    if (target === "pickup") {
      document.getElementById("scPickupAddress").textContent = "جاري جلب اسم الموقع...";
    }
    this.reverseGeocodeTimer = setTimeout(async () => {
      try {
        const data = await fetchWithTimeout(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=ar`,
          3500
        );
        const label = data?.display_name
          ? data.display_name.split(",").slice(0, 3).join("، ")
          : `بغداد (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

        if (target === "pickup") {
          this.pickup.address = label;
          document.getElementById("scPickupAddress").textContent = label;
          document.getElementById("scSummaryPickup").textContent = label;
        } else if (target === "dropoff") {
          document.getElementById("scSummaryDropoff").textContent = label;
        }
      } catch {
        const fallback = `موقع محدد (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        if (target === "pickup") {
          this.pickup.address = fallback;
          document.getElementById("scPickupAddress").textContent = fallback;
        }
      }
    }, 350);
  }

  locateUser(silent = false) {
    if (!navigator.geolocation) {
      if (!silent) this.showToast("GPS غير مدعوم على هذا الجهاز.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        this.pickup = { ...this.pickup, lat, lng };
        this.map?.setView([lat, lng], 16);
        this.scheduleReverseGeocode(lat, lng, "pickup");
        if (!silent) this.showToast("تم تحديد موقعك الحالي.");
      },
      () => {
        if (!silent) this.showToast("تعذر الوصول إلى GPS، يمكنك تحريك الخريطة يدوياً.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async searchPlaces(queryText, onSelect) {
    const q = String(queryText || "").trim();
    if (q.length < 2) return null;
    try {
      const list = await fetchWithTimeout(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
          q + " بغداد"
        )}&limit=5&accept-language=ar`,
        4000
      );
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  setStep(nextStep) {
    this.step = nextStep;
    const views = {
      pickup: "scStepPickup",
      destination: "scStepDestination",
      confirm: "scStepConfirm",
      active_ride: "scStepActiveRide",
    };

    Object.entries(views).forEach(([key, id]) => {
      const el = document.getElementById(id);
      if (el) el.style.display = key === nextStep ? "block" : "none";
    });

    const showPin = nextStep === "pickup" || nextStep === "destination";
    document.getElementById("scCenterPin")?.classList.toggle("hidden", !showPin);

    const gpsBtn = document.getElementById("scBtnLocate");
    if (gpsBtn) {
      gpsBtn.style.bottom = nextStep === "pickup" ? "186px" : "240px";
    }

    this.invalidateMapSize();
  }

  async computeRouteAndFare() {
    if (!this.dropoff) return;
    let distKm = haversineKm(this.pickup, this.dropoff) * 1.25;
    let durMin = Math.max(3, Math.round((distKm / 30) * 60));

    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${this.pickup.lng},${this.pickup.lat};${this.dropoff.lng},${this.dropoff.lat}?overview=full&geometries=geojson`;
      const data = await fetchWithTimeout(url, 4000);
      const route = data?.routes?.[0];
      if (route) {
        distKm = Number(route.distance || 0) / 1000;
        durMin = Math.max(2, Math.round(Number(route.duration || 0) / 60));
        if (this.routeLine) this.map.removeLayer(this.routeLine);
        if (route.geometry?.coordinates?.length && window.L) {
          const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          this.routeLine = L.polyline(coords, { color: "#1632ff", weight: 5 }).addTo(this.map);
          this.map.fitBounds(this.routeLine.getBounds(), { padding: [40, 40] });
        }
      }
    } catch {
      // استخدام تقدير المسافة الاحتياطي عند تعذر OSRM
    }

    this.distanceKm = Number(distKm.toFixed(1));
    this.durationMin = durMin;
    this.refreshFareDisplay();
  }

  refreshFareDisplay() {
    const code = document.getElementById("scDiscountInput")?.value || this.discountCode;
    this.discountCode = code.trim().toUpperCase();
    const { finalFare } = estimateFareFromKm(this.distanceKm, this.discountCode);

    document.getElementById("scFinalPickup").textContent = this.pickup.address;
    document.getElementById("scFinalDropoff").textContent = this.dropoff?.address || "";
    document.getElementById("scDistanceText").textContent = `${this.distanceKm} كم`;
    document.getElementById("scDurationText").textContent = `${this.durationMin} د`;
    document.getElementById("scFinalFareText").textContent = `${finalFare.toLocaleString("en-US")} د.ع`;
    document.getElementById("scWalletBalanceText").textContent = `${this.walletBalance.toLocaleString("en-US")}`;
  }

  subscribeWallet() {
    if (!this.db) return;
    if (this.unsubWallet) this.unsubWallet();
    this.unsubWallet = onSnapshot(doc(this.db, "wallets", this.uid), (snap) => {
      this.walletBalance = snap.exists() ? Number(snap.data().balance) || 0 : 0;
      const el = document.getElementById("scWalletBalanceText");
      if (el) el.textContent = this.walletBalance.toLocaleString("en-US");
    });
  }

  async submitRideRequest() {
    if (!this.dropoff) {
      this.showToast("يرجى تحديد نقطة الوصول أولاً.");
      return;
    }

    const method = document.getElementById("scPaymentSelect")?.value || "cash";
    this.paymentMethod = method;
    const { finalFare, discount } = estimateFareFromKm(this.distanceKm, this.discountCode);

    if (method === "wallet" && this.walletBalance < finalFare) {
      this.showToast("رصيد المحفظة غير كافٍ، اختر الدفع نقداً أو اشحن المحفظة.");
      return;
    }

    if (!this.db) {
      this.showToast("قاعدة البيانات غير متصلة.");
      return;
    }

    try {
      await setDoc(
        doc(this.db, "wallets", this.uid),
        { uid: this.uid, role: "customer", updatedAt: serverTimestamp() },
        { merge: true }
      );

      const rideRef = await addDoc(collection(this.db, "طلبات_الركوب"), {
        customerId: this.uid,
        pickup: { ...this.pickup },
        dropoff: { ...this.dropoff },
        distanceKm: this.distanceKm,
        durationMin: this.durationMin,
        fare: finalFare,
        discountCode: this.discountCode || null,
        discountAmount: discount,
        paymentMethod: method,
        status: RIDE_STATES.PENDING,
        walletSettled: false,
        createdAt: serverTimestamp(),
      });

      this.activeRideId = rideRef.id;
      this.setStep("active_ride");
      this.attachRideListeners(rideRef.id);
      this.showToast("تم إرسال طلب الرحلة بنجاح.");
    } catch (err) {
      this.showToast("تعذر إرسال الطلب: " + (err?.message || ""));
    }
  }

  attachRideListeners(rideId) {
    this.detachRideListeners();
    if (!this.db || !rideId) return;

    this.unsubRide = onSnapshot(doc(this.db, "طلبات_الركوب", rideId), (snap) => {
      if (!snap.exists()) return;
      const ride = snap.data();
      this.activeRideData = ride;
      this.renderRideStatus(ride);
    });

    const msgQuery = query(
      collection(this.db, "طلبات_الركوب", rideId, "messages"),
      orderBy("createdAt", "asc"),
      limit(50)
    );

    this.unsubMessages = onSnapshot(msgQuery, (snapshot) => {
      const box = document.getElementById("scChatMessages");
      if (!box) return;
      box.innerHTML = "";
      snapshot.forEach((d) => {
        const m = d.data();
        const item = document.createElement("div");
        item.className = `sc-msg ${m.senderId === this.uid ? "me" : "other"}`;
        item.textContent = m.text || "";
        box.appendChild(item);
      });
      box.scrollTop = box.scrollHeight;
    });
  }

  detachRideListeners() {
    if (this.unsubRide) {
      this.unsubRide();
      this.unsubRide = null;
    }
    if (this.unsubMessages) {
      this.unsubMessages();
      this.unsubMessages = null;
    }
  }

  renderRideStatus(ride) {
    const statusMap = {
      [RIDE_STATES.PENDING]: "بانتظار قبول الكابتن...",
      [RIDE_STATES.ACCEPTED]: "قبل الكابتن الطلب وهو في طريقه إليك",
      [RIDE_STATES.IN_PROGRESS]: "الرحلة جارية الآن",
      [RIDE_STATES.COMPLETED]: "تم إتمام الرحلة بنجاح",
      [RIDE_STATES.CANCELLED]: "تم إلغاء الرحلة",
    };

    const badge = document.getElementById("scRideStatusBadge");
    const fareBadge = document.getElementById("scRideFareBadge");
    const capBox = document.getElementById("scCaptainInfoBox");
    const cancelBtn = document.getElementById("scBtnCancelRide");
    const newRideBtn = document.getElementById("scBtnNewRide");

    if (badge) badge.textContent = statusMap[ride.status] || ride.status;
    if (fareBadge) fareBadge.textContent = `${Number(ride.fare || 0).toLocaleString("en-US")} د.ع`;

    if (capBox) {
      if (ride.captainName || ride.captainPhone) {
        capBox.innerHTML = `
          <div>الكابتن: <strong>${ride.captainName || "كابتن سريع"}</strong></div>
          <div style="margin-top:4px;">الهاتف: <strong>${ride.captainPhone || "غير متوفر"}</strong></div>
          ${ride.carInfo ? `<div style="margin-top:4px;">المركبة: <strong>${ride.carInfo}</strong></div>` : ""}
        `;
      } else {
        capBox.textContent = "جاري البحث عن أقرب كابتن متاح في منطقتك...";
      }
    }

    if (ride.captainLocation?.lat && ride.captainLocation?.lng && this.map && window.L) {
      const latLng = [ride.captainLocation.lat, ride.captainLocation.lng];
      if (!this.captainMarker) {
        this.captainMarker = L.circleMarker(latLng, {
          radius: 9,
          color: "#ffffff",
          weight: 3,
          fillColor: "#1632ff",
          fillOpacity: 1,
        }).addTo(this.map);
      } else {
        this.captainMarker.setLatLng(latLng);
      }
    }

    const finished = ride.status === RIDE_STATES.COMPLETED || ride.status === RIDE_STATES.CANCELLED;
    if (cancelBtn) cancelBtn.style.display = finished ? "none" : "block";
    if (newRideBtn) newRideBtn.style.display = finished ? "block" : "none";
    if (finished) this.detachRideListeners();
  }

  async sendChatMessage() {
    const input = document.getElementById("scChatInput");
    const text = (input?.value || "").trim();
    if (!text || !this.activeRideId || !this.db) return;

    input.value = "";
    await addDoc(collection(this.db, "طلبات_الركوب", this.activeRideId, "messages"), {
      senderId: this.uid,
      senderRole: "customer",
      text,
      createdAt: serverTimestamp(),
    });
  }

  async cancelCurrentRide() {
    if (!this.activeRideId || !this.db) return;
    await updateDoc(doc(this.db, "طلبات_الركوب", this.activeRideId), {
      status: RIDE_STATES.CANCELLED,
      cancelledBy: "customer",
      updatedAt: serverTimestamp(),
    });
  }

  resetForNewRide() {
    this.detachRideListeners();
    this.activeRideId = null;
    this.activeRideData = null;
    this.dropoff = null;
    this.discountCode = "";
    if (this.routeLine) {
      this.map.removeLayer(this.routeLine);
      this.routeLine = null;
    }
    if (this.captainMarker) {
      this.map.removeLayer(this.captainMarker);
      this.captainMarker = null;
    }
    this.setStep("pickup");
    this.map?.setView([this.pickup.lat, this.pickup.lng], 15);
  }

  bindEvents() {
    document.getElementById("scBtnLocate")?.addEventListener("click", () => this.locateUser(false));

    document.getElementById("scOpenPickupSearch")?.addEventListener("click", () => {
      const panel = document.getElementById("scSearchPanel");
      if (!panel) return;
      const open = panel.style.display === "none";
      panel.style.display = open ? "block" : "none";
      if (open) document.getElementById("scSearchInput")?.focus();
    });

    document.getElementById("scSearchInput")?.addEventListener("input", async (e) => {
      const resultsBox = document.getElementById("scSearchResults");
      const items = await this.searchPlaces(e.target.value);
      if (!items || !items.length) {
        resultsBox.style.display = "none";
        return;
      }
      resultsBox.innerHTML = "";
      items.forEach((place) => {
        const div = document.createElement("div");
        div.className = "sc-search-item";
        div.textContent = place.display_name;
        div.addEventListener("click", () => {
          const lat = parseFloat(place.lat);
          const lng = parseFloat(place.lon);
          const shortName = place.display_name.split(",").slice(0, 3).join("، ");
          this.pickup = { lat, lng, address: shortName };
          document.getElementById("scPickupAddress").textContent = shortName;
          document.getElementById("scSummaryPickup").textContent = shortName;
          resultsBox.style.display = "none";
          document.getElementById("scSearchPanel").style.display = "none";
          this.map?.setView([lat, lng], 16);
        });
        resultsBox.appendChild(div);
      });
      resultsBox.style.display = "block";
    });

    document.getElementById("scBtnConfirmPickup")?.addEventListener("click", () => {
      const center = this.map?.getCenter();
      if (center) {
        this.pickup.lat = center.lat;
        this.pickup.lng = center.lng;
      }
      document.getElementById("scSummaryPickup").textContent = this.pickup.address;
      this.setStep("destination");
    });

    document.getElementById("scBackToPickup")?.addEventListener("click", () => {
      this.setStep("pickup");
    });

    document.getElementById("scDropoffSearchInput")?.addEventListener("input", async (e) => {
      const resultsBox = document.getElementById("scDropoffResults");
      const items = await this.searchPlaces(e.target.value);
      if (!items || !items.length) {
        resultsBox.style.display = "none";
        return;
      }
      resultsBox.innerHTML = "";
      items.forEach((place) => {
        const div = document.createElement("div");
        div.className = "sc-search-item";
        div.textContent = place.display_name;
        div.addEventListener("click", async () => {
          const lat = parseFloat(place.lat);
          const lng = parseFloat(place.lon);
          const shortName = place.display_name.split(",").slice(0, 3).join("، ");
          this.dropoff = { lat, lng, address: shortName };
          document.getElementById("scSummaryDropoff").textContent = shortName;
          resultsBox.style.display = "none";
          this.setStep("confirm");
          await this.computeRouteAndFare();
        });
        resultsBox.appendChild(div);
      });
      resultsBox.style.display = "block";
    });

    document.getElementById("scBtnSetDropoffCenter")?.addEventListener("click", async () => {
      const center = this.map?.getCenter() || { lat: this.pickup.lat + 0.02, lng: this.pickup.lng + 0.02 };
      const currentLabel = document.getElementById("scSummaryDropoff")?.textContent;
      this.dropoff = {
        lat: center.lat,
        lng: center.lng,
        address: currentLabel && !currentLabel.startsWith("حرّك")
          ? currentLabel
          : `نقطة الوصول (${center.lat.toFixed(4)}, ${center.lng.toFixed(4)})`,
      };
      this.setStep("confirm");
      await this.computeRouteAndFare();
    });

    document.getElementById("scBackToDestination")?.addEventListener("click", () => {
      this.setStep("destination");
    });

    document.getElementById("scDiscountInput")?.addEventListener("input", () => this.refreshFareDisplay());
    document.getElementById("scBtnRequestRide")?.addEventListener("click", () => this.submitRideRequest());
    document.getElementById("scBtnSendChat")?.addEventListener("click", () => this.sendChatMessage());
    document.getElementById("scChatInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.sendChatMessage();
    });
    document.getElementById("scBtnCancelRide")?.addEventListener("click", () => this.cancelCurrentRide());
    document.getElementById("scBtnNewRide")?.addEventListener("click", () => this.resetForNewRide());

    document.getElementById("scBtnHome")?.addEventListener("click", () => {
      this.resetForNewRide();
      window.dispatchEvent(new CustomEvent("saree:navigate", { detail: { view: "home" } }));
    });

    document.getElementById("scBtnAccount")?.addEventListener("click", () => {
      window.dispatchEvent(new CustomEvent("saree:navigate", { detail: { view: "account" } }));
    });
  }
}

export function mountSareeCustomer(options = {}) {
  const controller = new SareeCustomerController(options);
  controller.init();
  window.sareeCustomer = controller;
  return controller;
}
