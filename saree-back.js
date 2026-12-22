/* Saree back button: زر الرجوع في الهاتف يرجع صفحة صفحة ثم يخرج من التطبيق (ضغطتان عند الرئيسية) */
(function () {
  "use strict";
  var HOME = "sareeHomePatch";
  var stack = [HOME];
  var lastBack = 0;

  function $(s) { return document.querySelector(s); }
  function toast(m) { try { if (window.SareeApp && SareeApp.toast) SareeApp.toast(m); } catch (_) {} }
  function activeView() { var v = $(".view-section.active"); return v ? v.id : HOME; }

  // نتتبع الصفحات التي يفتحها المستخدم لنعرف الصفحة السابقة
  function track() {
    var cur = activeView();
    if (stack[stack.length - 1] !== cur) {
      var k = stack.lastIndexOf(cur);
      if (k >= 0) stack.length = k + 1; else stack.push(cur);
    }
  }
  try {
    var mo = new MutationObserver(track);
    document.querySelectorAll(".view-section").forEach(function (v) { mo.observe(v, { attributes: true, attributeFilter: ["class"] }); });
  } catch (_) {}

  function showView(id) {
    var home = id === HOME;
    if (home && document.getElementById("pNavHome")) { document.getElementById("pNavHome").click(); return; }
    document.querySelectorAll(".view-section").forEach(function (s) { s.classList.remove("active"); });
    var t = document.getElementById(id); if (t) t.classList.add("active");
  }

  // يعيد true إذا أمكن الرجوع خطوة داخل التطبيق
  function handleBack() {
    // 1) مركز الإشعارات
    var sn = document.getElementById("snOv");
    if (sn) { var b = sn.querySelector(".sn-x"); if (b) b.click(); else sn.remove(); return true; }
    // 2) نوافذ الحساب والإشعار
    var ov = document.getElementById("sgAcc") || document.getElementById("sgNotice");
    if (ov) { ov.remove(); return true; }
    // 3) نوافذ شاشة الطلب (الإلغاء، الدردشة، المفضلة، الخيارات…)
    var mods = document.querySelectorAll(".s-mod.open");
    if (mods.length) { mods[mods.length - 1].classList.remove("open"); return true; }
    // 4) شاشات الخريطة والخصومات
    var scr = $(".saree-overlay-screen.active");
    if (scr) {
      if (scr.id === "sareeCustomerScreen") { var bb = document.getElementById("sBackBtn"); if (bb) { bb.click(); return true; } }
      if (window.SareeApp && SareeApp.closeAllOverlays) SareeApp.closeAllOverlays();
      return true;
    }
    // 5) صفحات التطبيق (الحساب، البطاقات، الدفع لاحقاً…)
    var cur = activeView();
    if (cur !== HOME) {
      stack.pop();
      var prev = stack.length ? stack[stack.length - 1] : HOME;
      if (prev === cur) prev = HOME;
      showView(prev || HOME);
      return true;
    }
    return false;
  }

  function guard() { try { history.pushState({ sareeGuard: 1 }, ""); } catch (_) {} }
  try { history.replaceState({ sareeBase: 1 }, ""); } catch (_) {}
  guard();

  window.addEventListener("popstate", function () {
    if (handleBack()) { guard(); return; }
    var now = Date.now();
    if (now - lastBack < 2500) { try { history.back(); } catch (_) {} return; } // ضغطة ثانية: خروج
    lastBack = now;
    toast("اضغط رجوع مرة أخرى للخروج من التطبيق");
    guard();
  });

  // بعد أن يتفاعل المستخدم نعيد وضع الحارس إن اختفى (بعض المتصفحات تشترط تفاعلاً)
  document.addEventListener("click", function () { if (!(history.state && history.state.sareeGuard)) guard(); }, { once: true, capture: true });
})();
