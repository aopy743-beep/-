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

  // 1. حقن تنسيقات شاشة الزبون
  const st = document.createElement("style");
  st.textContent = `
    .saree-overlay-screen {
      position: fixed; inset: 0; max-width: 480px; margin: 0 auto;
      background: #F5F6F8; z-index: 2200; display: none; flex-direction: column; overflow: hidden;
    }
    .saree-overlay-screen.active { display: flex; }
    #sareeMapDiv { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }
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
    .s-box { background: #F3F4F6; border-radius: 14px; padding: 11px 14px; display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
    .s-box input { border: none; background: transparent; width: 100%; font-size: 14px; font-weight: 700; outline: none; color: #111827; }
    .s-dot-o { width: 12px; height: 12px; border-radius: 50%; border: 3px solid #FF6B00; flex-shrink: 0; }
    .s-dot-b { width: 12px; height: 12px; border-radius: 3px; border: 3px solid #0D25E8; flex-shrink: 0; }
    .s-btn { width: 100%; background: #0D25E8; color: #fff; border: none; border-radius: 14px; padding: 14px; font-size: 15px; font-weight: 800; cursor: pointer; }
    .s-obtn { width: 100%; background: #fff; color: #0D25E8; border: 1.5px solid #0D25E8; border-radius: 14px; padding: 12px; font-size: 14px; font-weight: 800; cursor: pointer; }
    .s-gbtn { width: 100%; background: #fff; color: #111827; border: 1.5px solid #D1D5DB; border-radius: 14px; padding: 12px; font-size: 14px; font-weight: 800; cursor: pointer; }
    .s-item { display: flex; align-items: center; justify-content: space-between; padding: 11px 4px; border-bottom: 1px solid #F3F4F6; cursor: pointer; }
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
        <div class="s-box"><span class="s-dot-b"></span><input id="sDropoffInp" placeholder="إلى أين؟ اكتب اسم المكان..."/><span>🔍</span></div>
        <div id="sSugList">
          <div class="s-item" data-n="شارع الاعظمية، ابي فراس الحمداني" data-lat="33.3718" data-lng="44.3615"><div><strong style="font-size:13px;display:block">شارع الاعظمية، ابي فراس الحمداني</strong><span style="font-size:11px;color:#6B7280">بغداد، الاعظمية</span></div><span>🕒</span></div>
          <div class="s-item" data-n="بغداد، صليخ" data-lat="33.3852" data-lng="44.3741"><div><strong style="font-size:13px;display:block">بغداد، صليخ</strong><span style="font-size:11px;color:#6B7280">بغداد، صليخ</span></div><span>🕒</span></div>
          <div class="s-item" data-n="بغداد، المنصور - شارع 14 رمضان" data-lat="33.3145" data-lng="44.3418"><div><strong style="font-size:13px;display:block">بغداد، المنصور - شارع 14 رمضان</strong><span style="font-size:11px;color:#6B7280">بغداد، الكرخ</span></div><span>📍</span></div>
        </div>
        <div class="s-item" id="sPickByPin" style="border:none"><strong style="font-size:13px;color:#0D25E8">📍 تحديد الوجهة على الخريطة بالدبوس</strong><span style="color:#0D25E8;font-weight:900">+</span></div>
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

  function initMap() {
    if (sMap || typeof L === "undefined") return;
    sMap = L.map("sareeMapDiv", { zoomControl: false }).setView(new Array(pickupLat, pickupLng), 15);
    L.tileLayer("https://{s}{z}/{x}/{y}{r}.png", { maxZoom: 19 }).addTo(sMap);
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

  function revGeo(lat, lng, cb) {
    clearTimeout(geoTimer);
    geoTimer = setTimeout(async () => {
      try {
        const r = await fetch("https://openstreetmap.org" + lat + "&lon=" + lng + "&accept-language=ar");
        const d = await r.json();
        const road = (d && d.address && (d.address.road || d.address.suburb)) || "طريق بغداد";
        cb("بغداد، " + road);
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
    setTimeout(() => { progMove = false; }, 350);
  }

  function setStep(s) {
    step = s;
    new Array("sStepPickup", "sStepDropoff", "sStepPin", "sStepTiers", "sStepSearch").forEach(id => document.getElementById(id).style.display = "none");
    const pin = document.getElementById("sCenterPin"), head = document.getElementById("sPinHead"), gps = document.getElementById("sGpsBtn");
    if (s === "pickup") {
      new Array(pMarker, dMarker, rLine, pulseMarker).forEach(l => l && sMap && sMap.removeLayer(l));
      document.getElementById("sStepPickup").style.display = "block"; pin.style.display = "flex"; head.className = "s-pin-o"; gps.style.display = "block";
    } else if (s === "dropoff") {
      document.getElementById("sStepDropoff").style.display = "block"; pin.style.display = "none"; gps.style.display = "none";
    } else if (s === "pin") {
      document.getElementById("sStepPin").style.display = "block"; pin.style.display = "flex"; head.className = "s-pin-b"; gps.style.display = "block";
    } else if (s === "tiers") {
      document.getElementById("sStepTiers").style.display = "block"; pin.style.display = "none"; gps.style.display = "none"; calcFares(); drawRoute(false);
    } else if (s === "searching") {
      document.getElementById("sStepSearch").style.display = "block"; pin.style.display = "none"; gps.style.display = "none"; drawRoute(true);
    }
  }

  App.openCustomerTaxi = function () {
    App.openOverlay("sareeCustomerScreen");
    initMap();
    setTimeout(() => sMap && sMap.invalidateSize(), 150);
    setStep("pickup");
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

  document.getElementById("sDropoffInp").oninput = (e) => {
    const q = e.target.value.trim(); clearTimeout(sugTimer); if (q.length < 2) return;
    sugTimer = setTimeout(async () => {
      try {
        const r = await fetch("https://openstreetmap.org" + encodeURIComponent(q + " بغداد") + "&accept-language=ar");
        const arr = await r.json();
        if (arr && arr.length) {
          document.getElementById("sSugList").innerHTML = arr.map(x => {
            const t = x.display_name.split("،").at(0);
            return '<div class="s-item" data-n="' + t + '" data-lat="' + x.lat + '" data-lng="' + x.lon + '"><div><strong style="font-size:13px;display:block">' + t + '</strong><span style="font-size:11px;color:#6B7280">' + x.display_name.slice(0, 50) + '</span></div><span>📍</span></div>';
          }).join("");
        }
      } catch (_) {}
    }, 400);
  };

  document.getElementById("sSugList").onclick = (e) => {
    const it = e.target.closest(".s-item"); if (!it) return;
    dropoffAddr = it.dataset.n; dropoffLat = Number(it.dataset.lat); dropoffLng = Number(it.dataset.lng); setStep("tiers");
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

  document.getElementById("sOrderBtn").onclick = async () => {
    const names = { super: "سوبر", saver: "توفير", plus: "بلس" }, fare = prices[tier]; isRush = false;
    document.getElementById("sSearchTitle").textContent = "البحث عن أقرب سائق " + names[tier];
    document.getElementById("sSumFrom").textContent = pickupAddr; document.getElementById("sSumTo").textContent = dropoffAddr;
    document.getElementById("sSumFare").textContent = App.fmtDinar(fare); document.getElementById("sRushTag").style.display = "none";
    const rBtn = document.getElementById("sRushBtn"); rBtn.disabled = false; rBtn.textContent = "انا مستعجل كثيرا (+" + RUSH_EXTRA + " دينار)";
    setStep("searching");
    if (typeof firebase !== "undefined" && firebase.apps.length) {
      const ref = await firebase.firestore().collection("طلبات_الركوب").add({
        "معرف العميل": localStorage.getItem("saree_user_uid") || "usr_saree",
        "من": pickupAddr, "إلى": dropoffAddr, "فئة الرحلة": names[tier],
        "رقم الأجرة": fare, fareText: fare.toLocaleString("en-US") + " د.ع",
        "مستعجل": false, "طريقة الدفع": payMethod === "wallet" ? "المحفظة" : "نقداً",
        "خيارات الرحلة": rideOpts, "الحالة": "معلق", status: "pending", "المرحلة": "pending",
        "إحداثيات العميل": new Array(pickupLat, pickupLng), "إحداثيات نقطة الإسقاط": new Array(dropoffLat, dropoffLng),
        "تم إنشاؤه في": new Date().toLocaleString("ar-IQ"), "الطابع الزمني": Date.now()
      });
      activeRideId = ref.id;
    }
    App.toast("جاري البحث عن أقرب سائق سريع...");
  };

  document.getElementById("sRushBtn").onclick = async function () {
    if (isRush) return; isRush = true; const newFare = prices[tier] + RUSH_EXTRA; prices[tier] = newFare;
    document.getElementById("sSumFare").textContent = App.fmtDinar(newFare); document.getElementById("sRushTag").style.display = "inline-block";
    this.textContent = "تمت إضافة أولوية الاستعجال (+" + RUSH_EXTRA + " دينار) ⚡"; this.disabled = true;
    if (activeRideId && typeof firebase !== "undefined" && firebase.apps.length) {
      await firebase.firestore().collection("طلبات_الركوب").doc(activeRideId).update({
        "رقم الأجرة": newFare, fareText: newFare.toLocaleString("en-US") + " د.ع", "مستعجل": true
      }).catch(() => {});
    }
    App.toast("تمت إضافة مبلغ الاستعجال ⚡");
  };

  document.getElementById("sCancelBtn").onclick = async () => {
    if (activeRideId && typeof firebase !== "undefined" && firebase.apps.length) {
      await firebase.firestore().collection("طلبات_الركوب").doc(activeRideId).update({
        "الحالة": "ملغي", status: "cancelled", "المرحلة": "cancelled"
      }).catch(() => {});
    }
    activeRideId = null; setStep("pickup"); App.toast("تم إلغاء الطلب");
  };

  document.getElementById("sBackBtn").onclick = () => {
    if (step === "dropoff") setStep("pickup");
    else if (step === "pin" || step === "tiers") setStep("dropoff");
    else App.closeAllOverlays();
  };

  document.getElementById("sAccBtn").onclick = () => {
    if (typeof App.openAccountScreen === "function") App.openAccountScreen();
    else { App.closeAllOverlays(); document.getElementById("pNavAccount")?.click(); }
  };
});
