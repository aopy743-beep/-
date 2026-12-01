window.addEventListener("load", function () {
  const App = window.SareeApp;
  if (!App) return;

  let isOnline = false;
  let capBalance = 0;
  let capMap = null;
  let ordersLayer = null;
  let unsubOrders = null;
  let unsubWallet = null;
  let activeTrip = null;

  // 1. حقن تنسيقات وضع الكابتن
  const st = document.createElement("style");
  st.textContent = `
    #capFullMap { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }
    .c-top-bar {
      position: absolute; top: 14px; left: 14px; right: 14px; z-index: 500;
      display: flex; justify-content: space-between; align-items: flex-start; pointer-events: none;
    }
    .c-sq-btn {
      pointer-events: auto; width: 44px; height: 44px; border-radius: 12px; background: #fff;
      border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 18px; font-weight: 900; cursor: pointer;
    }
    .c-bal-card {
      pointer-events: auto; background: #fff; border-radius: 16px; padding: 10px 14px;
      box-shadow: 0 6px 18px rgba(0,0,0,.15); min-width: 190px; text-align: center;
    }
    .c-bal-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; font-weight: 900; font-size: 14px; }
    .c-bal-exp { display: none; margin-top: 10px; padding-top: 10px; border-top: 1px solid #F3F4F6; }
    .c-bal-exp.open { display: block; }
    .c-prog { height: 8px; background: #E5E7EB; border-radius: 99px; overflow: hidden; margin: 6px 0; }
    .c-prog-fill { height: 100%; background: #10B981; width: 75%; }
    .c-float-pills {
      position: absolute; left: 14px; right: 14px; bottom: 135px; z-index: 500;
      display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none;
    }
    .c-pill {
      pointer-events: auto; background: #fff; border: none; border-radius: 12px; padding: 9px 12px;
      font-size: 12px; font-weight: 800; color: #1F2937; box-shadow: 0 4px 12px rgba(0,0,0,.12);
      display: flex; align-items: center; gap: 6px; cursor: pointer; margin-top: 8px;
    }
    .c-go-banner {
      position: absolute; left: 50%; transform: translateX(-50%); bottom: 82px; z-index: 510;
      background: #1D4ED8; color: #fff; border: none; border-radius: 12px; padding: 9px 18px;
      font-size: 13px; font-weight: 800; box-shadow: 0 4px 14px rgba(29,78,216,.35); white-space: nowrap; cursor: pointer;
    }
    .c-go-banner.online { background: #059669; }
    .c-nav {
      position: absolute; left: 0; right: 0; bottom: 0; height: 68px; background: #fff; z-index: 520;
      display: flex; justify-content: space-around; align-items: center; border-top: 1px solid #E5E7EB; padding: 0 6px;
    }
    .c-nitem {
      background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 3px;
      font-size: 11px; font-weight: 800; color: #6B7280; cursor: pointer; flex: 1;
    }
    .c-nitem.active { color: #1D4ED8; }
    .c-power-btn {
      width: 54px; height: 54px; border-radius: 50%; background: #1D4ED8; color: #fff; border: 4px solid #fff;
      box-shadow: 0 4px 14px rgba(29,78,216,.4); font-size: 22px; display: flex; align-items: center; justify-content: center;
      margin-top: -22px; cursor: pointer;
    }
    .c-power-btn.online { background: #10B981; }
    .c-req-sheet {
      position: absolute; left: 12px; right: 12px; bottom: 76px; z-index: 650; background: #fff;
      border-radius: 20px; padding: 16px; box-shadow: 0 8px 28px rgba(0,0,0,.22); border: 2px solid #1D4ED8; display: none;
    }
    .c-req-sheet.open { display: block; }
    .c-drawer-bg { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 3600; display: none; }
    .c-drawer-bg.open { display: flex; }
    .c-drawer { width: 84%; max-width: 340px; background: #18191C; color: #fff; height: 100%; padding: 20px 16px; display: flex; flex-direction: column; margin-left: auto; }
    .c-ditem { display: flex; align-items: center; justify-content: space-between; padding: 15px 6px; border-bottom: 1px solid #27292E; font-size: 14px; font-weight: 700; cursor: pointer; }
    .c-fin-modal { position: fixed; inset: 0; background: #141518; color: #fff; z-index: 3700; display: none; flex-direction: column; overflow-y: auto; }
    .c-fin-modal.open { display: flex; }
    .c-tx-row { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid #24262B; }
    .c-badge-in { background: #10B981; color: #052E16; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
    .c-badge-out { background: #374151; color: #E5E7EB; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
  `;
  document.head.appendChild(st);

  // 2. بناء شاشة وضع الكابتن المتكاملة
  const capView = document.createElement("div");
  capView.id = "sareeCaptainScreen";
  capView.className = "saree-overlay-screen";
  capView.innerHTML = `
    <div id="capFullMap"></div>
    <div class="c-top-bar">
      <button type="button" class="c-sq-btn" id="cStatBtn" title="الأرباح">📊</button>
      <div class="c-bal-card">
        <div class="c-bal-row" id="cToggleBal">
          <span style="color:#6B7280;font-size:12px">الرصيد:</span>
          <span id="cTopBalVal" style="color:#059669">0 دينار</span>
          <span style="font-size:11px">⌄</span>
        </div>
        <div class="c-bal-exp" id="cBalExp">
          <div class="c-prog"><div class="c-prog-fill"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#6B7280;margin-bottom:8px"><span>الحد الأدنى -10,000</span><span>متاح للسحب</span></div>
          <button type="button" id="cTopUpBtn" style="width:100%;background:#EEF2FF;color:#1D4ED8;border:none;padding:8px;border-radius:10px;font-weight:900;font-size:13px;cursor:pointer">زيادة الحساب</button>
        </div>
      </div>
      <button type="button" class="c-sq-btn" id="cOpenMenuBtn" title="القائمة">☰</button>
    </div>

    <div class="c-float-pills">
      <div><button type="button" class="c-pill" id="cDestFilterBtn">⭐ اختيار نقطة الوصول</button></div>
      <div style="display:flex;flex-direction:column;align-items:flex-end">
        <button type="button" class="c-pill" id="cIntercityBtn">🛣️ بين المحافظات</button>
        <button type="button" class="c-pill" id="cTripSettingsBtn">⚙️ إعدادات الرحلة</button>
      </div>
    </div>

    <button type="button" class="c-go-banner" id="cGoBannerBtn">اضغط هنا للتفعيل واستلام الطلبات</button>

    <div class="c-req-sheet" id="cReqSheet">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <strong style="font-size:15px;color:#1D4ED8" id="cReqTitle">🔔 طلب رحلة جديد</strong>
        <strong style="font-size:16px;color:#059669" id="cReqFare">2,500 دينار</strong>
      </div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:4px" id="cReqFrom">🟠 من: بغداد</div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:12px" id="cReqTo">🔵 إلى: بغداد</div>
      <div style="display:flex;gap:8px" id="cReqActions">
        <button type="button" id="cAcceptBtn" style="flex:2;background:#1D4ED8;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">قبول الرحلة ✓</button>
        <button type="button" id="cSkipBtn" style="flex:1;background:#F3F4F6;color:#374151;border:none;padding:12px;border-radius:12px;font-weight:800;cursor:pointer">تخطي</button>
      </div>
    </div>

    <div class="c-nav">
      <button type="button" class="c-nitem active" id="cNavHome"><span>🏠</span><span>المنزل</span></button>
      <button type="button" class="c-nitem" id="cNavMsgs"><span>💬</span><span>الرسائل</span></button>
      <button type="button" class="c-power-btn" id="cPowerBtn" title="تفعيل/إيقاف">⏻</button>
      <button type="button" class="c-nitem" id="cNavBonus"><span>📊</span><span>الحوافز</span></button>
      <button type="button" class="c-nitem" id="cNavSupport"><span>🎧</span><span>الدعم</span></button>
    </div>

    <div class="c-drawer-bg" id="cDrawerBg">
      <div class="c-drawer">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
          <button type="button" id="cCloseDrawer" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer">✕</button>
          <div style="display:flex;align-items:center;gap:12px;text-align:right">
            <div><strong style="display:block;font-size:15px" id="cProfName">كابتن سريع</strong><span style="font-size:12px;color:#9CA3AF" id="cProfPhone">+9647700000000</span></div>
            <div style="width:46px;height:46px;border-radius:50%;background:#374151;display:flex;align-items:center;justify-content:center;font-size:22px">👤</div>
          </div>
        </div>
        <div class="c-ditem" id="cMenuHistory"><span>‹</span><span>تاريخ الرحلات 🕒</span></div>
        <div class="c-ditem" id="cMenuEarnings"><span>‹</span><span>المستحقات والأرباح 📈</span></div>
        <div class="c-ditem" id="cMenuSettings"><span>‹</span><span>إعدادات التطبيق ⚙️</span></div>
        <div class="c-ditem" id="cMenuCustomer"><span>‹</span><span>العودة إلى وضع الزبون 🚖</span></div>
        <div style="margin-top:auto;text-align:center;font-size:11px;color:#6B7280">سريع كابتن • إصدار 3.5.0</div>
      </div>
    </div>

    <div class="c-fin-modal" id="cFinModal">
      <div style="padding:16px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #24262B">
        <button type="button" id="cCloseFin" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer">✕</button>
        <span style="background:#27292E;padding:4px 12px;border-radius:99px;font-size:12px;font-weight:800">رصيدك</span>
        <span></span>
      </div>
      <div style="padding:20px 16px;display:flex;justify-content:space-between;align-items:center">
        <button type="button" id="cFinRechargeBtn" style="width:42px;height:42px;border-radius:12px;background:#2563EB;color:#fff;border:none;font-size:22px;font-weight:900;cursor:pointer">+</button>
        <strong style="font-size:28px;font-weight:900" id="cFinMainBal">0 دينار</strong>
      </div>
      <div style="padding:10px 16px;background:#1C1E22;display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#9CA3AF">
        <span id="cFinWithdrawable">0 دينار</span>
        <span>الرصيد المتاح للسحب:</span>
      </div>
      <div style="padding:14px 16px 8px;font-size:15px;font-weight:900;text-align:right">قائمة العمليات المالية</div>
      <div id="cTxList"></div>
    </div>
  `;
  document.body.appendChild(capView);

  function initCapMap() {
    if (capMap || typeof L === "undefined") return;
    const center = new Array(App.BAGHDAD_LAT, App.BAGHDAD_LNG);
    capMap = L.map("capFullMap", { zoomControl: false }).setView(center, 15);
    L.tileLayer("https://{s}{z}/{x}/{y}{r}.png", { maxZoom: 19 }).addTo(capMap);
    ordersLayer = L.layerGroup().addTo(capMap);
    L.marker(center, {
      icon: L.divIcon({ className: "", html: '<div style="font-size:28px">🚘</div>', iconSize: new Array(32, 32), iconAnchor: new Array(16, 16) })
    }).addTo(capMap);
  }

  function loadCaptainProfile() {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    if (cap) {
      document.getElementById("cProfName").textContent = cap.name || "كابتن سريع";
      document.getElementById("cProfPhone").textContent = cap.phone || "";
    }
    return cap;
  }

  App.openCaptainScreen = function () {
    loadCaptainProfile();
    App.openOverlay("sareeCaptainScreen");
    initCapMap();
    setTimeout(() => capMap && capMap.invalidateSize(), 150);
    syncCaptainWallet();
  };

  document.addEventListener("click", function (e) {
    if (e.target.closest("#saveCapBtn")) {
      setTimeout(App.openCaptainScreen, 250);
    }
  }, true);

  document.getElementById("cToggleBal").onclick = () => document.getElementById("cBalExp").classList.toggle("open");

  function toggleOnline() {
    isOnline = !isOnline;
    document.getElementById("cPowerBtn").classList.toggle("online", isOnline);
    const ban = document.getElementById("cGoBannerBtn");
    ban.classList.toggle("online", isOnline);
    ban.textContent = isOnline ? "أنت متصل الآن • جاري البحث عن طلبات 📡" : "اضغط هنا للتفعيل واستلام الطلبات";
    if (isOnline) {
      App.toast("تم تفعيل وضع العمل واستقبال الطلبات ✓");
      listenRides();
    } else {
      App.toast("تم إيقاف استقبال الطلبات");
      if (unsubOrders) unsubOrders();
      if (ordersLayer) ordersLayer.clearLayers();
      document.getElementById("cReqSheet").classList.remove("open");
    }
  }
  document.getElementById("cPowerBtn").onclick = toggleOnline;
  document.getElementById("cGoBannerBtn").onclick = toggleOnline;

  function listenRides() {
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    if (unsubOrders) unsubOrders();
    unsubOrders = firebase.firestore().collection("طلبات_الركوب").where("status", "==", "pending").onSnapshot(snap => {
      if (!isOnline || activeTrip) return;
      if (ordersLayer) ordersLayer.clearLayers();
      const list = new Array();
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b["مستعجل"] ? 1 : 0) - (a["مستعجل"] ? 1 : 0));
      list.forEach(o => {
        const pt = o["إحداثيات العميل"];
        if (ordersLayer && Array.isArray(pt) && pt.length === 2) {
          L.circleMarker(pt, { radius: 9, color: "#FF6B00", fillColor: "#FF6B00", fillOpacity: 0.9 }).addTo(ordersLayer);
        }
      });
      if (list.length > 0) showOrder(list.at(0));
      else document.getElementById("cReqSheet").classList.remove("open");
    });
  }

  function showOrder(order) {
    const sheet = document.getElementById("cReqSheet");
    document.getElementById("cReqTitle").textContent = "🔔 طلب (" + (order["فئة الرحلة"] || "سوبر") + ")" + (order["مستعجل"] ? " ⚡ مستعجل" : "");
    document.getElementById("cReqFare").textContent = App.fmtDinar(order["رقم الأجرة"]);
    document.getElementById("cReqFrom").textContent = "🟠 من: " + order["من"];
    document.getElementById("cReqTo").textContent = "🔵 إلى: " + order["إلى"];
    sheet.classList.add("open");

    document.getElementById("cAcceptBtn").onclick = async () => {
      const cap = loadCaptainProfile() || { name: "كابتن سريع", phone: "07700000000", car: "مركبة سريع" };
      const capId = "cap_" + String(cap.phone).replace(/[^\d]/g, "");
      await firebase.firestore().collection("طلبات_الركوب").doc(order.id).update({
        "الحالة": "مقبول", status: "accepted", "المرحلة": "accepted",
        captainId: capId, captainName: cap.name, captainPhone: cap.phone, captainCar: cap.car
      });
      activeTrip = order;
      App.toast("تم قبول الرحلة ✓");
      const act = document.getElementById("cReqActions");
      document.getElementById("cReqTitle").textContent = "🚖 الرحلة الجارية الآن";
      act.innerHTML = '<button type="button" id="cDoneTrip" style="width:100%;background:#059669;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">إنهاء الرحلة واستلام ' + App.fmtDinar(order["رقم الأجرة"]) + ' ✅</button>';
      document.getElementById("cDoneTrip").onclick = async () => {
        const fare = Number(order["رقم الأجرة"] || 0);
        await firebase.firestore().collection("طلبات_الركوب").doc(order.id).update({ "الحالة": "مكتمل", status: "completed", "المرحلة": "completed" });
        await firebase.firestore().collection("wallets").doc(capId).set({ balance: firebase.firestore.FieldValue.increment(fare) }, { merge: true });
        await firebase.firestore().collection("captain_transactions").add({ capId, type: "in", amount: fare, note: "أجرة رحلة #" + order.id.slice(0, 6), date: new Date().toLocaleString("ar-IQ"), ts: Date.now() });
        activeTrip = null;
        sheet.classList.remove("open");
        act.innerHTML = '<button type="button" id="cAcceptBtn" style="flex:2;background:#1D4ED8;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">قبول الرحلة ✓</button><button type="button" id="cSkipBtn" style="flex:1;background:#F3F4F6;color:#374151;border:none;padding:12px;border-radius:12px;font-weight:800;cursor:pointer">تخطي</button>';
        App.toast("تم إتمام الرحلة وإضافة الأجرة لحسابك ✓");
      };
    };
    document.getElementById("cSkipBtn").onclick = () => sheet.classList.remove("open");
  }

  function syncCaptainWallet() {
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    const cap = loadCaptainProfile() || { phone: "07700000000" };
    const capId = "cap_" + String(cap.phone).replace(/[^\d]/g, "");
    if (unsubWallet) unsubWallet();
    unsubWallet = firebase.firestore().collection("wallets").doc(capId).onSnapshot(doc => {
      capBalance = doc.exists ? Number(doc.data().balance || 0) : 0;
      const topEl = document.getElementById("cTopBalVal");
      topEl.textContent = App.fmtDinar(capBalance);
      topEl.style.color = capBalance < 0 ? "#DC2626" : "#059669";
      document.getElementById("cFinMainBal").textContent = App.fmtDinar(capBalance);
      document.getElementById("cFinWithdrawable").textContent = App.fmtDinar(Math.max(0, capBalance));
    });
  }

  async function openFinHistory() {
    document.getElementById("cDrawerBg").classList.remove("open");
    document.getElementById("cFinModal").classList.add("open");
    const listEl = document.getElementById("cTxList");
    listEl.innerHTML = '<p style="padding:16px;color:#9CA3AF;font-size:13px">جاري تحميل العمليات المالية...</p>';
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    const cap = loadCaptainProfile() || { phone: "07700000000" };
    const capId = "cap_" + String(cap.phone).replace(/[^\d]/g, "");
    const snap = await firebase.firestore().collection("captain_transactions").where("capId", "==", capId).get();
    const rows = new Array();
    snap.forEach(d => rows.push(d.data()));
    rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    listEl.innerHTML = rows.length ? rows.map(r =>
      '<div class="c-tx-row"><span style="font-size:12px;color:#9CA3AF">' + (r.date || "") + '</span><div style="text-align:right"><div><strong style="font-size:14px">' + App.fmtDinar(r.amount) + '</strong> <span class="' + (r.type === "in" ? "c-badge-in" : "c-badge-out") + '">' + (r.type === "in" ? "تزويد" : "سحب") + '</span></div><div style="font-size:11px;color:#9CA3AF;margin-top:3px">' + (r.note || "") + '</div></div></div>'
    ).join("") : '<p style="padding:20px;text-align:center;color:#9CA3AF;font-size:13px">لا توجد عمليات مالية مسجلة حتى الآن</p>';
  }

  document.getElementById("cOpenMenuBtn").onclick = () => document.getElementById("cDrawerBg").classList.add("open");
  document.getElementById("cCloseDrawer").onclick = () => document.getElementById("cDrawerBg").classList.remove("open");
  document.getElementById("cMenuEarnings").onclick = openFinHistory;
  document.getElementById("cMenuHistory").onclick = openFinHistory;
  document.getElementById("cStatBtn").onclick = openFinHistory;
  document.getElementById("cNavBonus").onclick = openFinHistory;
  document.getElementById("cCloseFin").onclick = () => document.getElementById("cFinModal").classList.remove("open");
  document.getElementById("cTopUpBtn").onclick = () => {
    if (typeof App.openAccountScreen === "function") App.openAccountScreen("cards");
    else { App.closeAllOverlays(); document.getElementById("patchCardsBtn")?.click(); }
  };
  document.getElementById("cFinRechargeBtn").onclick = () => {
    document.getElementById("cFinModal").classList.remove("open");
    if (typeof App.openAccountScreen === "function") App.openAccountScreen("cards");
    else { App.closeAllOverlays(); document.getElementById("patchCardsBtn")?.click(); }
  };
  document.getElementById("cMenuCustomer").onclick = () => {
    document.getElementById("cDrawerBg").classList.remove("open");
    App.closeAllOverlays();
  };
  document.getElementById("cIntercityBtn").onclick = () => App.toast("تم تفعيل استقبال طلبات بين المحافظات ✓");
  document.getElementById("cDestFilterBtn").onclick = () => App.toast("فلتر نقطة الوصول المفضلة مفعّل ✓");
  document.getElementById("cTripSettingsBtn").onclick = () => App.toast("إعدادات الرحلة: استقبال جميع الفئات (توفير، سوبر، بلس)");
  document.getElementById("cNavMsgs").onclick = () => App.toast("لا توجد رسائل جديدة");
  document.getElementById("cNavSupport").onclick = () => App.toast("دعم كباتن سريع متاح على مدار الساعة");
});
