/* زر «تتبع الكابتن»: داخل التطبيق أو في أي برنامج ملاحة على الهاتف */
(function () {
  function close() { var o = document.getElementById("sTrackPick"); if (o) o.remove(); }
  function open(lat, lng) {
    close();
    var ov = document.createElement("div"); ov.id = "sTrackPick"; ov.dir = "rtl";
    ov.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.5);display:flex;align-items:flex-end";
    var panel = document.createElement("div");
    panel.style.cssText = "width:100%;background:#fff;border-radius:22px 22px 0 0;padding:18px 16px 24px";
    panel.innerHTML = '<h3 style="margin:0 0 12px;text-align:center;color:#111827">كيف تريد تتبع الكابتن؟</h3>';
    var at = lat + "," + lng;
    function item(text, href, color, fn) {
      var a = document.createElement("a"); a.textContent = text;
      a.style.cssText = "display:block;text-align:center;padding:14px;margin-top:8px;border-radius:14px;font-weight:800;text-decoration:none;cursor:pointer;" + color;
      if (href) { a.href = href; if (/^https/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } }
      a.addEventListener("click", function () { if (fn) fn(); setTimeout(close, 100); });
      panel.appendChild(a);
    }
    var gray = "background:#F3F4F6;color:#111827";
    item("📍 داخل التطبيق", "", "background:#FF6B00;color:#fff", function () {
      if (window.SareeApp && SareeApp.followCaptain) SareeApp.followCaptain();
    });
    // رابط geo يجعل أندرويد يعرض كل برامج الملاحة المثبتة
    if (/Android/i.test(navigator.userAgent)) item("📱 اختر برنامج ملاحة من الهاتف", "geo:" + at + "?q=" + at + "(" + encodeURIComponent("الكابتن") + ")", gray);
    item("خرائط Google", "https://www.google.com/maps/search/?api=1&query=" + at, gray);
    item("Waze", "https://waze.com/ul?ll=" + at + "&navigate=yes", gray);
    item("إلغاء", "", "color:#6B7280");
    ov.appendChild(panel);
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#sCapNav");
    if (!b) return;
    e.preventDefault();
    if (b.dataset.ll) { var p = b.dataset.ll.split(","); open(p[0], p[1]); }
  }, true);
})();
