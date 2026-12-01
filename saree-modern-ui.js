window.addEventListener("load", function () {
  const shell = document.querySelector(".app-shell");
  if (!shell) return;

  const BAGHDAD_LAT = 33.3152;
  const BAGHDAD_LNG = 44.3661;
  const RUSH_EXTRA = 500;

  let step = "pickup";
  let pickupLat = BAGHDAD_LAT, pickupLng = BAGHDAD_LNG;
  let pickupAddr = "بغداد، طريق شمال بغداد السياحي";
  let dropoffLat = 33.3250, dropoffLng = 44.3750;
  let dropoffAddr = "";
  let tier = "super";
  let prices = { super: 2500, saver: 2000, plus: 3000 };
  let isRush = false, discount = 0, payMethod = "cash";
  let rideOpts = { ac: true, luggage: false };
  let activeRideId = null;

  let sMap = null, pMarker = null, dMarker = null, rLine = null, pulseMarker = null;
  let progMove = false, geoTimer = null, sugTimer = null;

  let isOnline = false, capBalance = 0;
  let capMap = null, ordersLayer = null;
  let unsubOrders = null, unsubWallet = null, activeTrip = null;

  // 1. حقن التنسيقات البصرية للزبون والكابتن
  const st = document.createElement("style");
  st.textContent = `
    #sareeModernTaxiView, #sareeCapView {
      position: fixed; inset: 0; max-width: 480px; margin: 0 auto;
      background: #E5E7EB; z-index: 2200; display: none; flex-direction: column; overflow: hidden;
    }
    #sareeModernTaxiView.active, #sareeCapView.active { display: flex; }
    #sareeMapDiv, #capFullMap { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }
    .s-top-btns, .c-top-bar {
      position: absolute; top: 14px; left: 14px; right: 14px; z-index: 500;
      display: flex; justify-content: space-between; align-items: flex-start; pointer-events: none;
    }
    .s-cbtn {
      pointer-events: auto; width: 44px; height: 44px; border-radius: 50%; background: #fff;
      border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 18px; font-weight: 800; cursor: pointer;
    }
    .c-sq-btn {
      pointer-events: auto; width: 44px; height: 44px; border-radius: 12px; background: #fff;
      border: none; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 18px; font-weight: 900; cursor: pointer;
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

    .c-bal-card { pointer-events: auto; background: #fff; border-radius: 16px; padding: 10px 14px; box-shadow: 0 6px 18px rgba(0,0,0,.15); min-width: 190px; text-align: center; }
    .c-bal-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; font-weight: 900; font-size: 14px; }
    .c-bal-exp { display: none; margin-top: 10px; padding-top: 10px; border-top: 1px solid #F3F4F6; }
    .c-bal-exp.open { display: block; }
    .c-prog { height: 8px; background: #E5E7EB; border-radius: 99px; overflow: hidden; margin: 6px 0; }
    .c-prog-fill { height: 100%; background: #10B981; width: 75%; }
    .c-float-pills { position: absolute; left: 14px; right: 14px; bottom: 135px; z-index: 500; display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none; }
    .c-pill { pointer-events: auto; background: #fff; border: none; border-radius: 12px; padding: 9px 12px; font-size: 12px; font-weight: 800; color: #1F2937; box-shadow: 0 4px 12px rgba(0,0,0,.12); display: flex; align-items: center; gap: 6px; cursor: pointer; margin-top: 8px; }
    .c-go-banner { position: absolute; left: 50%; transform: translateX(-50%); bottom: 82px; z-index: 510; background: #1D4ED8; color: #fff; border: none; border-radius: 12px; padding: 9px 18px; font-size: 13px; font-weight: 800; box-shadow: 0 4px 14px rgba(29,78,216,.35); white-space: nowrap; cursor: pointer; }
    .c-go-banner.online { background: #059669; }
    .c-nav { position: absolute; left: 0; right: 0; bottom: 0; height: 68px; background: #fff; z-index: 520; display: flex; justify-content: space-around; align-items: center; border-top: 1px solid #E5E7EB; padding: 0 6px; }
    .c-nitem { background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 3px; font-size: 11px; font-weight: 800; color: #6B7280; cursor: pointer; flex: 1; }
    .c-nitem.active { color: #1D4ED8; }
    .c-power-btn { width: 54px; height: 54px; border-radius: 50%; background: #1D4ED8; color: #fff; border: 4px solid #fff; box-shadow: 0 4px 14px rgba(29,78,216,.4); font-size: 22px; display: flex; align-items: center; justify-content: center; margin-top: -22px; cursor: pointer; }
    .c-power-btn.online { background: #10B981; }
    .c-req-sheet { position: absolute; left: 12px; right: 12px; bottom: 76px; z-index: 650; background: #fff; border-radius: 20px; padding: 16px; box-shadow: 0 8px 28px rgba(0,0,0,.22); border: 2px solid #1D4ED8; display: none; }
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

  // 2. حقن واجهة الزبون والكابتن
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <div id="sareeModernTaxiView">
      <div id="sareeMapDiv"></div>
      <div class="s-top-btns">
        <button type="button" class="s-cbtn" id="sAccBtn">👤</button>
        <button type="button" class="s-cbtn" id="sBackBtn">🏠</button>
      </div>
      <div class="s-pin" id="sCenterPin"><div class="s-pin-o" id="sPinHead"></div><div class="s-pin-s"></div></div>
      <button type="button" class="s-gps" id="sGpsBtn">🎯</button>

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
    </div>

    <div id="sareeCapView">
      <div id="capFullMap"></div>
      <div class="c-top-bar">
        <button type="button" class="c-sq-btn" id="cStatBtn">📊</button>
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
        <button type="button" class="c-sq-btn" id="cOpenMenuBtn">☰</button>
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
        <button type="button" class="c-power-btn" id="cPowerBtn">⏻</button>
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
    </div>
  `;
  document.body.appendChild(wrapper);

  const view = document.getElementById("sareeModernTaxiView");
  const capView = document.getElementById("sareeCapView");
  const toast = (m) => (typeof showToast === "function" ? showToast(m) : alert(m));
  const fmt = (n) => Number(n || 0).toLocaleString("en-US") + " دينار";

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
    prices = {
      saver: Math.max(1500, base - discount),
      super: Math.max(2000, base + 500 - discount),
      plus: Math.max(2500, base + 1000 - discount)
    };
    document.getElementById("spSuper").textContent = fmt(prices.super);
    document.getElementById("spSaver").textContent = fmt(prices.saver);
    document.getElementById("spPlus").textContent = fmt(prices.plus);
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

  function openSareeTaxi() {
    view.classList.add("active");
    initMap();
    setTimeout(() => sMap && sMap.invalidateSize(), 150);
    setStep("pickup");
  }

  function initCapMap() {
    if (capMap || typeof L === "undefined") return;
    const center = new Array(BAGHDAD_LAT, BAGHDAD_LNG);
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

  function openCaptainDashboard() {
    loadCaptainProfile();
    capView.classList.add("active");
    initCapMap();
    setTimeout(() => capMap && capMap.invalidateSize(), 150);
    syncCaptainWallet();
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest("#patchTaxiBtn, #bannerOrderTaxiBtn, #accGoTaxiRow")) {
      e.preventDefault(); e.stopImmediatePropagation();
      openSareeTaxi();
    }
    if (e.target.closest("#saveCapBtn")) {
      setTimeout(openCaptainDashboard, 250);
    }
    if (e.target.closest("#accGoCaptainRow") && localStorage.getItem("saree_cap_data")) {
      e.preventDefault(); e.stopImmediatePropagation();
      openCaptainDashboard();
    }
  }, true);

  document.getElementById("sGpsBtn").onclick = () => {
    if (!navigator.geolocation) return toast("GPS غير مدعوم");
    navigator.geolocation.getCurrentPosition(pos => {
      const lat = Number(pos.coords.latitude.toFixed(6)), lng = Number(pos.coords.longitude.toFixed(6));
      progMove = true; sMap.setView(new Array(lat, lng), 16); setTimeout(() => { progMove = false; }, 300);
      if (step === "pickup") { pickupLat = lat; pickupLng = lng; revGeo(lat, lng, a => { pickupAddr = a; document.getElementById("sPickupInp").value = a; }); }
      else if (step === "pin") { dropoffLat = lat; dropoffLng = lng; revGeo(lat, lng, a => { dropoffAddr = a; document.getElementById("sPinText").value = a; }); }
    }, () => toast("تأكد من تفعيل GPS"));
  };
  document.getElementById("sConfirmPickup").onclick = () => { pickupAddr = document.getElementById("sPickupInp").value.trim() || pickupAddr; setStep("dropoff"); };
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
    document.getElementById("sOptsMod").classList.remove("open"); toast("تم حفظ خيارات الرحلة ✓");
  };
  document.getElementById("sOpenPromo").onclick = () => document.getElementById("sPromoMod").classList.add("open");
  document.getElementById("sClosePromo").onclick = () => document.getElementById("sPromoMod").classList.remove("open");
  document.getElementById("sApplyPromo").onclick = () => {
    const c = document.getElementById("sPromoInp").value.trim().toUpperCase();
    if (c === "SAREE20" || c === "BAGHDAD20") { discount = 500; calcFares(); document.getElementById("sPromoMod").classList.remove("open"); toast("تم تطبيق خصم 500 دينار ✓"); }
    else toast("رمز غير صالح (جرب SAREE20)");
  };
  document.getElementById("sOrderBtn").onclick = async () => {
    const names = { super: "سوبر", saver: "توفير", plus: "بلس" }, fare = prices[tier]; isRush = false;
    document.getElementById("sSearchTitle").textContent = "البحث عن أقرب سائق " + names[tier];
    document.getElementById("sSumFrom").textContent = pickupAddr; document.getElementById("sSumTo").textContent = dropoffAddr;
    document.getElementById("sSumFare").textContent = fmt(fare); document.getElementById("sRushTag").style.display = "none";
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
    toast("جاري البحث عن أقرب سائق سريع...");
  };
  document.getElementById("sRushBtn").onclick = async function () {
    if (isRush) return; isRush = true; const newFare = prices[tier] + RUSH_EXTRA; prices[tier] = newFare;
    document.getElementById("sSumFare").textContent = fmt(newFare); document.getElementById("sRushTag").style.display = "inline-block";
    this.textContent = "تمت إضافة أولوية الاستعجال (+" + RUSH_EXTRA + " دينار) ⚡"; this.disabled = true;
    if (activeRideId && typeof firebase !== "undefined" && firebase.apps.length) {
      await firebase.firestore().collection("طلبات_الركوب").doc(activeRideId).update({ "رقم الأجرة": newFare, fareText: newFare.toLocaleString("en-US") + " د.ع", "مستعجل": true }).catch(() => {});
    }
    toast("تمت إضافة مبلغ الاستعجال ⚡");
  };
  document.getElementById("sCancelBtn").onclick = async () => {
    if (activeRideId && typeof firebase !== "undefined" && firebase.apps.length) {
      await firebase.firestore().collection("طلبات_الركوب").doc(activeRideId).update({ "الحالة": "ملغي", status: "cancelled", "المرحلة": "cancelled" }).catch(() => {});
    }
    activeRideId = null; setStep("pickup"); toast("تم إلغاء الطلب");
  };
  document.getElementById("sBackBtn").onclick = () => {
    if (step === "dropoff") setStep("pickup");
    else if (step === "pin" || step === "tiers") setStep("dropoff");
    else view.classList.remove("active");
  };
  document.getElementById("sAccBtn").onclick = () => {
    view.classList.remove("active");
    document.getElementById("pNavAccount")?.click();
  };

  document.getElementById("cToggleBal").onclick = () => document.getElementById("cBalExp").classList.toggle("open");
  function toggleOnline() {
    isOnline = !isOnline;
    document.getElementById("cPowerBtn").classList.toggle("online", isOnline);
    const ban = document.getElementById("cGoBannerBtn"); ban.classList.toggle("online", isOnline);
    ban.textContent = isOnline ? "أنت متصل الآن • جاري البحث عن طلبات 📡" : "اضغط هنا للتفعيل واستلام الطلبات";
    if (isOnline) { toast("تم تفعيل وضع العمل ✓"); listenRides(); }
    else { toast("تم إيقاف استقبال الطلبات"); if (unsubOrders) unsubOrders(); if (ordersLayer) ordersLayer.clearLayers(); document.getElementById("cReqSheet").classList.remove("open"); }
  }
  document.getElementById("cPowerBtn").onclick = toggleOnline;
  document.getElementById("cGoBannerBtn").onclick = toggleOnline;

  function listenRides() {
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    if (unsubOrders) unsubOrders();
    unsubOrders = firebase.firestore().collection("طلبات_الركوب").where("status", "==", "pending").onSnapshot(snap => {
      if (!isOnline || activeTrip) return;
      if (ordersLayer) ordersLayer.clearLayers();
      const list = new Array(); snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b["مستعجل"] ? 1 : 0) - (a["مستعجل"] ? 1 : 0));
      list.forEach(o => {
        const pt = o["إحداثيات العميل"];
        if (ordersLayer && Array.isArray(pt) && pt.length === 2) L.circleMarker(pt, { radius: 9, color: "#FF6B00", fillColor: "#FF6B00", fillOpacity: 0.9 }).addTo(ordersLayer);
      });
      if (list.length > 0) showOrder(list.at(0));
      else document.getElementById("cReqSheet").classList.remove("open");
    });
  }

  function showOrder(order) {
    const sheet = document.getElementById("cReqSheet");
    document.getElementById("cReqTitle").textContent = "🔔 طلب (" + (order["فئة الرحلة"] || "سوبر") + ")" + (order["مستعجل"] ? " ⚡ مستعجل" : "");
    document.getElementById("cReqFare").textContent = fmt(order["رقم الأجرة"]);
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
      activeTrip = order; toast("تم قبول الرحلة ✓");
      const act = document.getElementById("cReqActions");
      document.getElementById("cReqTitle").textContent = "🚖 الرحلة الجارية الآن";
      act.innerHTML = '<button type="button" id="cDoneTrip" style="width:100%;background:#059669;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">إنهاء الرحلة واستلام ' + fmt(order["رقم الأجرة"]) + ' ✅</button>';
      document.getElementById("cDoneTrip").onclick = async () => {
        const fare = Number(order["رقم الأجرة"] || 0);
        await firebase.firestore().collection("طلبات_الركوب").doc(order.id).update({ "الحالة": "مكتمل", status: "completed", "المرحلة": "completed" });
        await firebase.firestore().collection("wallets").doc(capId).set({ balance: firebase.firestore.FieldValue.increment(fare) }, { merge: true });
        await firebase.firestore().collection("captain_transactions").add({ capId, type: "in", amount: fare, note: "أجرة رحلة #" + order.id.slice(0, 6), date: new Date().toLocaleString("ar-IQ"), ts: Date.now() });
        activeTrip = null; sheet.classList.remove("open");
        act.innerHTML = '<button type="button" id="cAcceptBtn" style="flex:2;background:#1D4ED8;color:#fff;border:none;padding:12px;border-radius:12px;font-weight:900;cursor:pointer">قبول الرحلة ✓</button><button type="button" id="cSkipBtn" style="flex:1;background:#F3F4F6;color:#374151;border:none;padding:12px;border-radius:12px;font-weight:800;cursor:pointer">تخطي</button>';
        toast("تم إتمام الرحلة وإضافة الأجرة لحسابك ✓");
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
      topEl.textContent = fmt(capBalance); topEl.style.color = capBalance < 0 ? "#DC2626" : "#059669";
      document.getElementById("cFinMainBal").textContent = fmt(capBalance);
      document.getElementById("cFinWithdrawable").textContent = fmt(Math.max(0, capBalance));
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
    const rows = new Array(); snap.forEach(d => rows.push(d.data()));
    rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    listEl.innerHTML = rows.length ? rows.map(r =>
      '<div class="c-tx-row"><span style="font-size:12px;color:#9CA3AF">' + (r.date || "") + '</span><div style="text-align:right"><div><strong style="font-size:14px">' + fmt(r.amount) + '</strong> <span class="' + (r.type === "in" ? "c-badge-in" : "c-badge-out") + '">' + (r.type === "in" ? "تزويد" : "سحب") + '</span></div><div style="font-size:11px;color:#9CA3AF;margin-top:3px">' + (r.note || "") + '</div></div></div>'
    ).join("") : '<p style="padding:20px;text-align:center;color:#9CA3AF;font-size:13px">لا توجد عمليات مالية مسجلة حتى الآن</p>';
  }

  document.getElementById("cOpenMenuBtn").onclick = () => document.getElementById("cDrawerBg").classList.add("open");
  document.getElementById("cCloseDrawer").onclick = () => document.getElementById("cDrawerBg").classList.remove("open");
  document.getElementById("cMenuEarnings").onclick = openFinHistory;
  document.getElementById("cMenuHistory").onclick = openFinHistory;
  document.getElementById("cStatBtn").onclick = openFinHistory;
  document.getElementById("cNavBonus").onclick = openFinHistory;
  document.getElementById("cCloseFin").onclick = () => document.getElementById("cFinModal").classList.remove("open");
  document.getElementById("cTopUpBtn").onclick = () => { capView.classList.remove("active"); document.getElementById("patchCardsBtn")?.click(); };
  document.getElementById("cFinRechargeBtn").onclick = () => { document.getElementById("cFinModal").classList.remove("open"); capView.classList.remove("active"); document.getElementById("patchCardsBtn")?.click(); };
  document.getElementById("cMenuCustomer").onclick = () => { document.getElementById("cDrawerBg").classList.remove("open"); capView.classList.remove("active"); };
  document.getElementById("cIntercityBtn").onclick = () => toast("تم تفعيل استقبال طلبات بين المحافظات ✓");
  document.getElementById("cDestFilterBtn").onclick = () => toast("فلتر نقطة الوصول المفضلة مفعّل ✓");
  document.getElementById("cTripSettingsBtn").onclick = () => toast("إعدادات الرحلة: استقبال جميع الفئات (توفير، سوبر، بلس)");
  document.getElementById("cNavMsgs").onclick = () => toast("لا توجد رسائل جديدة");
  document.getElementById("cNavSupport").onclick = () => toast("دعم كباتن سريع متاح على مدار الساعة");
});
