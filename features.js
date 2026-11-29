document.addEventListener("DOMContentLoaded", function () {
  // 1. حقن التنسيقات الجذابة والمربعات وشريط التنقل السفلي
  const styleTag = document.createElement("style");
  styleTag.textContent = `
    body { padding-bottom: 85px !important; background: #F4F5F7 !important; }
    .app-shell { background: #F4F5F7 !important; padding-bottom: 75px; }

    /* حاوية الخدمات الرئيسية (تكسي / طعام) */
    .home-wrapper { padding: 16px; }
    .main-box-container { background: #FFFFFF; border-radius: 22px; padding: 14px; box-shadow: 0 4px 15px rgba(0,0,0,0.04); margin-bottom: 14px; }
    .main-services-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .option-card-lg { background: #F8FAFC; border: 1.5px solid #EDF2F7; border-radius: 18px; padding: 18px 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; cursor: pointer; transition: 0.2s; }
    .option-card-lg:active { transform: scale(0.96); border-color: #FF6B00; background: #FFF3EB; }
    .option-card-lg span { font-size: 16px; font-weight: 900; color: #1E293B; }

    /* المربعات السفلية الثلاثة */
    .sub-services-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .option-card-sm { background: #FFFFFF; border: 1.5px solid #EDF2F7; border-radius: 18px; padding: 16px 6px; display: flex; flex-direction: column; align-items: center; gap: 10px; cursor: pointer; text-align: center; box-shadow: 0 3px 10px rgba(0,0,0,0.03); transition: 0.2s; }
    .option-card-sm:active { transform: scale(0.95); border-color: #FF6B00; }
    .option-card-sm span { font-size: 13px; font-weight: 800; color: #1E293B; }

    /* شريط التنقل السفلي الثابت */
    .app-bottom-bar { position: fixed; bottom: 0; left: 50%; transform: translateX(-50%); width: 100%; max-width: 480px; background: #FFFFFF; border-top: 1px solid #E2E8F0; display: flex; justify-content: space-around; align-items: center; padding: 8px 0 10px; z-index: 1500; box-shadow: 0 -4px 16px rgba(0,0,0,0.05); }
    .bottom-tab { background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 4px; cursor: pointer; color: #64748B; font-size: 12px; font-weight: 800; flex: 1; }
    .tab-icon-pill { padding: 5px 18px; border-radius: 99px; display: flex; align-items: center; justify-content: center; transition: 0.2s; }
    .bottom-tab.active { color: #0F172A; }
    .bottom-tab.active .tab-icon-pill { background: #E2E8F0; color: #0F172A; }

    /* الخريطة التفاعلية لبغداد */
    #baghdad-map { width: 100%; height: 310px !important; z-index: 1; }
    .route-badge { background: #FFF3EB; color: #FF6B00; border: 1px solid #FFD8BF; padding: 6px 10px; border-radius: 10px; font-size: 12px; font-weight: 800; margin-bottom: 10px; display: none; justify-content: space-between; align-items: center; }

    /* أزرار وبطاقات الخطوات والفئات */
    .gps-mini-btn { background: #EFF6FF; color: #1D4ED8; border: 1px solid #BFDBFE; padding: 5px 8px; border-radius: 8px; font-size: 11px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .secondary-btn { width: 100%; padding: 11px; border: 1px solid #E2E8F0; border-radius: 12px; background: #fff; color: #64748B; font-size: 13px; font-weight: 800; cursor: pointer; margin-top: 8px; }
    .tiers-container { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
    .tier-item { display: flex; justify-content: space-between; align-items: center; padding: 12px; border: 1.5px solid #E2E8F0; border-radius: 14px; background: #fff; cursor: pointer; }
    .tier-item.active { border-color: #FF6B00; background: #FFF3EB; }
    .tier-left { display: flex; align-items: center; gap: 10px; }
    .tier-badge-icon { width: 40px; height: 40px; border-radius: 12px; background: #F8FAFC; border: 1px solid #E2E8F0; display: flex; align-items: center; justify-content: center; color: #111827; }
    .tier-item.active .tier-badge-icon { color: #FF6B00; border-color: #FFD8BF; background: #fff; }
    .form-field { margin-bottom: 12px; }
    .form-field label { display: block; font-size: 12px; font-weight: 800; color: #475569; margin-bottom: 4px; }
    .form-field input { width: 100%; padding: 11px 12px; border: 1.5px solid #E2E8F0; border-radius: 12px; background: #fff; font-size: 14px; font-weight: 700; outline: none; }
    .form-field input:focus { border-color: #FF6B00; }
    .info-box-card { background: #fff; margin: 16px; padding: 20px; border-radius: 20px; border: 1px solid #E2E8F0; text-align: center; }
  `;
  document.head.appendChild(styleTag);

  const shell = document.querySelector(".app-shell");
  const header = document.querySelector(".top-header");
  const customerView = document.getElementById("customerView");
  const driverView = document.getElementById("driverView");
  if (!shell || !customerView) return;

  // 2. بناء الواجهة الرئيسية وصفحات التنقل
  const viewsHTML = `
    <div id="homeView" class="view-section active">
      <div class="home-wrapper">
        <div class="main-box-container">
          <div class="main-services-grid">
            <div class="option-card-lg" onclick="openTaxiFlow()">
              <div style="width:68px;height:68px;border-radius:20px;background:linear-gradient(135deg,#EFF6FF,#DBEAFE);display:flex;align-items:center;justify-content:center;font-size:36px;">🚖</div>
              <span>تكسي</span>
            </div>
            <div class="option-card-lg" onclick="showToast('خدمة طلب الطعام ستتوفر قريباً')">
              <div style="width:68px;height:68px;border-radius:20px;background:linear-gradient(135deg,#FFF7ED,#FFEDD5);display:flex;align-items:center;justify-content:center;font-size:36px;">🍔</div>
              <span>طعام</span>
            </div>
          </div>
        </div>

        <div class="sub-services-grid">
          <div class="option-card-sm" onclick="showToast('لا توجد بطاقات مضافة حالياً')">
            <div style="width:52px;height:52px;border-radius:16px;background:#EFF6FF;display:flex;align-items:center;justify-content:center;font-size:26px;">💳</div>
            <span>بطاقات</span>
          </div>
          <div class="option-card-sm" onclick="openCaptainSection()">
            <div style="width:52px;height:52px;border-radius:16px;background:#FFF3EB;display:flex;align-items:center;justify-content:center;font-size:26px;">🛞</div>
            <span>سجل كابتن</span>
          </div>
          <div class="option-card-sm" onclick="showToast('خدمة ادفع بعدين قيد التفعيل')">
            <div style="width:52px;height:52px;border-radius:16px;background:#F0FDF4;display:flex;align-items:center;justify-content:center;font-size:26px;">🕒</div>
            <span>ادفع بعدين</span>
          </div>
        </div>
      </div>
    </div>

    <div id="discountsView" class="view-section">
      <div class="info-box-card">
        <div style="font-size:42px;margin-bottom:10px;">🏷️</div>
        <h3 style="font-size:17px;font-weight:900;margin-bottom:6px;">الخصومات والعروض</h3>
        <p style="font-size:13px;color:#64748B;font-weight:700;">لا توجد قسائم خصم متاحة حالياً، تابعنا قريباً للحصول على رحلات مخفضة.</p>
      </div>
    </div>

    <div id="accountView" class="view-section">
      <div class="info-box-card" style="text-align:right;">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid #E2E8F0;">
          <div style="width:52px;height:52px;border-radius:50%;background:#FFF3EB;color:#FF6B00;display:flex;align-items:center;justify-content:center;font-size:24px;">👤</div>
          <div>
            <h3 style="font-size:16px;font-weight:900;" id="accUserName">مستخدم تكسي سريع</h3>
            <span style="font-size:12px;color:#64748B;font-weight:700;" id="accUserStatus">حساب زبون نشط</span>
          </div>
        </div>
        <button class="primary-btn" style="margin-bottom:10px;" onclick="openCaptainSection()">الانتقال / التسجيل كـ كابتن</button>
        <button class="secondary-btn" onclick="goHomeView()">العودة للرئيسية</button>
      </div>
    </div>

    <div id="captainRegisterView" class="view-section">
      <div class="driver-card" style="background:#fff;border-radius:20px;">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
          <button onclick="goHomeView()" style="border:1px solid #E2E8F0;background:#F8FAFC;width:36px;height:36px;border-radius:10px;cursor:pointer;font-weight:900;">→</button>
          <h3 style="font-size:16px;font-weight:900;">التسجيل كـ كابتن</h3>
        </div>
        <div class="form-field"><label>اسم الكابتن</label><input type="text" id="regCapName" placeholder="أدخل اسمك الكامل" /></div>
        <div class="form-field"><label>رقم الهاتف</label><input type="tel" id="regCapPhone" placeholder="07700000000" /></div>
        <div class="form-field"><label>نوع السيارة</label><input type="text" id="regCapCar" placeholder="مثال: النترا 2021" /></div>
        <div class="form-field"><label>رقم اللوحة</label><input type="text" id="regCapPlate" placeholder="مثال: 45210 بغداد" /></div>
        <button class="primary-btn" onclick="submitCaptainReg()">تسجيل والانتقال لوضع الكابتن</button>
      </div>
    </div>
  `;
  header.insertAdjacentHTML("afterend", viewsHTML);
  customerView.classList.remove("active");

  // 3. شريط التنقل السفلي
  const bottomNavHTML = `
    <nav class="app-bottom-bar" id="appBottomBar">
      <button class="bottom-tab active" id="tab-home" onclick="switchBottomTab('home')">
        <div class="tab-icon-pill">🏠</div>
        <span>الرئيسية</span>
      </button>
      <button class="bottom-tab" id="tab-discounts" onclick="switchBottomTab('discounts')">
        <div class="tab-icon-pill">🏷️</div>
        <span>الخصومات</span>
      </button>
      <button class="bottom-tab" id="tab-account" onclick="switchBottomTab('account')">
        <div class="tab-icon-pill">👤</div>
        <span>الحساب</span>
      </button>
    </nav>
  `;
  shell.insertAdjacentHTML("beforeend", bottomNavHTML);

  // 4. تحديث لوحة الحجز داخل customerView
  const bookingPanel = customerView.querySelector(".booking-panel");
  if (bookingPanel) {
    bookingPanel.innerHTML = `
      <div class="route-badge" id="routeSummaryBadge">
        <span id="routeDistText">المسافة: -- كم</span>
        <span id="routeTimeText">الوقت المتوقع: -- دقيقة</span>
      </div>

      <div id="step1Pickup">
        <div class="input-card">
          <span class="input-label">نقطة الانطلاق (اضغط على الخريطة أو استخدم GPS)</span>
          <div class="input-row">
            <span style="width:10px;height:10px;border-radius:50%;background:#FF6B00;flex-shrink:0;"></span>
            <input type="text" id="pickupInput" value="بغداد - موقعي الحالي" />
          </div>
        </div>
        <button class="primary-btn blue" onclick="confirmStep1()">تأكيد نقطة الانطلاق</button>
        <button class="secondary-btn" onclick="goHomeView()">العودة للرئيسية</button>
      </div>

      <div id="step2Dropoff" style="display:none;">
        <div class="input-card">
          <span class="input-label">نقطة الوصول (اضغط على الخريطة لرسم المسار البرتقالي)</span>
          <div class="input-row">
            <span style="width:10px;height:10px;border-radius:3px;background:#1D4ED8;flex-shrink:0;"></span>
            <input type="text" id="dropoffInput" placeholder="اضغط على الخريطة لتحديد الوجهة..." />
            <button class="gps-mini-btn" onclick="setDropoffFromGPS()">موقعي GPS</button>
          </div>
        </div>
        <button class="primary-btn" onclick="confirmStep2()">تأكيد نقطة الوصول</button>
        <button class="secondary-btn" onclick="backToStep1()">تعديل نقطة الانطلاق</button>
      </div>

      <div id="step3Tiers" style="display:none;">
        <span class="input-label" style="margin-bottom:8px;">اختر فئة الرحلة:</span>
        <div class="tiers-container">
          <div class="tier-item active" id="tier-tawfeer" onclick="pickTier('tawfeer', 'توفير')">
            <div class="tier-left">
              <div class="tier-badge-icon" style="font-size:20px;">🚕</div>
              <div><strong style="font-size:14px;display:block;">توفير</strong><span style="font-size:11px;color:#6B7280;">اقتصادية سريعة</span></div>
            </div>
            <strong id="price-tawfeer" style="font-size:15px;color:#1D4ED8;">4,000 د.ع</strong>
          </div>
          <div class="tier-item" id="tier-plus" onclick="pickTier('plus', 'بلس')">
            <div class="tier-left">
              <div class="tier-badge-icon" style="font-size:20px;">🚙</div>
              <div><strong style="font-size:14px;display:block;">بلس</strong><span style="font-size:11px;color:#6B7280;">سيارات حديثة</span></div>
            </div>
            <strong id="price-plus" style="font-size:15px;color:#1D4ED8;">5,500 د.ع</strong>
          </div>
          <div class="tier-item" id="tier-super" onclick="pickTier('super', 'سوبر')">
            <div class="tier-left">
              <div class="tier-badge-icon" style="font-size:20px;">👑</div>
              <div><strong style="font-size:14px;display:block;">سوبر</strong><span style="font-size:11px;color:#6B7280;">فئة VIP الفاخرة</span></div>
            </div>
            <strong id="price-super" style="font-size:15px;color:#1D4ED8;">7,500 د.ع</strong>
          </div>
        </div>
        <button class="primary-btn" onclick="sendFinalRideOrder()">اطلب الرحلة الآن</button>
        <button class="secondary-btn" onclick="backToStep2()">تعديل نقطة الوصول</button>
      </div>
    `;
  }

  // 5. ربط زر التبديل العلوي بنظام تسجيل الكابتن
  const pill = document.querySelector(".status-pill");
  if (pill) {
    pill.onclick = function () {
      const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
      if (driverView.classList.contains("active")) {
        goHomeView();
      } else if (!cap) {
        showToast("يرجى التسجيل كـ كابتن أولاً");
        openCaptainSection();
      } else {
        enterRealCaptainMode(cap);
      }
    };
  }
});

