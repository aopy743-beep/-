document.addEventListener("DOMContentLoaded", function () {
  const shell = document.querySelector(".app-shell");
  if (!shell) return;

  // 1. تنسيقات الشاشات وبطاقة الرحلة المقبولة وخريطة الكابتن
  const customStyle = document.createElement("style");
  customStyle.id = "saree-overlay-style";
  customStyle.textContent = `
    .app-shell { background: #F5F6F8 !important; padding-bottom: 86px !important; }
    .saree-home-grid { padding: 16px; }
    .saree-box {
      background: #fff;
      border-radius: 24px;
      padding: 14px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 14px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.03);
    }
    .saree-sub-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .saree-card {
      background: #fff;
      border-radius: 18px;
      padding: 16px 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-weight: 800;
      font-size: 13px;
      color: #1F2937;
      box-shadow: 0 3px 12px rgba(0,0,0,0.03);
      transition: transform 0.14s ease;
    }
    .saree-card:active { transform: scale(0.96); }

    .saree-sub-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      background: #fff;
      border-bottom: 1px solid #ECEEF2;
    }
    .saree-back-btn {
      background: #F3F4F6;
      border: none;
      padding: 7px 12px;
      border-radius: 10px;
      font-weight: 800;
      font-size: 13px;
      color: #1F2937;
      cursor: pointer;
    }
    .saree-panel {
      margin: 16px;
      padding: 16px;
      background: #fff;
      border-radius: 20px;
      border: 1px solid #ECEEF2;
      box-shadow: 0 3px 12px rgba(0,0,0,0.02);
    }
    .saree-row-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 0;
      border-bottom: 1px solid #F3F4F6;
      gap: 10px;
    }
    .saree-row-item:last-child { border-bottom: none; }
    .saree-promo-box {
      background: #FFF4EC;
      border: 1px dashed #FF7A1A;
      border-radius: 14px;
      padding: 12px;
      margin-bottom: 12px;
    }
    .saree-code-badge {
      display: inline-block;
      background: #fff;
      color: #FF7A1A;
      border: 1px solid #FFD8BF;
      padding: 4px 10px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 900;
      margin-top: 6px;
    }
    .saree-input-group { margin-bottom: 12px; }
    .saree-input-group label {
      display: block;
      font-size: 12px;
      font-weight: 800;
      color: #374151;
      margin-bottom: 5px;
    }
    .saree-input-group input {
      width: 100%;
      padding: 10px 12px;
      border: 1.5px solid #E5E7EB;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 700;
      outline: none;
    }
    .saree-input-group input:focus { border-color: #FF7A1A; }

    /* بطاقة الرحلة المقبولة وخريطة الكابتن */
    .captain-active-trip {
      margin-top: 14px;
      padding: 14px;
      border-radius: 16px;
      background: #FFF4EC;
      border: 1.5px solid #FFD8BF;
      display: none;
    }
    .trip-route-box {
      background: #FFFFFF;
      border-radius: 12px;
      padding: 10px 12px;
      border: 1px solid #F0F2F6;
      margin-bottom: 10px;
    }
    .trip-point-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 800;
      color: #1F2937;
      padding: 4px 0;
    }
    .dot-from {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #FF7A1A;
      flex-shrink: 0;
    }
    .dot-to {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      background: #1D4ED8;
      flex-shrink: 0;
    }
    #captain-map {
      width: 100%;
      height: 220px;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #E5E7EB;
      z-index: 1;
      margin-top: 8px;
    }

    .saree-bottom-nav {
      position: fixed;
      bottom: 0;
      left: 50%;
      transform: translateX(-50%);
      width: 100%;
      max-width: 480px;
      background: #fff;
      border-top: 1px solid #ECEEF2;
      display: flex;
      justify-content: space-around;
      padding: 8px 0 10px;
      z-index: 1600;
    }
    .saree-nav-btn {
      background: none;
      border: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      font-weight: 800;
      font-size: 12px;
      color: #6B7280;
      cursor: pointer;
      flex: 1;
    }
    .saree-nav-btn.active { color: #111827; }
    .saree-nav-btn.active span:first-child {
      background: #E5E7EB;
      padding: 3px 18px;
      border-radius: 999px;
    }
  `;
  document.head.appendChild(customStyle);

  function notify(msg) {
    if (typeof showToast === "function") {
      showToast(msg);
    } else {
      alert(msg);
    }
  }

  // حالة الرحلة الحالية للكابتن
  let activeTripData = {
    from: "التاجي - الشارع العام",
    to: "باب المعظم - بغداد",
    fare: "5,000 د.ع",
    customerCoords: [33.3469, 44.3821],
    dropoffCoords: [33.3405, 44.3910]
  };

  let captainMapInstance = null;
  let customerPinMarker = null;
  let dropoffPinMarker = null;
  let captainTripLine = null;

  // إخفاء الشاشات الأصلية مبدئياً لعرض الرئيسية الجديدة
  shell.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));

  // 2. إنشاء الشاشات الإضافية
  const extraViewsContainer = document.createElement("div");
  extraViewsContainer.id = "sareeExtraViews";
  extraViewsContainer.innerHTML = `
    <div id="sareeHomePatch" class="view-section active">
      <div class="saree-home-grid">
        <div class="saree-box">
          <div class="saree-card" id="patchFoodBtn">
            <span style="font-size:34px;">🍔</span>
            <span>طعام</span>
          </div>
          <div class="saree-card" id="patchTaxiBtn">
            <span style="font-size:34px;">🚖</span>
            <span>تكسي</span>
          </div>
        </div>
        <div class="saree-sub-grid">
          <div class="saree-card" id="patchLaterBtn">
            <span style="font-size:24px;">🕒</span>
            <span>ادفع بعدين</span>
          </div>
          <div class="saree-card" id="patchCaptainBtn">
            <span style="font-size:24px;">🛞</span>
            <span>سجل كابتن</span>
          </div>
          <div class="saree-card" id="patchCardsBtn">
            <span style="font-size:24px;">💳</span>
            <span>بطاقات</span>
          </div>
        </div>
      </div>
    </div>

    <div id="sareeDiscountsPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">الخصومات والعروض</strong>
        <span></span>
      </div>
      <div class="saree-panel">
        <div class="saree-promo-box">
          <strong style="font-size:14px;color:#1F2937;display:block;">خصم على رحلات بغداد</strong>
          <p style="font-size:12px;color:#6B7280;margin-top:4px;">استخدم الرمز الترويجي عند تأكيد رحلتك القادمة.</p>
          <span class="saree-code-badge">BAGHDAD20</span>
        </div>
        <div class="saree-row-item">
          <div>
            <strong style="font-size:13px;">قسيمة الترحيب الأولى</strong>
            <p style="font-size:11px;color:#6B7280;">صالحة لرحلة واحدة داخل بغداد</p>
          </div>
          <button type="button" class="primary-btn" style="width:auto;padding:8px 14px;font-size:12px;" id="copyPromoBtn">نسخ الرمز</button>
        </div>
      </div>
    </div>

    <div id="sareeAccountPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">الحساب</strong>
        <span></span>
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
        <div class="saree-row-item" id="accGoTaxiRow" style="cursor:pointer;">
          <span style="font-size:13px;font-weight:800;">🚖 حجز رحلة تكسي</span>
          <span>←</span>
        </div>
        <div class="saree-row-item" id="accGoCardsRow" style="cursor:pointer;">
          <span style="font-size:13px;font-weight:800;">💳 البطاقات والمحفظة</span>
          <span>←</span>
        </div>
        <div class="saree-row-item" id="accGoCaptainRow" style="cursor:pointer;">
          <span style="font-size:13px;font-weight:800;">🛞 وضع الكابتن والتسجيل</span>
          <span>←</span>
        </div>
      </div>
    </div>

    <div id="sareeCardsPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">البطاقات</strong>
        <span></span>
      </div>
      <div class="saree-panel">
        <div id="cardsListContainer"></div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid #ECEEF2;">
          <div class="saree-input-group">
            <label>إضافة بطاقة أو محفظة (مثال: زين كاش / ماستر كارد)</label>
            <input type="text" id="newCardLabel" placeholder="مثال: بطاقة ماستر •••• 4821" />
          </div>
          <button type="button" class="primary-btn blue" id="addCardBtn">إضافة البطاقة</button>
        </div>
      </div>
    </div>

    <div id="sareePayLaterPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">ادفع بعدين</strong>
        <span></span>
      </div>
      <div class="saree-panel" style="text-align:center;">
        <div style="font-size:38px;margin-bottom:8px;">🕒</div>
        <h3 style="font-size:16px;font-weight:900;margin-bottom:6px;">خدمة الدفع الآجل</h3>
        <p style="font-size:12px;color:#6B7280;margin-bottom:14px;">تنقل الآن وسدد قيمة الرحلة لاحقاً ضمن رصيدك المسموح.</p>
        <button type="button" class="primary-btn" id="activatePayLaterBtn">تفعيل الدفع بعدين</button>
      </div>
    </div>

    <div id="sareeCaptainRegPatch" class="view-section">
      <div class="saree-sub-header">
        <button type="button" class="saree-back-btn" data-back-home>→ رجوع</button>
        <strong style="font-size:15px;">تسجيل الكابتن</strong>
        <span></span>
      </div>
      <div class="saree-panel">
        <div class="saree-input-group">
          <label>اسم الكابتن</label>
          <input type="text" id="patchCapName" placeholder="أدخل اسم الكابتن" />
        </div>
        <div class="saree-input-group">
          <label>رقم الهاتف</label>
          <input type="tel" id="patchCapPhone" placeholder="07700000000" />
        </div>
        <div class="saree-input-group">
          <label>نوع المركبة</label>
          <input type="text" id="patchCapCar" placeholder="مثال: النترا 2022" />
        </div>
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

  // 3. إضافة قسم الرحلة المقبولة وخريطة الكابتن داخل شاشة الكابتن الأصلية (#driverView)
  const driverView = document.getElementById("driverView");
  if (driverView && !document.getElementById("captainAcceptedTripBox")) {
    const tripBox = document.createElement("div");
    tripBox.id = "captainAcceptedTripBox";
    tripBox.className = "captain-active-trip";
    tripBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong style="font-size:14px;color:#FF7A1A;">✅ الرحلة قيد التنفيذ</strong>
        <span id="acceptedTripFare" style="font-size:14px;font-weight:900;color:#1D4ED8;">5,000 د.ع</span>
      </div>
      <div class="trip-route-box">
        <div class="trip-point-row">
          <span class="dot-from"></span>
          <span>من أين: <strong id="acceptedFromText">التاجي - الشارع العام</strong></span>
        </div>
        <div class="trip-point-row">
          <span class="dot-to"></span>
          <span>إلى أين: <strong id="acceptedToText">باب المعظم - بغداد</strong></span>
        </div>
      </div>
      <div style="font-size:12px;font-weight:800;color:#374151;margin-bottom:4px;">
        📍 موقع الزبون والوجهة على خارطة الكابتن:
      </div>
      <div id="captain-map"></div>
      <button type="button" class="primary-btn blue" style="margin-top:10px;padding:10px;font-size:13px;" id="completeCaptainTripBtn">إتمام الرحلة</button>
    `;

    const driverCard = driverView.querySelector(".driver-card") || driverView;
    driverCard.appendChild(tripBox);
  }

  // رسم وتحديث خريطة الكابتن مع موقع الزبون والوجهة
  function renderCaptainMap(trip) {
    if (typeof L === "undefined") return;
    const mapContainer = document.getElementById("captain-map");
    if (!mapContainer) return;

    const custPos = trip.customerCoords || [33.3469, 44.3821];
    const dropPos = trip.dropoffCoords || [33.3405, 44.3910];

    if (!captainMapInstance) {
      captainMapInstance = L.map("captain-map", { zoomControl: false }).setView(custPos, 14);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 19
      }).addTo(captainMapInstance);
    }

    if (customerPinMarker) captainMapInstance.removeLayer(customerPinMarker);
    if (dropoffPinMarker) captainMapInstance.removeLayer(dropoffPinMarker);
    if (captainTripLine) captainMapInstance.removeLayer(captainTripLine);

    const customerIcon = L.divIcon({
      className: "",
      html: `<div style="background:#FF7A1A;color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">موقع الزبون</div>`,
      iconSize: [80, 26],
      iconAnchor: [40, 13]
    });

    const dropoffIcon = L.divIcon({
      className: "",
      html: `<div style="background:#1D4ED8;color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">الوجهة</div>`,
      iconSize: [60, 26],
      iconAnchor: [30, 13]
    });

    customerPinMarker = L.marker(custPos, { icon: customerIcon }).addTo(captainMapInstance);
    dropoffPinMarker = L.marker(dropPos, { icon: dropoffIcon }).addTo(captainMapInstance);
    captainTripLine = L.polyline([custPos, dropPos], {
      color: "#FF7A1A",
      weight: 4,
      dashArray: "6, 6"
    }).addTo(captainMapInstance);

    captainMapInstance.fitBounds(captainTripLine.getBounds(), { padding: [25, 25] });
    setTimeout(() => captainMapInstance.invalidateSize(), 200);
  }

  // قراءة بيانات الطلب من واجهة الطلبات أو الزبون عند الموافقة
  function extractTripDetails() {
    const pickupInput = document.getElementById("pickupInput");
    const dropoffInput = document.getElementById("dropoffInput");
    const fareEl = document.getElementById("fareAmount");

    const fromVal = (pickupInput && pickupInput.value.trim()) ? pickupInput.value.trim() : activeTripData.from;
    const toVal = (dropoffInput && dropoffInput.value.trim()) ? dropoffInput.value.trim() : activeTripData.to;
    const fareVal = (fareEl && fareEl.textContent.trim()) ? fareEl.textContent.trim() : activeTripData.fare;

    let custCoords = activeTripData.customerCoords;
    let dropCoords = activeTripData.dropoffCoords;

    if (typeof startLatLng !== "undefined" && Array.isArray(startLatLng)) {
      custCoords = startLatLng;
    } else if (typeof startCoords !== "undefined" && Array.isArray(startCoords)) {
      custCoords = startCoords;
    }

    if (typeof endLatLng !== "undefined" && Array.isArray(endLatLng)) {
      dropCoords = endLatLng;
    } else if (typeof endCoords !== "undefined" && Array.isArray(endCoords)) {
      dropCoords = endCoords;
    } else {
      dropCoords = [custCoords[0] - 0.008, custCoords[1] + 0.01];
    }

    activeTripData = {
      from: fromVal,
      to: toVal,
      fare: fareVal,
      customerCoords: custCoords,
      dropoffCoords: dropCoords
    };

    return activeTripData;
  }

  function showAcceptedTripInCaptain(trip) {
    const box = document.getElementById("captainAcceptedTripBox");
    if (!box) return;

    document.getElementById("acceptedFromText").textContent = trip.from;
    document.getElementById("acceptedToText").textContent = trip.to;
    document.getElementById("acceptedTripFare").textContent = trip.fare;
    box.style.display = "block";

    renderCaptainMap(trip);
  }

  // ربط أزرار قبول الرحلة داخل لوحة الكابتن
  function bindAcceptButtons() {
    if (!driverView) return;
    driverView.querySelectorAll("button").forEach(btn => {
      if (btn.textContent.includes("قبول الرحلة") && !btn.dataset.captainBound) {
        btn.dataset.captainBound = "true";
        btn.addEventListener("click", function () {
          const trip = extractTripDetails();
          showAcceptedTripInCaptain(trip);
          notify("تم قبول الرحلة • تم عرض المسار وموقع الزبون");
        });
      }
    });
  }
  bindAcceptButtons();

  const reqBox = document.getElementById("incomingRequests");
  if (reqBox) {
    const observer = new MutationObserver(bindAcceptButtons);
    observer.observe(reqBox, { childList: true, subtree: true });
  }

  const completeBtn = document.getElementById("completeCaptainTripBtn");
  if (completeBtn) {
    completeBtn.addEventListener("click", function () {
      document.getElementById("captainAcceptedTripBox").style.display = "none";
      notify("تم إتمام الرحلة بنجاح");
    });
  }

  // 4. شريط التنقل السفلي
  const bottomBar = document.createElement("nav");
  bottomBar.className = "saree-bottom-nav";
  bottomBar.id = "sareeBottomNav";
  bottomBar.innerHTML = `
    <button type="button" class="saree-nav-btn active" id="pNavHome">
      <span>🏠</span>
      <span>الرئيسية</span>
    </button>
    <button type="button" class="saree-nav-btn" id="pNavDiscounts">
      <span>🏷️</span>
      <span>الخصومات</span>
    </button>
    <button type="button" class="saree-nav-btn" id="pNavAccount">
      <span>👤</span>
      <span>الحساب</span>
    </button>
  `;
  shell.appendChild(bottomBar);

  function setBottomActive(id) {
    bottomBar.querySelectorAll(".saree-nav-btn").forEach(btn => btn.classList.remove("active"));
    const el = document.getElementById(id);
    if (el) el.classList.add("active");
  }

  function openPatchView(viewId, bottomTabId) {
    shell.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
    const target = document.getElementById(viewId);
    if (target) target.classList.add("active");

    if (bottomTabId) setBottomActive(bottomTabId);

    if (viewId === "customerView" && typeof window.map !== "undefined" && window.map) {
      setTimeout(() => window.map.invalidateSize(), 200);
    }
    if (viewId === "driverView") {
      bindAcceptButtons();
      if (captainMapInstance) {
        setTimeout(() => captainMapInstance.invalidateSize(), 200);
      }
    }
    if (viewId === "sareeAccountPatch") {
      refreshAccountInfo();
    }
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

  function openCaptainFlow() {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    if (cap) {
      const roleLabel = document.getElementById("roleLabel");
      if (roleLabel) roleLabel.textContent = "وضع الكابتن (تبديل)";
      const drvTitle = document.querySelector("#driverView h3");
      if (drvTitle) drvTitle.textContent = `لوحة الكابتن - ${cap.name} (${cap.car})`;
      openPatchView("driverView", "pNavAccount");
    } else {
      openPatchView("sareeCaptainRegPatch", "pNavAccount");
    }
  }

  shell.querySelectorAll("[data-back-home]").forEach(btn => {
    btn.addEventListener("click", () => openPatchView("sareeHomePatch", "pNavHome"));
  });

  document.getElementById("patchTaxiBtn").addEventListener("click", () => {
    openPatchView("customerView", "pNavHome");
  });
  document.getElementById("patchFoodBtn").addEventListener("click", () => {
    notify("قسم الطعام قيد التفعيل في تطبيق تكسي سريع");
  });
  document.getElementById("patchLaterBtn").addEventListener("click", () => {
    openPatchView("sareePayLaterPatch", "pNavHome");
  });
  document.getElementById("patchCaptainBtn").addEventListener("click", openCaptainFlow);
  document.getElementById("patchCardsBtn").addEventListener("click", () => {
    openPatchView("sareeCardsPatch", "pNavHome");
  });

  document.getElementById("pNavHome").addEventListener("click", () => {
    openPatchView("sareeHomePatch", "pNavHome");
  });
  document.getElementById("pNavDiscounts").addEventListener("click", () => {
    openPatchView("sareeDiscountsPatch", "pNavDiscounts");
  });
  document.getElementById("pNavAccount").addEventListener("click", () => {
    openPatchView("sareeAccountPatch", "pNavAccount");
  });

  document.getElementById("accGoTaxiRow").addEventListener("click", () => {
    openPatchView("customerView", "pNavHome");
  });
  document.getElementById("accGoCardsRow").addEventListener("click", () => {
    openPatchView("sareeCardsPatch", "pNavAccount");
  });
  document.getElementById("accGoCaptainRow").addEventListener("click", openCaptainFlow);

  document.getElementById("copyPromoBtn").addEventListener("click", () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText("BAGHDAD20").catch(() => {});
    }
    notify("تم نسخ رمز الخصم BAGHDAD20");
  });

  const cardsListEl = document.getElementById("cardsListContainer");
  function renderSavedCards() {
    const saved = JSON.parse(localStorage.getItem("saree_saved_cards") || "[]");
    let html = `
      <div class="saree-row-item">
        <div>
          <strong style="font-size:13px;">💵 الدفع النقدي المباشر</strong>
          <p style="font-size:11px;color:#16A34A;font-weight:700;">الطريقة الافتراضية المفعلة</p>
        </div>
        <span style="font-size:12px;font-weight:800;color:#16A34A;">نشط</span>
      </div>
    `;
    saved.forEach(title => {
      html += `
        <div class="saree-row-item">
          <strong style="font-size:13px;">💳 ${title}</strong>
          <span style="font-size:12px;font-weight:800;color:#1D4ED8;">مضافة</span>
        </div>
      `;
    });
    cardsListEl.innerHTML = html;
  }
  renderSavedCards();

  document.getElementById("addCardBtn").addEventListener("click", () => {
    const inp = document.getElementById("newCardLabel");
    const val = inp.value.trim();
    if (!val) {
      notify("أدخل اسم أو رقم البطاقة أولاً");
      return;
    }
    const saved = JSON.parse(localStorage.getItem("saree_saved_cards") || "[]");
    saved.push(val);
    localStorage.setItem("saree_saved_cards", JSON.stringify(saved));
    inp.value = "";
    renderSavedCards();
    notify("تمت إضافة البطاقة بنجاح");
  });

  document.getElementById("activatePayLaterBtn").addEventListener("click", () => {
    notify("تم تفعيل خدمة ادفع بعدين بنجاح");
  });

  document.getElementById("saveCapBtn").addEventListener("click", () => {
    const name = document.getElementById("patchCapName").value.trim();
    const phone = document.getElementById("patchCapPhone").value.trim();
    const car = document.getElementById("patchCapCar").value.trim();
    if (!name || !phone || !car) {
      notify("يرجى إكمال حقول الكابتن");
      return;
    }
    localStorage.setItem("saree_cap_data", JSON.stringify({ name, phone, car }));
    notify("تم حفظ بيانات الكابتن بنجاح");
    openCaptainFlow();
  });
});
