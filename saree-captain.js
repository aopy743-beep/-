window.addEventListener("load", function () {
  const App = window.SareeApp || {
    BAGHDAD_LAT: 33.3152,
    BAGHDAD_LNG: 44.3661,
    toast: (m) => (typeof showToast === "function" ? showToast(m) : alert(m)),
    fmtDinar: (n) => Number(n || 0).toLocaleString("en-US") + " دينار",
    openOverlay: (id) => {
      document.querySelectorAll(".saree-overlay-screen").forEach(el => el.classList.remove("active"));
      document.getElementById(id)?.classList.add("active");
    },
    closeAllOverlays: () => {
      document.querySelectorAll(".saree-overlay-screen").forEach(el => el.classList.remove("active"));
    }
  };

  let isOnline = false;
  let capBalance = 0;
  let capMap = null;
  let ordersLayer = null;
  let unsubOrders = null;
  let unsubWallet = null;
  let activeTrip = null;

  // 1. حقن التنسيقات الدقيقة المطابقة للصور الثلاث
  const st = document.createElement("style");
  st.textContent = `
    #sareeCaptainScreen {
      position: fixed !important; inset: 0 !important; max-width: 480px; margin: 0 auto;
      background: #E5E7EB; z-index: 9500 !important; display: none; flex-direction: column; overflow: hidden;
    }
    #sareeCaptainScreen.active { display: flex !important; }
    #capFullMap { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }

    /* الشريط العلوي: القائمة + بطاقة الرصيد + زر الإحصائيات والتقييم */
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
    .c-rating-pill {
      background: #fff; border-radius: 8px; padding: 2px 10px; font-size: 11px; font-weight: 900;
      color: #1F2937; box-shadow: 0 2px 8px rgba(0,0,0,.12);
    }
    .c-bal-card {
      pointer-events: auto; background: #fff; border-radius: 16px; padding: 10px 14px;
      box-shadow: 0 6px 18px rgba(0,0,0,.15); min-width: 205px; text-align: center;
    }
    .c-bal-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; font-weight: 900; font-size: 15px; }
    .c-bal-exp { display: none; margin-top: 10px; padding-top: 8px; border-top: 1px solid #F3F4F6; }
    .c-bal-exp.open { display: block; }
    .c-slider-wrap { position: relative; margin: 18px 0 6px; }
    .c-prog { height: 7px; background: #E5E7EB; border-radius: 99px; overflow: hidden; }
    .c-prog-fill { height: 100%; background: #10B981; width: 70%; transition: all .25s; }
    .c-prog-fill.neg { background: #DC2626; width: 35%; }
    .c-bal-bubble {
      position: absolute; top: -22px; right: 22%; background: #059669; color: #fff;
      font-size: 10px; font-weight: 900; padding: 2px 7px; border-radius: 99px;
    }
    .c-bal-bubble.neg { background: #DC2626; }

    /* الأزرار العائمة فوق الشريط السفلي (الصورة 1) */
    .c-gps-btn {
      position: absolute; left: 14px; bottom: 132px; z-index: 500; width: 42px; height: 42px;
      border-radius: 50%; background: #fff; border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15);
      font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .c-float-pills {
      position: absolute; left: 14px; right: 14px; bottom: 80px; z-index: 500;
      display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none;
    }
    .c-pill {
      pointer-events: auto; background: #fff; border: none; border-radius: 12px; padding: 10px 14px;
      font-size: 12px; font-weight: 800; color: #374151; box-shadow: 0 4px 12px rgba(0,0,0,.12);
      display: flex; align-items: center; gap: 6px; cursor: pointer; margin-top: 8px;
    }

    /* الشريط السفلي (الدعم - الحوافز - زر التشغيل الأزرق - الرسائل - المنزل) */
    .c-nav {
      position: absolute; left: 0; right: 0; bottom: 0; height: 68px; background: #fff; z-index: 520;
      display: flex; justify-content: space-around; align-items: center; border-top: 1px solid #E5E7EB; padding: 0 6px;
    }
    .c-nitem {
      background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 3px;
      font-size: 11px; font-weight: 800; color: #6B7280; cursor: pointer; flex: 1;
    }
    .c-nitem.active { color: #111827; }
    .c-power-btn {
      width: 52px; height: 52px; border-radius: 50%; background: #0D25E8; color: #fff; border: 4px solid #fff;
      box-shadow: 0 4px 14px rgba(13,37,232,.38); font-size: 21px; display: flex; align-items: center; justify-content: center;
      margin-top: -16px; cursor: pointer;
    }
    .c-power-btn.online { background: #10B981; box-shadow: 0 4px 14px rgba(16,185,129,.45); }

    /* بطاقة الطلب الوارد */
    .c-req-sheet {
      position: absolute; left: 12px; right: 12px; bottom: 78px; z-index: 650; background: #fff;
      border-radius: 20px; padding: 16px; box-shadow: 0 8px 28px rgba(0,0,0,.22); border: 2px solid #0D25E8; display: none;
    }
    .c-req-sheet.open { display: block; }

    /* القائمة الجانبية السوداء (الصورة 2) */
    .c-drawer-bg { position: fixed; inset: 0; background: rgba(0,0,0,.6); z-index: 9600; display: none; }
    .c-drawer-bg.open { display: flex; }
    .c-drawer { width: 86%; max-width: 350px; background: #18191C; color: #fff; height: 100%; padding: 20px 16px; display: flex; flex-direction: column; margin-left: auto; }
    .c-ditem { display: flex; align-items: center; justify-content: space-between; padding: 16px 8px; border-bottom: 1px solid #27292E; font-size: 14px; font-weight: 700; cursor: pointer; }
    .c-ditem.highlight { border: 1.5px solid #EF4444; border-radius: 10px; margin: 4px 0; }

    /* شاشة المستحقات والأرباح السوداء (الصورة 3) */
    .c-fin-modal { position: fixed; inset: 0; max-width: 480px; margin: 0 auto; background: #141518; color: #fff; z-index: 9700; display: none; flex-direction: column; overflow-y: auto; }
    .c-fin-modal.open { display: flex; }
    .c-tx-row { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid #24262B; }
    .c-badge-in { background: #10B981; color: #052E16; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
    .c-badge-out { background: #374151; color: #E5E7EB; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
  `;
  document.head.appendChild(st);

  // 2. بناء شاشة وضع الكابتن
  const capView = document.createElement("div");
  capView.id = "sareeCaptainScreen";
  capView.className = "saree-overlay-screen";
  capView.innerHTML = `
    <div id="capFullMap"></div>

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

    <button type="button" class="c-gps-btn" id="cGpsBtn" title="موقعي">🎯</button>

    <div class="c-float-pills">
      <div>
        <button type="button" class="c-pill" id="cDestFilterBtn">⭐ اختيار نقطة الوصول</button>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end">
        <button type="button" class="c-pill" id="cIntercityBtn">🛣️ بين المحافظات</button>
        <button type="button" class="c-pill" id="cTripSettingsBtn">⚙️ إعدادات الرحلة</button>
      </div>
    </div>

    <div class="c-req-sheet" id="cReqSheet">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <strong style="font-size:15px;color:#0D25E8" id="cReqTitle">🔔 طلب رحلة جديد</strong>
        <strong style="font-size:16px;color:#059669" id="cReqFare">2,500 دينار</strong>
      </div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:4px" id="cReqFrom">🟠 من: بغداد</div>
      <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:12px" id="cReqTo">🔵 إلى: بغداد</div>
      <div style="display:flex;gap:8px" id="cReqActions">
        <button type="button" id="cAcceptBtn" style="flex:2;background:#0D25E8;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">قبول الرحلة ✓</button>
        <button type="button" id="cSkipBtn" style="flex:1;background:#F3F4F6;color:#374151;border:none;padding:12px;border-radius:12px;font-weight:800;cursor:pointer">تخطي</button>
      </div>
    </div>

    <div class="c-nav">
      <button type="button" class="c-nitem" id="cNavSupport"><span>🎧</span><span>الدعم</span></button>
      <button type="button" class="c-nitem" id="cNavBonus"><span>📊</span><span>الحوافز</span></button>
      <button type="button" class="c-power-btn" id="cPowerBtn" title="تفعيل/إيقاف">⏻</button>
      <button type="button" class="c-nitem" id="cNavMsgs"><span>💬</span><span>الرسائل</span></button>
      <button type="button" class="c-nitem active" id="cNavHome"><span>🏠</span><span>المنزل</span></button>
    </div>

    <!-- القائمة الجانبية السوداء (الصورة 2) -->
    <div class="c-drawer-bg" id="cDrawerBg">
      <div class="c-drawer">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:22px">
          <button type="button" id="cCloseDrawer" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer">✕</button>
          <div style="display:flex;align-items:center;gap:12px;text-align:right">
            <div>
              <strong style="display:block;font-size:15px" id="cProfName">كابتن سريع</strong>
              <span style="font-size:12px;color:#9CA3AF" id="cProfPhone">+9647700000000</span>
            </div>
            <div style="width:48px;height:48px;border-radius:50%;background:#E5E7EB;color:#374151;display:flex;align-items:center;justify-content:center;font-size:24px">👤</div>
          </div>
        </div>
        <div class="c-ditem" id="cMenuHistory"><span>‹</span><span>تاريخ الرحلات 🕒</span></div>
        <div class="c-ditem highlight" id="cMenuEarnings"><span>‹</span><span>المستحقات والارباح 📈</span></div>
        <div class="c-ditem" id="cMenuSettings"><span>‹</span><span>اعدادات التطبيق ⚙️</span></div>
        <div class="c-ditem" id="cMenuCustomer"><span>‹</span><span>العودة إلى وضع الزبون 🚖</span></div>
        <div style="margin-top:auto;text-align:center;font-size:11px;color:#6B7280">سريع كابتن • إصدار 3.5.0</div>
      </div>
    </div>

    <!-- شاشة المستحقات والأرباح السوداء (الصورة 3) -->
    <div class="c-fin-modal" id="cFinModal">
      <div style="padding:16px;display:flex;justify-content:space-between;align-items:center">
        <button type="button" id="cCloseFin" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer">✕</button>
        <span style="background:#27292E;padding:4px 14px;border-radius:99px;font-size:12px;font-weight:800">رصيدك</span>
        <span></span>
      </div>
      <div style="padding:18px 20px;display:flex;justify-content:space-between;align-items:center">
        <button type="button" id="cFinRechargeBtn" style="width:44px;height:44px;border-radius:12px;background:#2563EB;color:#fff;border:none;font-size:24px;font-weight:900;cursor:pointer">+</button>
        <strong style="font-size:28px;font-weight:900" id="cFinMainBal">0 دينار</strong>
      </div>
      <div style="padding:12px 20px;background:#1C1E22;display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#9CA3AF">
        <span id="cFinWithdrawable" style="color:#fff">0 دينار</span>
        <span>الرصيد المتاح للسحب:</span>
      </div>
      <div style="padding:16px 20px 8px;font-size:16px;font-weight:900;text-align:right">قائمة العمليات المالية</div>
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
      icon: L.divIcon({ className: "", html: '<div style="font-size:28px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.35))">🚘</div>', iconSize: new Array(32, 32), iconAnchor: new Array(16, 16) })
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

  // اعتراض أي ضغطة أو فتح لشاشة الكابتن القديمة (#driverView) واستبدالها بالشاشة الجديدة فوراً
  const oldDriverView = document.getElementById("driverView");
  if (oldDriverView) {
    const obs = new MutationObserver(() => {
      if (oldDriverView.classList.contains("active")) {
        oldDriverView.classList.remove("active");
        App.openCaptainScreen();
      }
    });
    obs.observe(oldDriverView, { attributes: true, attributeFilter: new Array("class") });
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest("#saveCapBtn, #roleDriverBtn")) {
      setTimeout(App.openCaptainScreen, 200);
    }
    if (e.target.closest("#patchCaptainBtn, #bannerCaptainRegBtn, #accGoCaptainRow")) {
      if (localStorage.getItem("saree_cap_data")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        App.openCaptainScreen();
      }
    }
  }, true);

  document.getElementById("cToggleBal").onclick = () => document.getElementById("cBalExp").classList.toggle("open");

  document.getElementById("cGpsBtn").onclick = () => {
    navigator.geolocation?.getCurrentPosition(pos => {
      capMap?.setView(new Array(pos.coords.latitude, pos.coords.longitude), 16);
      App.toast("تم تحديد موقعك الحالي ✓");
    }, () => App.toast("تأكد من تفعيل GPS"));
  };

  function toggleOnline() {
    isOnline = !isOnline;
    document.getElementById("cPowerBtn").classList.toggle("online", isOnline);
    if (isOnline) {
      App.toast("أنت متصل الآن • جاري استقبال الطلبات ✓");
      listenRides();
    } else {
      App.toast("تم إيقاف استقبال الطلبات");
      if (unsubOrders) unsubOrders();
      if (ordersLayer) ordersLayer.clearLayers();
      document.getElementById("cReqSheet").classList.remove("open");
    }
  }
  document.getElementById("cPowerBtn").onclick = toggleOnline;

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
        await firebase.firestore().collection("captain_transactions").add({
          capId, type: "in", amount: fare, note: "للرحلة SRY-" + order.id.slice(0, 6).toUpperCase(),
          date: new Date().toLocaleString("ar-IQ"), ts: Date.now()
        });
        activeTrip = null;
        sheet.classList.remove("open");
        act.innerHTML = '<button type="button" id="cAcceptBtn" style="flex:2;background:#0D25E8;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">قبول الرحلة ✓</button><button type="button" id="cSkipBtn" style="flex:1;background:#F3F4F6;color:#374151;border:none;padding:12px;border-radius:12px;font-weight:800;cursor:pointer">تخطي</button>';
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
      const isNeg = capBalance < 0;
      const topEl = document.getElementById("cTopBalVal");
      const bub = document.getElementById("cBalBubble");
      const fill = document.getElementById("cBalFill");

      topEl.textContent = App.fmtDinar(capBalance);
      topEl.style.color = isNeg ? "#DC2626" : "#059669";
      bub.textContent = capBalance.toLocaleString("en-US");
      bub.classList.toggle("neg", isNeg);
      fill.classList.toggle("neg", isNeg);

      document.getElementById("cFinMainBal").textContent = App.fmtDinar(capBalance);
      document.getElementById("cFinWithdrawable").textContent = App.fmtDinar(Math.max(0, capBalance));
    });
  }

  async function openFinHistory() {
    document.getElementById("cDrawerBg").classList.remove("open");
    document.getElementById("cFinModal").classList.add("open");
    const listEl = document.getElementById("cTxList");
    listEl.innerHTML = '<p style="padding:16px;color:#9CA3AF;font-size:13px;text-align:center">جاري تحميل العمليات المالية...</p>';
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    const cap = loadCaptainProfile() || { phone: "07700000000" };
    const capId = "cap_" + String(cap.phone).replace(/[^\d]/g, "");
    const snap = await firebase.firestore().collection("captain_transactions").where("capId", "==", capId).get();
    const rows = new Array();
    snap.forEach(d => rows.push(d.data()));
    rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    listEl.innerHTML = rows.length ? rows.map(r =>
      '<div class="c-tx-row"><span style="font-size:12px;color:#9CA3AF">' + (r.date || "") + '</span><div style="text-align:right"><div><strong style="font-size:14px">' + App.fmtDinar(r.amount) + '</strong> <span class="' + (r.type === "in" ? "c-badge-in" : "c-badge-out") + '">' + (r.type === "in" ? "تزويد" : "سحب") + '</span></div><div style="font-size:11px;color:#9CA3AF;margin-top:3px">' + (r.note || "") + '</div></div></div>'
    ).join("") : '<p style="padding:24px;text-align:center;color:#9CA3AF;font-size:13px">لا توجد عمليات مالية مسجلة حتى الآن</p>';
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
    else App.closeAllOverlays();
  };
  document.getElementById("cFinRechargeBtn").onclick = () => {
    document.getElementById("cFinModal").classList.remove("open");
    if (typeof App.openAccountScreen === "function") App.openAccountScreen("cards");
    else App.closeAllOverlays();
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