// متغيرات الخريطة الحقيقية لبغداد والمسار البرتقالي
let baghdadRealMap = null;
let startPin = null;
let endPin = null;
let orangeRouteLine = null;
let orangeRouteGlow = null;
let startLatLng =; // بغداد
let endLatLng = null;
let realRouteKm = 4;

let currentStep = 1;
let chosenTier = { name: "توفير", price: "4,000 د.ع" };
let pricesMap = { tawfeer: "4,000 د.ع", plus: "5,500 د.ع", super: "7,500 د.ع" };

// تهيئة خريطة بغداد الحقيقية التفاعلية
function initRealBaghdadMap() {
  if (typeof L === "undefined") return;
  const mapEl = document.getElementById("baghdad-map");
  if (!mapEl) return;

  if (!baghdadRealMap) {
    // إزالة أي نسخة قديمة على العنصر إن وجدت
    if (typeof map !== "undefined" && map) {
      try { map.remove(); } catch (e) {}
    }

    baghdadRealMap = L.map("baghdad-map", { zoomControl: false }).setView(startLatLng, 14);

    // طبقة خريطة شوارع بغداد واضحة وعصرية (مشابهة لخرائط جوجل)
    L.tileLayer("https://{s}{z}/{x}/{y}{r}.png", {
      attribution: "© OpenStreetMap",
      maxZoom: 19
    }).addTo(baghdadRealMap);

    // أيقونة نقطة الانطلاق (برتقالية)
    const pickupIcon = L.divIcon({
      className: "",
      html: `<div style="width:22px;height:22px;background:#FF6B00;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(255,107,0,0.6);"></div>`,
      iconSize:,
      iconAnchor:
    });

    startPin = L.marker(startLatLng, { icon: pickupIcon, draggable: true }).addTo(baghdadRealMap);

    // عند سحب دبوس الانطلاق
    startPin.on("dragend", function (e) {
      const pos = e.target.getLatLng();
      startLatLng = [pos.lat, pos.lng];
      document.getElementById("pickupInput").value = `موقع محدد (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})`;
      if (endLatLng) drawOrangeRoute(startLatLng, endLatLng);
    });

    // عند النقر على الخريطة
    baghdadRealMap.on("click", function (e) {
      const lat = e.latlng.lat;
      const lng = e.latlng.lng;

      if (currentStep === 1) {
        startLatLng = [lat, lng];
        startPin.setLatLng(startLatLng);
        document.getElementById("pickupInput").value = `موقع محدد (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      } else if (currentStep === 2) {
        setDestinationAndRoute(lat, lng, `وجهة محددة (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      }
    });
  } else {
    setTimeout(() => baghdadRealMap.invalidateSize(), 200);
  }

  // ربط أزرار GPS في الواجهة بالخريطة الجديدة
  const gpsBtns = document.querySelectorAll("#customerView .gps-banner button, #customerView .map-recenter-btn");
  gpsBtns.forEach(btn => {
    btn.onclick = () => locateOnBaghdadMap();
  });

  locateOnBaghdadMap();
}

function locateOnBaghdadMap() {
  if (!navigator.geolocation) return showToast("المتصفح لا يدعم GPS");
  const st = document.getElementById("gpsStatus");
  if (st) st.textContent = "جاري تحديد موقعك...";

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      if (st) {
        st.textContent = "GPS متصل ✓";
        st.style.color = "#16A34A";
      }

      if (currentStep === 1) {
        startLatLng = [lat, lng];
        if (baghdadRealMap) baghdadRealMap.setView(startLatLng, 16);
        if (startPin) startPin.setLatLng(startLatLng);
        document.getElementById("pickupInput").value = `موقعي الحالي GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      } else if (currentStep === 2) {
        setDestinationAndRoute(lat, lng, `موقعي الحالي GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      }
    },
    () => {
      if (st) {
        st.textContent = "يرجى تفعيل GPS";
        st.style.color = "#DC2626";
      }
      showToast("يرجى تشغيل GPS أو تحديد النقطة باللمس على خريطة بغداد");
    },
    { enableHighAccuracy: true, timeout: 8000 }
  );
}

