# -
تطبيق سريع 
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <meta name="theme-color" content="#FF6B00" />
<meta name="description" content="تطبيق تكسي سريع في بغداد لحجز سيارات الأجرة وتحديد نقطة الانطلاق ونقطة الوصول عبر GPS المباشر." />
<link rel="manifest" href="./manifest.json" />
<link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png" />
<link rel="apple-touch-icon" sizes="192x192" href="./icon-192.png" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="default" />
<meta name="apple-mobile-web-app-title" content="تكسي سريع" />
<title>تطبيق تكسي سريع - بغداد</title>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">

  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="" />
  <script src="https://unpkg.com/lucide@latest"></script>

  <style>
    :root {
      --orange-primary: #FF6B00;
      --orange-dark: #E05A00;
      --orange-light: #FFF3EB;
      --orange-border: #FFD8BE;
      --blue-accent: #0066FF;
      --blue-light: #EBF3FF;
      --bg-app: #F6F7F9;
      --bg-white: #FFFFFF;
      --text-main: #181A20;
      --text-muted: #6C727F;
      --border-subtle: #EAECEF;
      --shadow-card: 0 4px 16px rgba(0, 0, 0, 0.05);
      --shadow-float: 0 10px 28px rgba(255, 107, 0, 0.22);
      --radius-lg: 20px;
      --radius-md: 14px;
      --radius-sm: 10px;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: 'Tajawal', sans-serif;
      -webkit-tap-highlight-color: transparent;
    }

    body {
      background-color: #E5E7EB;
      color: var(--text-main);
      display: flex;
      justify-content: center;
      min-height: 100vh;
    }

    .app-shell {
      width: 100%;
      max-width: 440px;
      background-color: var(--bg-app);
      min-height: 100vh;
      position: relative;
      display: flex;
      flex-direction: column;
      box-shadow: 0 0 40px rgba(0,0,0,0.08);
      overflow-x: hidden;
      padding-bottom: 84px;
    }

    .top-header {
      background: var(--bg-white);
      padding: 13px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid var(--border-subtle);
      position: sticky;
      top: 0;
      z-index: 40;
    }

    .brand-box {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand-logo {
      width: 38px;
      height: 38px;
      border-radius: 12px;
      background: linear-gradient(135deg, var(--orange-primary), #FF9233);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 900;
      font-size: 16px;
      box-shadow: 0 4px 10px rgba(255, 107, 0, 0.25);
    }

    .brand-title h1 {
      font-size: 16px;
      font-weight: 800;
      color: var(--text-main);
      line-height: 1.2;
    }

    .brand-title span {
      font-size: 11px;
      color: var(--text-muted);
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 99px;
      font-size: 12px;
      font-weight: 800;
      background: var(--orange-light);
      color: var(--orange-primary);
      border: 1px solid var(--orange-border);
      cursor: pointer;
    }

    .status-pill.captain-active {
      background: var(--blue-light);
      color: var(--blue-accent);
      border-color: #BFD9FF;
    }

    .pulse-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
      animation: pulse 1.6s infinite;
    }

    @keyframes pulse {
      0% { transform: scale(0.95); opacity: 1; }
      70% { transform: scale(1.4); opacity: 0.35; }
      100% { transform: scale(0.95); opacity: 1; }
    }

    .view-section {
      display: none;
      padding: 14px;
      animation: fadeIn 0.2s ease;
    }

    .view-section.active {
      display: block;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .gps-banner {
      background: #FFF7ED;
      border: 1.5px solid #FDBA74;
      border-radius: var(--radius-md);
      padding: 10px 12px;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 700;
      color: #9A3412;
    }

    .gps-banner.gps-ok {
      background: #EFF6FF;
      border-color: #93C5FD;
      color: #1E40AF;
    }

    .gps-banner button {
      background: var(--blue-accent);
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }

    .hero-banner {
      background: linear-gradient(125deg, var(--orange-primary) 0%, #FF8A2B 65%, #FF6B00 100%);
      border-radius: var(--radius-lg);
      padding: 16px;
      color: #fff;
      position: relative;
      overflow: hidden;
      margin-bottom: 14px;
      box-shadow: var(--shadow-float);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .hero-text {
      z-index: 2;
      max-width: 68%;
    }

    .hero-badge {
      display: inline-block;
      background: var(--blue-accent);
      color: #fff;
      font-size: 10px;
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 99px;
      margin-bottom: 5px;
    }

    .hero-text h2 {
      font-size: 17px;
      font-weight: 900;
      margin-bottom: 4px;
    }

    .hero-text p {
      font-size: 12px;
      opacity: 0.94;
      margin-bottom: 8px;
    }

    .hero-cta {
      background: #fff;
      color: var(--orange-primary);
      border: none;
      padding: 6px 14px;
      border-radius: 99px;
      font-weight: 800;
      font-size: 12px;
      cursor: pointer;
    }

    .hero-icon-wrap {
      width: 60px;
      height: 60px;
      background: rgba(255,255,255,0.2);
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
    }

    .booking-panel {
      background: var(--bg-white);
      border-radius: var(--radius-lg);
      padding: 14px;
      box-shadow: var(--shadow-card);
      margin-bottom: 14px;
      border: 1px solid var(--border-subtle);
    }

    .step-pills {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 12px;
    }

    .step-pill {
      padding: 7px 6px;
      border-radius: 10px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-app);
      font-size: 11px;
      font-weight: 800;
      color: var(--text-muted);
      text-align: center;
      cursor: pointer;
    }

    .step-pill.active {
      background: var(--orange-light);
      border-color: var(--orange-primary);
      color: var(--orange-primary);
    }

    .map-wrapper {
      position: relative;
      height: 245px;
      border-radius: var(--radius-md);
      overflow: hidden;
      border: 1.5px solid var(--border-subtle);
      margin-bottom: 12px;
      z-index: 1;
    }

    #baghdad-map, #captain-map {
      width: 100%;
      height: 100%;
    }

    .map-recenter-btn {
      position: absolute;
      bottom: 42px;
      left: 10px;
      z-index: 500;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: #fff;
      border: 1px solid var(--border-subtle);
      box-shadow: 0 4px 12px rgba(0,0,0,0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      color: var(--text-main);
    }

    .map-hint {
      position: absolute;
      bottom: 8px;
      right: 8px;
      left: 8px;
      background: rgba(255, 255, 255, 0.96);
      padding: 6px 10px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 700;
      color: var(--text-main);
      z-index: 500;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }

    .search-box-field {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--bg-app);
      border: 1.5px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 10px 12px;
      margin-bottom: 10px;
      cursor: pointer;
    }

    .search-box-field input {
      border: none;
      background: transparent;
      font-size: 13px;
      font-weight: 800;
      color: var(--text-main);
      width: 100%;
      outline: none;
    }

    .places-sheet {
      background: #fff;
      border: 1.5px solid var(--orange-border);
      border-radius: var(--radius-md);
      padding: 10px;
      margin-bottom: 12px;
      max-height: 220px;
      overflow-y: auto;
    }

    .places-section-label {
      font-size: 11px;
      font-weight: 800;
      color: var(--text-muted);
      margin: 6px 0 4px;
      padding-right: 4px;
    }

    .place-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 8px;
      border-bottom: 1px solid #F1F3F5;
      cursor: pointer;
      border-radius: 8px;
    }

    .place-row:last-child {
      border-bottom: none;
    }

    .place-row:hover {
      background: var(--orange-light);
    }

    .place-title {
      font-size: 13px;
      font-weight: 800;
      color: var(--text-main);
    }

    .place-sub {
      font-size: 11px;
      color: var(--text-muted);
    }

    .fav-star-btn {
      background: transparent;
      border: none;
      cursor: pointer;
      font-size: 16px;
      padding: 4px;
    }

    .fav-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--bg-app);
      padding: 10px 12px;
      border-radius: var(--radius-md);
      margin-bottom: 12px;
      cursor: pointer;
    }

    .tier-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }

    .tier-card {
      border: 1.5px solid var(--border-subtle);
      border-radius: 12px;
      padding: 9px 6px;
      text-align: center;
      cursor: pointer;
      background: #fff;
    }

    .tier-card.active {
      border-color: var(--orange-primary);
      background: var(--orange-light);
    }

    .tier-card .t-name {
      font-size: 12px;
      font-weight: 800;
      display: block;
    }

    .tier-card .t-price {
      font-size: 12px;
      font-weight: 900;
      color: var(--orange-primary);
    }

    .trip-summary-bar {
      display: flex;
      justify-content: space-between;
      background: var(--bg-app);
      padding: 10px 12px;
      border-radius: 10px;
      margin-bottom: 12px;
      font-size: 12px;
      font-weight: 700;
    }

    .primary-btn {
      width: 100%;
      background: linear-gradient(135deg, var(--orange-primary), var(--orange-dark));
      color: #fff;
      border: none;
      padding: 13px;
      border-radius: var(--radius-md);
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      box-shadow: 0 6px 16px rgba(255, 107, 0, 0.25);
    }

    .blue-confirm-btn {
      background: var(--blue-accent);
      box-shadow: 0 6px 16px rgba(0, 102, 255, 0.25);
    }

    .active-ride-box {
      display: none;
      background: #fff;
      border: 2px solid var(--orange-primary);
      border-radius: var(--radius-lg);
      padding: 14px;
      margin-bottom: 14px;
      box-shadow: var(--shadow-card);
    }

    .active-ride-box.visible {
      display: block;
    }

    .captain-info-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border-subtle);
    }

    .chat-box {
      background: var(--bg-app);
      border-radius: 12px;
      padding: 10px;
      max-height: 120px;
      overflow-y: auto;
      margin-bottom: 8px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .chat-msg {
      padding: 6px 10px;
      border-radius: 10px;
      font-size: 12px;
      max-width: 82%;
      font-weight: 600;
    }

    .chat-msg.user {
      background: var(--orange-primary);
      color: #fff;
      align-self: flex-start;
    }

    .chat-msg.captain {
      background: #fff;
      color: var(--text-main);
      border: 1px solid var(--border-subtle);
      align-self: flex-end;
    }

    .chat-input-wrap {
      display: flex;
      gap: 6px;
    }

    .chat-input-wrap input {
      flex: 1;
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 12px;
      outline: none;
    }

    .captain-dashboard-card {
      background: #fff;
      border-radius: var(--radius-lg);
      padding: 15px;
      box-shadow: var(--shadow-card);
      border-top: 4px solid var(--blue-accent);
      margin-bottom: 14px;
    }

    .captain-stats-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 10px 0;
    }

    .stat-box {
      background: var(--bg-app);
      padding: 10px;
      border-radius: 12px;
      text-align: center;
    }

    .stat-box strong {
      display: block;
      font-size: 16px;
      font-weight: 900;
      color: var(--orange-primary);
    }

    .stat-box span {
      font-size: 11px;
      color: var(--text-muted);
      font-weight: 700;
    }

    .incoming-request-card {
      background: var(--orange-light);
      border: 1.5px solid var(--orange-primary);
      border-radius: 14px;
      padding: 12px;
      margin-top: 10px;
    }

    .map-legend-row {
      display: flex;
      align-items: center;
      justify-content: space-around;
      background: var(--bg-app);
      padding: 7px 8px;
      border-radius: 10px;
      margin-bottom: 8px;
      font-size: 11px;
      font-weight: 800;
    }

    .legend-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .mode-switcher-card {
      background: #fff;
      border-radius: var(--radius-lg);
      padding: 15px;
      box-shadow: var(--shadow-card);
      margin-bottom: 12px;
    }

    .role-toggle-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      background: var(--bg-app);
      padding: 6px;
      border-radius: 14px;
      margin-top: 10px;
    }

    .role-btn {
      padding: 11px 10px;
      border-radius: 11px;
      border: none;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: transparent;
      color: var(--text-muted);
    }

    .role-btn.active-customer {
      background: var(--orange-primary);
      color: #fff;
    }

    .role-btn.active-captain {
      background: var(--blue-accent);
      color: #fff;
    }

    .notification-toast {
      position: fixed;
      top: 14px;
      left: 50%;
      transform: translateX(-50%) translateY(-140%);
      width: calc(100% - 28px);
      max-width: 412px;
      background: #181A20;
      color: #fff;
      border-right: 5px solid var(--orange-primary);
      border-radius: 14px;
      padding: 12px 14px;
      z-index: 9999;
      box-shadow: 0 12px 30px rgba(0,0,0,0.25);
      transition: transform 0.32s ease;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .notification-toast.show {
      transform: translateX(-50%) translateY(0);
    }

    .bottom-nav {
      position: fixed;
      bottom: 0;
      left: 50%;
      transform: translateX(-50%);
      width: 100%;
      max-width: 440px;
      background: var(--bg-white);
      border-top: 1px solid var(--border-subtle);
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      padding: 8px 12px 12px;
      z-index: 50;
    }

    .nav-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      border: none;
      background: transparent;
      color: var(--text-muted);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .nav-item .nav-pill {
      padding: 5px 18px;
      border-radius: 99px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .nav-item.active {
      color: var(--orange-primary);
      font-weight: 800;
    }

    .nav-item.active .nav-pill {
      background: var(--orange-light);
      color: var(--orange-primary);
    }

    .promo-card {
      background: #fff;
      border-radius: var(--radius-lg);
      padding: 15px;
      margin-bottom: 12px;
      box-shadow: var(--shadow-card);
      border-right: 4px solid var(--orange-primary);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .promo-card.blue-border {
      border-right-color: var(--blue-accent);
    }

    @keyframes beaconPulse {
      0% { box-shadow: 0 0 0 0 rgba(255, 107, 0, 0.7); }
      70% { box-shadow: 0 0 0 14px rgba(255, 107, 0, 0); }
      100% { box-shadow: 0 0 0 0 rgba(255, 107, 0, 0); }
    }

    .requester-beacon {
      width: 24px;
      height: 24px;
      background: #FF6B00;
      border: 3px solid #FFFFFF;
      border-radius: 50%;
      animation: beaconPulse 1.5s infinite;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-size: 11px;
      font-weight: 900;
    }
  </style>
</head>
<body>

  <div id="liveToast" class="notification-toast">
    <div style="display:flex;align-items:center;gap:10px;">
      <div style="width:34px;height:34px;border-radius:10px;background:var(--orange-primary);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
        <i data-lucide="bell-ring" size="17"></i>
      </div>
      <div>
        <div id="toastTitle" style="font-size:13px;font-weight:800;color:#FFB074;">إشعار جديد</div>
        <div id="toastBody" style="font-size:12px;color:#F3F4F6;">تم تحديث الحالة</div>
      </div>
    </div>
    <button onclick="hideToast()" style="background:transparent;border:none;color:#9CA3AF;font-size:16px;cursor:pointer;">✕</button>
  </div>

  <div class="app-shell">
    <header class="top-header">
      <div class="brand-box">
        <div class="brand-logo">سريع</div>
        <div class="brand-title">
          <h1>تطبيق تكسي سريع</h1>
          <span><i data-lucide="map-pin" size="12" style="color:var(--blue-accent)"></i> بغداد • GPS مباشر</span>
        </div>
      </div>
      <div id="headerRoleBadge" class="status-pill" onclick="switchTab('account')">
        <span class="pulse-dot"></span>
        <span id="headerRoleText">وضع الزبون</span>
      </div>
    </header>

    <main id="tab-home" class="view-section active">

      <div id="customerHomeSection">
        <div id="gpsStatusBanner" class="gps-banner">
          <div style="display:flex;align-items:center;gap:8px;">
            <i data-lucide="locate-off" size="17" id="gpsBannerIcon"></i>
            <span id="gpsBannerText">يرجى تشغيل GPS الهاتف لتحديد نقطة الانطلاق ونقطة الوصول بدقة</span>
          </div>
          <button onclick="enablePhoneGPS(true)">تشغيل GPS</button>
   
