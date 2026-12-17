/* Saree home: realistic icons + in-app ads under the services grid */
(function () {
  "use strict";
  var TAXI = '<svg viewBox="0 0 120 70" width="78" height="46" aria-hidden="true"><defs><linearGradient id="tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE066"/><stop offset="1" stop-color="#F59F00"/></linearGradient><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E3F2FF"/><stop offset="1" stop-color="#5B8DB8"/></linearGradient></defs>' +
    '<ellipse cx="60" cy="64" rx="48" ry="4" fill="#000" opacity=".16"/><rect x="47" y="5" width="26" height="10" rx="2.5" fill="#1F2937"/><text x="60" y="13" font-size="7" font-weight="900" text-anchor="middle" fill="#FFD43B" font-family="Arial,sans-serif">TAXI</text>' +
    '<path d="M16 45 L23 29 Q26 22 34 22 L84 22 Q91 22 95 28 L103 40 Q111 42 111 49 L111 55 Q111 57 109 57 L11 57 Q9 57 9 55 L9 50 Q9 46 16 45Z" fill="url(#tb)" stroke="#B87400" stroke-width="1"/>' +
    '<path d="M30 40 L35 27 Q36 25 39 25 L58 25 L58 40Z" fill="url(#tg)"/><path d="M62 25 L83 25 Q86 25 88 28 L96 40 L62 40Z" fill="url(#tg)"/><path d="M33 38 L38 28 L44 28 L39 38Z" fill="#fff" opacity=".4"/>' +
    '<path d="M9 47 H111" stroke="#1F2937" stroke-width="2.4" stroke-dasharray="3 3" opacity=".55"/><rect x="60" y="42" width="6" height="2.2" rx="1" fill="#B87400"/>' +
    '<rect x="105" y="46" width="6" height="4" rx="1.5" fill="#FFF7C2"/><rect x="9" y="46" width="4" height="4" rx="1.2" fill="#E03131"/>' +
    '<circle cx="31" cy="57" r="9.5" fill="#1F2937"/><circle cx="31" cy="57" r="5" fill="#CBD5E1"/><circle cx="31" cy="57" r="1.8" fill="#64748B"/><circle cx="89" cy="57" r="9.5" fill="#1F2937"/><circle cx="89" cy="57" r="5" fill="#CBD5E1"/><circle cx="89" cy="57" r="1.8" fill="#64748B"/></svg>';

  var FOOD = '<svg viewBox="0 0 124 72" width="86" height="50" aria-hidden="true"><defs><linearGradient id="bn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0B04A"/><stop offset="1" stop-color="#C97A1E"/></linearGradient></defs>' +
    '<ellipse cx="38" cy="68" rx="34" ry="3.5" fill="#000" opacity=".14"/>' +
    '<path d="M6 56 H70 Q70 66 60 66 H16 Q6 66 6 56Z" fill="url(#bn)"/><rect x="5" y="46" width="66" height="9" rx="4.5" fill="#5A2D12"/>' +
    '<path d="M4 44 H72 L66 52 L58 46 L48 52 L38 46 L28 52 L18 46 L10 52Z" fill="#FFC93C"/>' +
    '<path d="M5 40 Q10 35 16 40 Q22 35 28 40 Q34 35 40 40 Q46 35 52 40 Q58 35 64 40 Q69 35 72 40 V44 H5Z" fill="#6BBF3A"/><rect x="8" y="36" width="60" height="5" rx="2.5" fill="#E8452C"/>' +
    '<path d="M4 34 Q4 8 38 8 Q72 8 72 34 Z" fill="url(#bn)"/>' +
    '<g fill="#FFF3D6"><ellipse cx="22" cy="20" rx="3" ry="1.6" transform="rotate(-20 22 20)"/><ellipse cx="36" cy="15" rx="3" ry="1.6"/><ellipse cx="50" cy="20" rx="3" ry="1.6" transform="rotate(20 50 20)"/><ellipse cx="30" cy="27" rx="3" ry="1.6" transform="rotate(-10 30 27)"/><ellipse cx="45" cy="27" rx="3" ry="1.6" transform="rotate(10 45 27)"/></g>' +
    '<path d="M97 4 L101 24" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/><path d="M97 4 L101 24" stroke="#E53935" stroke-width="4.2" stroke-linecap="round" stroke-dasharray="4 4"/>' +
    '<path d="M82 36 H112 L108 66 Q108 69 105 69 H89 Q86 69 86 66Z" fill="#E53935"/><rect x="85" y="46" width="24" height="9" fill="#fff" opacity=".9"/><path d="M82 36 H112" stroke="#B71C1C" stroke-width="1"/>' +
    '<path d="M80 28 Q80 24 84 24 H110 Q114 24 114 28 V34 H80Z" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1"/><path d="M86 26.5 H108" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';

  var CARAD = '<svg viewBox="0 0 170 100" width="150" height="88" aria-hidden="true"><defs><linearGradient id="ab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE066"/><stop offset="1" stop-color="#F59F00"/></linearGradient><linearGradient id="ag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E3F2FF"/><stop offset="1" stop-color="#7BA6CC"/></linearGradient></defs>' +
    '<ellipse cx="85" cy="90" rx="74" ry="5" fill="#000" opacity=".25"/><rect x="66" y="6" width="38" height="12" rx="3" fill="#1F2937"/><text x="85" y="15.5" font-size="9" font-weight="900" text-anchor="middle" fill="#FFD43B" font-family="Arial,sans-serif">TAXI</text>' +
    '<path d="M12 62 L22 40 Q26 30 38 30 L120 30 Q130 30 136 38 L152 56 Q162 58 162 68 L162 78 Q162 81 159 81 L14 81 Q10 81 10 78 L10 68 Q10 64 12 62Z" fill="url(#ab)" stroke="#B87400" stroke-width="1.2"/>' +
    '<path d="M38 56 L44 38 Q45 35 48 35 L128 35 Q131 35 133 38 L146 56Z" fill="url(#ag)"/><path d="M44 54 L49 40 L58 40 L53 54Z" fill="#fff" opacity=".4"/>' +
    '<circle cx="104" cy="43" r="8.5" fill="#F2C6A0"/><path d="M95 41 Q104 28 113 41 Q104 36 95 41Z" fill="#1F2937"/><path d="M90 56 Q92 50 104 50 Q116 50 118 56Z" fill="#1E3A8A"/>' +
    '<circle cx="122" cy="53" r="6" fill="none" stroke="#1F2937" stroke-width="2"/><path d="M118 56 L112 52" stroke="#F2C6A0" stroke-width="3" stroke-linecap="round"/>' +
    '<rect x="52" y="60" width="62" height="17" rx="6" fill="#E85D04"/><text x="83" y="73" font-size="13" font-weight="900" text-anchor="middle" fill="#fff" font-family="Tajawal,Cairo,Arial,sans-serif">سريع</text>' +
    '<rect x="154" y="62" width="8" height="5" rx="2" fill="#FFF7C2"/><rect x="10" y="64" width="5" height="5" rx="1.5" fill="#E03131"/>' +
    '<circle cx="40" cy="81" r="12" fill="#1F2937"/><circle cx="40" cy="81" r="6.5" fill="#CBD5E1"/><circle cx="40" cy="81" r="2.4" fill="#64748B"/><circle cx="128" cy="81" r="12" fill="#1F2937"/><circle cx="128" cy="81" r="6.5" fill="#CBD5E1"/><circle cx="128" cy="81" r="2.4" fill="#64748B"/></svg>';

  var CSS = '#sareeAds{margin:14px 14px 22px;display:flex;flex-direction:column;gap:12px;direction:rtl}' +
    '.sad{border-radius:22px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:8px;overflow:hidden;color:#fff;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.12);font-family:inherit}' +
    '.sad1{background:linear-gradient(135deg,#FF8A2A,#E85D04)}.sad2{background:linear-gradient(135deg,#1E3A8A,#2563EB);min-height:104px}' +
    '.sad .t{flex:1;min-width:0}.sad .k{font-size:13px;font-weight:800;opacity:.95}.sad .b{font-size:24px;font-weight:900;line-height:1.25;margin:2px 0}.sad .s{font-size:12px;font-weight:800;opacity:.95}' +
    '.sad .go{display:inline-block;margin-top:8px;background:#fff;color:#E85D04;border-radius:999px;padding:6px 14px;font-size:12px;font-weight:900}' +
    '.sad2 .b{font-size:21px;color:#FFE066}.sad2 .lg{width:84px;height:84px;border-radius:50%;background:#fff;padding:4px;flex-shrink:0;object-fit:contain}' +
    '#patchTaxiBtn>span:first-child,#patchFoodBtn>span:first-child{display:flex;align-items:center;justify-content:center;font-size:0!important;min-height:50px}';


  var MAPCSS = '#sareeCustomerScreen .leaflet-tile-pane{filter:saturate(1.15) brightness(1.03) contrast(1.02)}' +
    '#sareeCustomerScreen .leaflet-control-attribution{background:rgba(255,255,255,.65)!important;border-radius:8px 0 0 0;font-size:9px;padding:1px 6px}' +
    '#sareeCustomerScreen::before{content:"";position:absolute;left:0;right:0;top:0;height:96px;background:linear-gradient(180deg,rgba(255,255,255,.75),rgba(255,255,255,0));z-index:500;pointer-events:none}' +
    '.s-top-btns>*{box-shadow:0 8px 22px rgba(15,23,42,.22)!important;border:0!important}' +
    '.s-sheet{border-radius:30px 30px 0 0!important;box-shadow:0 -14px 40px rgba(15,23,42,.20)!important}' +
    '.s-handle{width:44px!important;height:5px!important;border-radius:3px!important;background:#D8DCE3!important}' +
    '.s-sheet .s-item{background:#fff;border:1px solid #F0F1F4!important;border-radius:16px;margin:0 0 9px;padding:13px 14px!important;box-shadow:0 3px 10px rgba(15,23,42,.06);transition:transform .12s,background .12s}' +
    '.s-sheet .s-item:active{transform:scale(.985);background:#FFF7F0}' +
    '.s-chip{border-radius:999px!important;border-color:#E5E7EB!important;box-shadow:0 3px 8px rgba(15,23,42,.07);padding:8px 14px!important}' +
    '.s-sheet input{border-radius:16px!important;box-shadow:inset 0 1px 3px rgba(15,23,42,.06)}' +
    '.s-sheet .s-btn{border-radius:18px!important;box-shadow:0 10px 22px rgba(30,58,138,.28)}' +
    '#sareeCustomerScreen .s-pin,#sareeCustomerScreen .s-car-pin{filter:drop-shadow(0 6px 6px rgba(0,0,0,.28))}';
  function apply() {
    var tx = document.querySelector("#patchTaxiBtn > span"); if (tx && !tx.dataset.sv) { tx.innerHTML = TAXI; tx.dataset.sv = "1"; }
    var fd = document.querySelector("#patchFoodBtn > span"); if (fd && !fd.dataset.sv) { fd.innerHTML = FOOD; fd.dataset.sv = "1"; }
    var home = document.getElementById("sareeHomePatch");
    if (home && !document.getElementById("sareeAds")) {
      var ads = document.createElement("div"); ads.id = "sareeAds";
      ads.innerHTML =
        '<div class="sad sad1" data-captain-ad="1"><div class="t"><div class="k">سجّل كابتن سريع</div><div class="b">2,000,000 د.ع</div><div class="s">أرباحك الشهرية</div><span class="go">سجّل الآن</span></div>' + CARAD + '</div>' +
        '<div class="sad sad2" data-taxi-ad="1"><div class="t"><div class="k">ويا سريع...</div><div class="b">كلشي ع سريع</div><span class="go" style="color:#1E3A8A">اطلب تكسي الآن</span></div><img class="lg" src="taxi-fast-icon-192.png" alt="سريع"></div>';
      home.appendChild(ads);
    }
  }
  var st = document.createElement("style"); st.textContent = CSS + MAPCSS; document.head.appendChild(st);
  document.addEventListener("click", function (e) {
    var t = e.target; if (t && t.closest && t.closest("[data-taxi-ad]")) { var b = document.getElementById("patchTaxiBtn"); if (b) b.click(); }
  });
  function init() { apply(); setTimeout(apply, 400); setTimeout(apply, 1500); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