function setDestinationAndRoute(lat, lng, label) {
  endLatLng = [lat, lng];
  document.getElementById("dropoffInput").value = label;

  const dropoffIcon = L.divIcon({
    className: "",
    html: `<div style="width:22px;height:22px;background:#1D4ED8;border:3px solid #fff;border-radius:6px;box-shadow:0 2px 8px rgba(29,78,216,0.6);"></div>`,
    iconSize:,
    iconAnchor:
  });

  if (!endPin) {
    endPin = L.marker(endLatLng, { icon: dropoffIcon, draggable: true }).addTo(baghdadRealMap);
    endPin.on("dragend", function (e) {
      const pos = e.target.getLatLng();
      endLatLng = [pos.lat, pos.lng];
      document.getElementById("dropoffInput").value = `وجهة محددة (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})`;
      drawOrangeRoute(startLatLng, endLatLng);
    });
  } else {
    endPin.setLatLng(endLatLng);
  }

  // رسم المسار البرتقالي الحقيقي بين الانطلاق والوصول
  drawOrangeRoute(startLatLng, endLatLng);
}

// دالة رسم الخط البرتقالي للمسار الحقيقي على شوارع بغداد
async function drawOrangeRoute(start, end) {
  if (!baghdadRealMap) return;

  // حذف أي مسار سابق
  if (orangeRouteLine) baghdadRealMap.removeLayer(orangeRouteLine);
  if (orangeRouteGlow) baghdadRealMap.removeLayer(orangeRouteGlow);

  try {
    const url = `https://project-osrm.org{start[1]},${start[0]};${end[1]},${end[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
      realRouteKm = Math.max(1.2, route.distance / 1000);
      const mins = Math.max(3, Math.round(route.duration / 60));

      // رسم هالة برتقالية خفيفة تحت الخط لإبرازه بوضوح
      orangeRouteGlow = L.polyline(coords, {
        color: "#FF6B00",
        weight: 10,
        opacity: 0.25,
        lineCap: "round",
        lineJoin: "round"
      }).addTo(baghdadRealMap);

      // رسم الخط البرتقالي الأساسي للمسار
      orangeRouteLine = L.polyline(coords, {
        color: "#FF6B00",
        weight: 5,
        opacity: 0.95,
        lineCap: "round",
        lineJoin: "round"
      }).addTo(baghdadRealMap);

      // تقريب الخريطة لتشمل المسار البرتقالي بالكامل
      baghdadRealMap.fitBounds(orangeRouteLine.getBounds(), { padding: [40, 40] });

      // إظهار شريط المسافة والوقت
      const badge = document.getElementById("routeSummaryBadge");
      if (badge) {
        badge.style.display = "flex";
        document.getElementById("routeDistText").textContent = `المسافة: ${realRouteKm.toFixed(1)} كم`;
        document.getElementById("routeTimeText").textContent = `الوقت المتوقع: ${mins} دقيقة`;
      }
      return;
    }
  } catch (err) {
    // في حال تعذر الاتصال بخادم المسارات، يرسم خطاً برتقالياً مباشراً كبديل
  }

  // مسار برتقالي بديل
  const fallbackCoords = [start, end];
  orangeRouteLine = L.polyline(fallbackCoords, {
    color: "#FF6B00",
    weight: 5,
    dashArray: "8, 8"
  }).addTo(baghdadRealMap);
  baghdadRealMap.fitBounds(orangeRouteLine.getBounds(), { padding: [40, 40] });
  realRouteKm = Math.max(1.5, baghdadRealMap.distance(start, end) / 1000);
}

function switchActiveView(id) {
  document.querySelectorAll(".view-section").forEach(el => el.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function switchBottomTab(tab) {
  document.querySelectorAll(".bottom-tab").forEach(t => t.classList.remove("active"));
  const activeTab = document.getElementById("tab-" + tab);
  if (activeTab) activeTab.classList.add("active");

  if (tab === "home") {
    document.getElementById("roleLabel").textContent = "وضع الزبون (تبديل)";
    switchActiveView("homeView");
  } else if (tab === "discounts") {
    switchActiveView("discountsView");
  } else if (tab === "account") {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    if (cap) {
      document.getElementById("accUserName").textContent = cap.name;
      document.getElementById("accUserStatus").textContent = `كابتن مسجل (${cap.car})`;
    }
    switchActiveView("accountView");
  }
}

function goHomeView() {
  switchBottomTab("home");
}

function openTaxiFlow() {
  switchActiveView("customerView");
  currentStep = 1;
  document.getElementById("step1Pickup").style.display = "block";
  document.getElementById("step2Dropoff").style.display = "none";
  document.getElementById("step3Tiers").style.display = "none";
  initRealBaghdadMap();
}

function confirmStep1() {
  if (!document.getElementById("pickupInput").value.trim()) return showToast("حدد نقطة الانطلاق أولاً");
  currentStep = 2;
  document.getElementById("step1Pickup").style.display = "none";
  document.getElementById("step2Dropoff").style.display = "block";
  showToast("اضغط على خريطة بغداد لتحديد الوجهة ورسم المسار البرتقالي");
}

function backToStep1() {
  currentStep = 1;
  document.getElementById("step2Dropoff").style.display = "none";
  document.getElementById("step1Pickup").style.display = "block";
}

function setDropoffFromGPS() {
  locateOnBaghdadMap();
}

function confirmStep2() {
  if (!document.getElementById("dropoffInput").value.trim()) return showToast("حدد نقطة الوصول أولاً");

  // حساب الأسعار بناءً على المسافة الفعلية للمسار البرتقالي
  pricesMap = {
    tawfeer: (Math.round((2000 + realRouteKm * 450) / 250) * 250).toLocaleString() + " د.ع",
    plus: (Math.round((3000 + realRouteKm * 600) / 250) * 250).toLocaleString() + " د.ع",
    super: (Math.round((4500 + realRouteKm * 850) / 250) * 250).toLocaleString() + " د.ع"
  };
  document.getElementById("price-tawfeer").textContent = pricesMap.tawfeer;
  document.getElementById("price-plus").textContent = pricesMap.plus;
  document.getElementById("price-super").textContent = pricesMap.super;
  pickTier("tawfeer", "توفير");

  currentStep = 3;
  document.getElementById("step2Dropoff").style.display = "none";
  document.getElementById("step3Tiers").style.display = "block";
}

function backToStep2() {
  currentStep = 2;
  document.getElementById("step3Tiers").style.display = "none";
  document.getElementById("step2Dropoff").style.display = "block";
}

function pickTier(key, name) {
  document.querySelectorAll(".tier-item").forEach(el => el.classList.remove("active"));
  document.getElementById("tier-" + key).classList.add("active");
  chosenTier = { name, price: pricesMap[key] };
}

function sendFinalRideOrder() {
  const pickup = document.getElementById("pickupInput").value;
  const dropoff = document.getElementById("dropoffInput").value;
  const reqBox = document.getElementById("incomingRequests");
  if (reqBox) {
    reqBox.innerHTML = `
      <div class="ride-req">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
          <span style="font-size:12px;font-weight:800;color:#FF6B00;">طلب رحلة (${chosenTier.name}) • ${realRouteKm.toFixed(1)} كم</span>
          <strong style="font-size:14px;color:#1D4ED8;">${chosenTier.price}</strong>
        </div>
        <p style="font-size:13px;font-weight:700;margin-bottom:4px;">من: ${pickup}</p>
        <p style="font-size:13px;font-weight:700;margin-bottom:10px;">إلى: ${dropoff}</p>
        <button class="primary-btn" style="padding:10px;font-size:13px;" onclick="acceptRide()">قبول الرحلة</button>
      </div>
    `;
  }
  showToast(`تم إرسال طلب (${chosenTier.name}) بنجاح!`);
  goHomeView();
}

function openCaptainSection() {
  const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
  if (cap) enterRealCaptainMode(cap);
  else switchActiveView("captainRegisterView");
}

function submitCaptainReg() {
  const name = document.getElementById("regCapName").value.trim();
  const phone = document.getElementById("regCapPhone").value.trim();
  const car = document.getElementById("regCapCar").value.trim();
  const plate = document.getElementById("regCapPlate").value.trim();
  if (!name || !phone || !car) return showToast("يرجى إكمال بيانات التسجيل");
  const cap = { name, phone, car, plate };
  localStorage.setItem("saree_cap_data", JSON.stringify(cap));
  showToast("تم تسجيلك كـ كابتن بنجاح!");
  enterRealCaptainMode(cap);
}

function enterRealCaptainMode(cap) {
  document.getElementById("roleLabel").textContent = "وضع الكابتن (تبديل)";
  const h3 = document.querySelector("#driverView h3");
  if (h3) h3.textContent = `الكابتن: ${cap.name} (${cap.car})`;
  switchActiveView("driverView");
}
