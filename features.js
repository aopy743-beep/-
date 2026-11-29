document.addEventListener("DOMContentLoaded", function () {
  // 1. حقن التنسيقات الخاصة بالمسار والفئات والخطوات
  const styleTag = document.createElement("style");
  styleTag.textContent = `
    #baghdad-map { width: 100%; height: 270px !important; z-index: 1; }
    .route-badge {
      background: #FFF3EB;
      color: #FF6B00;
      border: 1px solid #FFD8BF;
      padding: 7px 12px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 800;
      margin-bottom: 10px;
      display: none;
      justify-content: space-between;
      align-items: center;
    }
    .gps-mini-btn {
      background: #EFF6FF;
      color: #1D4ED8;
      border: 1px solid #BFDBFE;
      padding: 5px 10px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }
    .secondary-btn {
      width: 100%;
      padding: 11px;
      border: 1px solid #E5E7EB;
      border-radius: 12px;
      background: #fff;
      color: #4B5563;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      margin-top: 8px;
    }
    .tiers-container { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
    .tier-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px;
      border: 1.5px solid #E5E7EB;
      border-radius: 14px;
      background: #fff;
      cursor: pointer;
      transition: 0.15s;
    }
    .tier-item.active { border-color: #FF7A1A; background: #FFF4EC; }
    .tier-left { display: flex; align-items: center; gap: 10px; }
    .tier-badge-icon {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: #F9FAFB;
      border: 1px solid #E5E7EB;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
    }
    .form-field { margin-bottom: 12px; }
    .form-field label { display: block; font-size: 12px; font-weight: 800; color: #374151; margin-bottom: 4px; }
    .form-field input {
      width: 100%;
      padding: 11px 12px;
      border: 1.5px solid #E5E7EB;
      border-radius: 12px;
      background: #fff;
      font-size: 14px;
      font-weight: 700;
      outline: none;
    }
    .form-field input:focus { border-color: #FF7A1A; }
  `;
  document.head.appendChild(styleTag);

  const shell = document.querySelector(".app-shell");
  const header = document.querySelector(".top-header");
  const customerView = document.getElementById("customerView");
  const driverView = document.getElementById("driverView");
  if (!shell || !customerView) return;

  // 2. إضافة شاشة تسجيل الكابتن إذا لم تكن موجودة
  if (!document.getElementById("captainRegisterView") && header) {
    const regHTML = `
      <div id="captainRegisterView" class="view-section">
        <div class="subpage-header">
          <button class="back-btn" onclick="goHomeView()">→ رجوع</button>
          <strong style="font-size:15px;">التسجيل كـ كابتن</strong>
        </div>
        <div class="content-card">
          <div class="form-field"><label>اسم الكابتن</label><input type="text" id="regCapName" placeholder="أدخل اسمك الكامل" /></div>
          <div class="form-field"><label>رقم الهاتف</label><input type="tel" id="regCapPhone" placeholder="07700000000" /></div>
          <div class="form-field"><label>نوع السيارة</label><input type="text" id="regCapCar" placeholder="مثال: النترا 2021" /></div>
          <div class="form-field"><label>رقم اللوحة</label><input type="text" id="regCapPlate" placeholder="مثال: 45210 بغداد" /></div>
          <button class="primary-btn" onclick="submitCaptainReg()">تسجيل والانتقال لوضع الكابتن</button>
        </div>
      </div>
    `;
    header.insertAdjacentHTML("afterend", regHTML);
  }

  // 3. تحديث لوحة الحجز داخل شاشة التكسي بنظام الخطوات الثلاث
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
            <span style="width:10px;height:10px;border-radius:50%;background:#FF7A1A;flex-shrink:0;"></span>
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
              <div class="tier-badge-icon">🚕</div>
              <div><strong style="font-size:14px;display:block;">توفير</strong><span style="font-size:11px;color:#6B7280;">اقتصادية سريعة</span></div>
            </div>
            <strong id="price-tawfeer" style="font-size:15px;color:#1D4ED8;">4,000 د.ع</strong>
          </div>
          <div class="tier-item" id="tier-plus" onclick="pickTier('plus', 'بلس')">
            <div class="tier-left">
              <div class="tier-badge-icon">🚙</div>
              <div><strong style="font-size:14px;display:block;">بلس</strong><span style="font-size:11px;color:#6B7280;">سيارات حديثة</span></div>
            </div>
            <strong id="price-plus" style="font-size:15px;color:#1D4ED8;">5,500 د.ع</strong>
          </div>
          <div class="tier-item" id="tier-super" onclick="pickTier('super', 'سوبر')">
            <div class="tier-left">
              <div class="tier-badge-icon">👑</div>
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

  // 4. ربط بطاقات الرئيسية والأزرار العلوية والسفلية بالدوال الموحدة
  const bigCards = document.querySelectorAll("#homeView .big-card");
  if (bigCards[0]) bigCards[0].setAttribute("onclick", "openTaxiFlow()");
  if (bigCards[1]) bigCards[1].setAttribute("onclick", "navigateTo('foodView', 'nav-home')");

  const smallCards = document.querySelectorAll("#homeView .small-card");
  if (smallCards[0]) smallCards[0].setAttribute("onclick", "navigateTo('cardsView', 'nav-home')");
  if (smallCards[1]) smallCards[1].setAttribute("onclick", "openCaptainSection()");
  if (smallCards[2]) smallCards[2].setAttribute("onclick", "navigateTo('payLaterView', 'nav-home')");

  const navHome = document.getElementById("nav-home");
  const navDiscounts = document.getElementById("nav-discounts");
  const navAccount = document.getElementById("nav-account");
  if (navHome) navHome.setAttribute("onclick", "switchBottomTab('home')");
  if (navDiscounts) navDiscounts.setAttribute("onclick", "switchBottomTab('discounts')");
  if (navAccount) navAccount.setAttribute("onclick", "switchBottomTab('account')");

  const pill = document.querySelector(".status-pill");
  if (pill) {
    pill.onclick = function () {
      const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
      if (driverView && driverView.classList.contains("active")) {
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
let startLatLng = [33.3152, 44.3661]; // بغداد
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
    if (typeof window.map !== "undefined" && window.map) {
      try { window.map.remove(); } catch (e) {}
    }

    baghdadRealMap = L.map("baghdad-map", { zoomControl: false }).setView(startLatLng, 13);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
      maxZoom: 19
    }).addTo(baghdadRealMap);

    const pickupIcon = L.divIcon({
      className: "",
      html: `<div style="width:22px;height:22px;background:#FF7A1A;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(255,122,26,0.6);"></div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });

    startPin = L.marker(startLatLng, { icon: pickupIcon, draggable: true }).addTo(baghdadRealMap);

    startPin.on("dragend", function (e) {
      const pos = e.target.getLatLng();
      startLatLng = [pos.lat, pos.lng];
      document.getElementById("pickupInput").value = `موقع محدد (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})`;
      if (endLatLng) drawOrangeRoute(startLatLng, endLatLng);
    });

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

  const gpsBtns = document.querySelectorAll("#customerView .gps-banner button, #customerView .map-recenter-btn");
  gpsBtns.forEach(btn => {
    btn.onclick = () => locateOnBaghdadMap();
  });

  locateOnBaghdadMap();
}

function locateOnBaghdadMap() {
  if (!navigator.geolocation) {
    if (typeof showToast === "function") showToast("المتصفح لا يدعم GPS");
    return;
  }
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
        if (baghdadRealMap) baghdadRealMap.setView(startLatLng, 15);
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
      if (typeof showToast === "function") {
        showToast("يرجى تشغيل GPS أو تحديد النقطة باللمس على خريطة بغداد");
      }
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
    iconSize: [22, 22],
    iconAnchor: [11, 11]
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

  drawOrangeRoute(startLatLng, endLatLng);
}

// رسم المسار البرتقالي الحقيقي بين الانطلاق والوصول
async function drawOrangeRoute(start, end) {
  if (!baghdadRealMap) return;

  if (orangeRouteLine) baghdadRealMap.removeLayer(orangeRouteLine);
  if (orangeRouteGlow) baghdadRealMap.removeLayer(orangeRouteGlow);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${start[1]},${start[0]};${end[1]},${end[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
      realRouteKm = Math.max(1.2, route.distance / 1000);
      const mins = Math.max(3, Math.round(route.duration / 60));

      orangeRouteGlow = L.polyline(coords, {
        color: "#FF7A1A",
        weight: 10,
        opacity: 0.25,
        lineCap: "round",
        lineJoin: "round"
      }).addTo(baghdadRealMap);

      orangeRouteLine = L.polyline(coords, {
        color: "#FF7A1A",
        weight: 5,
        opacity: 0.95,
        lineCap: "round",
        lineJoin: "round"
      }).addTo(baghdadRealMap);

      baghdadRealMap.fitBounds(orangeRouteLine.getBounds(), { padding: [35, 35] });

      const badge = document.getElementById("routeSummaryBadge");
      if (badge) {
        badge.style.display = "flex";
        document.getElementById("routeDistText").textContent = `المسافة: ${realRouteKm.toFixed(1)} كم`;
        document.getElementById("routeTimeText").textContent = `الوقت المتوقع: ${mins} دقيقة`;
      }
      return;
    }
  } catch (err) {
    // مسار بديل عند تعذر الاتصال بالخادم
  }

  const fallbackCoords = [start, end];
  orangeRouteLine = L.polyline(fallbackCoords, {
    color: "#FF7A1A",
    weight: 5,
    dashArray: "8, 8"
  }).addTo(baghdadRealMap);
  baghdadRealMap.fitBounds(orangeRouteLine.getBounds(), { padding: [35, 35] });
  realRouteKm = Math.max(1.5, baghdadRealMap.distance(start, end) / 1000);
}

// التنقل الموحد للشريط السفلي
function switchBottomTab(tab) {
  if (typeof navigateTo === "function") {
    if (tab === "home") {
      document.getElementById("roleLabel").textContent = "وضع الزبون";
      navigateTo("homeView", "nav-home");
    } else if (tab === "discounts") {
      navigateTo("discountsView", "nav-discounts");
    } else if (tab === "account") {
      navigateTo("accountView", "nav-account");
    }
  }
}

function goHomeView() {
  switchBottomTab("home");
}

function openTaxiFlow() {
  if (typeof navigateTo === "function") {
    navigateTo("customerView", "nav-home");
  }
  currentStep = 1;
  document.getElementById("step1Pickup").style.display = "block";
  document.getElementById("step2Dropoff").style.display = "none";
  document.getElementById("step3Tiers").style.display = "none";
  initRealBaghdadMap();
}

function confirmStep1() {
  if (!document.getElementById("pickupInput").value.trim()) {
    return showToast("حدد نقطة الانطلاق أولاً");
  }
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
  if (!document.getElementById("dropoffInput").value.trim()) {
    return showToast("حدد نقطة الوصول أولاً");
  }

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
          <span style="font-size:12px;font-weight:800;color:#FF7A1A;">طلب رحلة (${chosenTier.name}) • ${realRouteKm.toFixed(1)} كم</span>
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
  if (cap) {
    enterRealCaptainMode(cap);
  } else if (typeof navigateTo === "function") {
    navigateTo("captainRegisterView", "nav-home");
  }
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
  document.getElementById("roleLabel").textContent = "وضع الكابتن";
  const h3 = document.querySelector("#driverView h3");
  if (h3) h3.textContent = `الكابتن: ${cap.name} (${cap.car})`;
  if (typeof navigateTo === "function") {
    navigateTo("driverView", "nav-home");
  }
}
