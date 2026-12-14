/* Saree customer gate: first-run customer registration + "coming soon" / captain notices */
(function () {
  "use strict";
  var REG_KEY = "saree_customer_reg";
  var CSS = ".sg-ov{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;direction:rtl;font-family:inherit}" +
    ".sg-box{background:#fff;border-radius:22px;padding:22px 18px;width:100%;max-width:360px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.25)}" +
    ".sg-ico{font-size:40px;margin-bottom:6px}.sg-t{font-size:17px;font-weight:900;color:#1F2937;margin:0 0 8px}" +
    ".sg-p{font-size:14px;font-weight:700;color:#4B5563;line-height:1.7;margin:0 0 14px}" +
    ".sg-in{width:100%;box-sizing:border-box;padding:13px;border:1.5px solid #E5E7EB;border-radius:14px;font-size:15px;font-weight:700;margin-bottom:10px;text-align:right;font-family:inherit}" +
    ".sg-in:focus{outline:none;border-color:#FF6B00}.sg-btn{width:100%;padding:14px;border:0;border-radius:14px;background:#FF6B00;color:#fff;font-size:16px;font-weight:900;font-family:inherit;cursor:pointer}" +
    ".sg-err{color:#DC2626;font-size:12px;font-weight:800;min-height:16px;margin-bottom:6px}";
  var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function notice(icon, title, msg) {
    if (document.getElementById("sgNotice")) return;
    var ov = el("div", "sg-ov"); ov.id = "sgNotice";
    var box = el("div", "sg-box");
    box.appendChild(el("div", "sg-ico", icon));
    box.appendChild(el("h3", "sg-t", title));
    box.appendChild(el("p", "sg-p", msg));
    var b = el("button", "sg-btn", "حسناً"); b.type = "button";
    b.onclick = function () { ov.remove(); };
    box.appendChild(b); ov.appendChild(box);
    ov.addEventListener("click", function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
  }

  var CAPTAIN_SEL = "#patchCaptainBtn,[data-captain-ad]";
  var SOON_SEL = "#patchLaterBtn,#patchCardsBtn,#accGoCardsRow,#anGoCards,#aGoCards";
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest(CAPTAIN_SEL)) {
      e.preventDefault(); e.stopImmediatePropagation();
      notice("🛞", "تسجيل الكابتن", "لتسجيل كابتن، قم بتنزيل تطبيق «سريع (كابتن)» من متجر التطبيقات في هاتفك.");
    } else if (t.closest(SOON_SEL)) {
      e.preventDefault(); e.stopImmediatePropagation();
      notice("🚀", "تحديث قادم", "هذه الخدمة سيتوفر قريباً.");
    }
  }, true);

  function getReg() { try { return JSON.parse(localStorage.getItem(REG_KEY) || "null"); } catch (_) { return null; } }
  function uid() {
    var u = localStorage.getItem("saree_user_uid");
    if (!u) { u = "usr_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7); localStorage.setItem("saree_user_uid", u); }
    return u;
  }
  function normPhone(v) {
    var d = String(v || "").replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/\D/g, "");
    if (d.indexOf("964") === 0) d = "0" + d.slice(3);
    return /^07\d{9}$/.test(d) ? d : "";
  }
  function saveToCloud(p) {
    try {
      if (window.firebase && firebase.apps && firebase.apps.length && firebase.firestore) {
        firebase.firestore().collection("users").doc(uid()).set({ name: p.name, phone: p.phone, role: "customer", createdAt: p.at }, { merge: true }).catch(function () {});
      }
    } catch (_) {}
  }
  function applyName(p) {
    var n = document.getElementById("patchAccName"); if (n && p) n.textContent = p.name;
  }

  function registerScreen(prefill) {
    var ov = el("div", "sg-ov"); ov.id = "sgReg";
    var box = el("div", "sg-box");
    box.appendChild(el("div", "sg-ico", "🚖"));
    box.appendChild(el("h3", "sg-t", prefill ? "تعديل بياناتي" : "أهلاً بك في سريع"));
    box.appendChild(el("p", "sg-p", prefill ? "حدّث اسمك ورقم هاتفك" : "سجّل كزبون للمتابعة"));
    var name = el("input", "sg-in"); name.type = "text"; name.placeholder = "الاسم"; name.maxLength = 40; name.autocomplete = "name";
    var phone = el("input", "sg-in"); phone.type = "tel"; phone.placeholder = "رقم الهاتف (07XXXXXXXXX)"; phone.maxLength = 14; phone.inputMode = "numeric"; phone.autocomplete = "tel";
    if (prefill) { name.value = prefill.name || ""; phone.value = prefill.phone || ""; }
    var err = el("div", "sg-err");
    var b = el("button", "sg-btn", prefill ? "حفظ" : "تسجيل كزبون"); b.type = "button";
    b.onclick = function () {
      var n = name.value.trim(), p = normPhone(phone.value);
      if (n.length < 2) { err.textContent = "يرجى إدخال الاسم"; return; }
      if (!p) { err.textContent = "رقم الهاتف غير صحيح"; return; }
      var reg = { name: n, phone: p, at: (prefill && prefill.at) || Date.now() };
      try { localStorage.setItem(REG_KEY, JSON.stringify(reg)); } catch (_) {}
      saveToCloud(reg); applyName(reg); ov.remove();
      var A = window.SareeApp || {};
      if (!prefill) { if (A.notify) A.notify("🎉 أهلاً بك في سريع", "خصم 30% على أول رحلة لك يُطبَّق تلقائياً", "welcome"); if (A.requestNotifyPermission) A.requestNotifyPermission(); }
      if (A.refreshFirstRide) A.refreshFirstRide();
    };
    [name, phone, err, b].forEach(function (x) { box.appendChild(x); });
    if (prefill) { var c = el("button", "sg-btn", "إلغاء"); c.type = "button"; c.style.cssText = "background:#F3F4F6;color:#374151;margin-top:8px"; c.onclick = function () { ov.remove(); }; box.appendChild(c); }
    ov.appendChild(box); document.body.appendChild(ov);
  }

  function accountScreen() {
    if (document.getElementById("sgAcc")) return;
    var reg = getReg() || { name: "مستخدم تكسي سريع", phone: "" };
    var ov = el("div", "sg-ov"); ov.id = "sgAcc";
    var box = el("div", "sg-box");
    box.appendChild(el("div", "sg-ico", "👤"));
    box.appendChild(el("h3", "sg-t", reg.name));
    box.appendChild(el("p", "sg-p", "حساب زبون • بغداد" + (reg.phone ? "\n" + reg.phone : "")));
    box.querySelector(".sg-p").style.whiteSpace = "pre-line";
    function btn(txt, light, fn) { var x = el("button", "sg-btn", txt); x.type = "button"; if (light) x.style.cssText = "background:#FFF4EC;color:#E56509;margin-top:8px"; else x.style.marginTop = "8px"; x.onclick = fn; box.appendChild(x); }
    btn("🚖 حجز رحلة تكسي", false, function () { ov.remove(); });
    btn("✏️ تعديل بياناتي", true, function () { ov.remove(); registerScreen(getReg()); });
    btn("💳 المحفظة والبطاقات", true, function () { notice("🚀", "تحديث قادم", "هذه الخدمة سيتوفر قريباً."); });
    btn("إغلاق", true, function () { ov.remove(); });
    ov.addEventListener("click", function (e) { if (e.target === ov) ov.remove(); });
    ov.appendChild(box); document.body.appendChild(ov);
  }
  window.SareeApp = window.SareeApp || {};
  window.SareeApp.openAccountScreen = accountScreen;

  function init() {
    var reg = getReg();
    if (reg) { applyName(reg); setTimeout(function () { applyName(reg); }, 1500); saveToCloud(reg); }
    else registerScreen();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
