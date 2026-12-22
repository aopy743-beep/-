/* Saree notifications: in-app center + phone notifications (Notification API via service worker) */
(function () {
  "use strict";
  var App = window.SareeApp = window.SareeApp || {};
  var KEY = "saree_notifs";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "[]") || []; } catch (_) { return []; } }
  function save(l) { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 50))); } catch (_) {} }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }

  var st = document.createElement("style");
  st.textContent = ".sn-ov{position:fixed;inset:0;background:#F4F5F7;z-index:99990;display:flex;flex-direction:column;direction:rtl;font-family:inherit}" +
    ".sn-h{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:#fff;border-bottom:1px solid #ECEEF2;font-weight:900;font-size:16px}" +
    ".sn-x{border:0;background:#F3F4F6;border-radius:12px;padding:8px 14px;font:inherit;font-weight:800;cursor:pointer}" +
    ".sn-b{flex:1;overflow:auto;padding:12px}.sn-it{background:#fff;border-radius:16px;padding:12px 14px;margin-bottom:10px;position:relative}" +
    ".sn-it.u{border:1.5px solid #FDBA74}.sn-t{font-weight:900;font-size:14px;color:#1F2937}.sn-p{font-size:13px;color:#4B5563;margin-top:3px;font-weight:700}" +
    ".sn-d{font-size:11px;color:#9CA3AF;margin-top:6px;font-weight:700}.sn-e{text-align:center;color:#9CA3AF;font-weight:800;margin-top:60px}" +
    ".sn-btn{width:100%;padding:13px;border:0;border-radius:14px;background:#FF6B00;color:#fff;font:inherit;font-weight:900;margin-bottom:10px;cursor:pointer}" +
    ".sn-bd{position:absolute;top:2px;left:50%;margin-left:8px;min-width:16px;height:16px;border-radius:8px;background:#DC2626;color:#fff;font-size:10px;font-weight:900;display:none;align-items:center;justify-content:center;padding:0 4px}";
  document.head.appendChild(st);

  function badge() {
    var n = load().filter(function (x) { return !x.read; }).length;
    var b = document.getElementById("sNotifBadge");
    if (!b) { var nav = document.getElementById("pNavNotify"); if (!nav) return; nav.style.position = "relative"; b = el("span", "sn-bd"); b.id = "sNotifBadge"; nav.appendChild(b); }
    b.textContent = n > 9 ? "9+" : String(n); b.style.display = n ? "flex" : "none";
  }

  function sys(title, body, tag) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    var o = { body: body, tag: tag || undefined, icon: "taxi-fast-icon-192.png", badge: "taxi-fast-icon-192.png", dir: "rtl", lang: "ar", vibrate: [200, 100, 200] };
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(function (r) { return r.showNotification(title, o); }).catch(function () { try { new Notification(title, o); } catch (_) {} });
    } else { try { new Notification(title, o); } catch (_) {} }
  }

  App.notify = function (title, body, key) {
    var l = load();
    if (key && l.some(function (x) { return x.key === key; })) return;
    l.unshift({ id: Date.now() + "" + Math.random().toString(36).slice(2, 6), key: key || "", title: title, body: body || "", ts: Date.now(), read: false });
    save(l); badge(); sys(title, body, key);
    if (document.getElementById("snOv")) render();
  };

  App.requestNotifyPermission = function () {
    if (!("Notification" in window) || Notification.permission !== "default") return Promise.resolve();
    try { return Promise.resolve(Notification.requestPermission()).then(function () { if (document.getElementById("snOv")) render(); }); } catch (_) { return Promise.resolve(); }
  };

  function fmt(ts) { try { return new Date(ts).toLocaleString("ar-IQ", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }); } catch (_) { return ""; } }

  function render() {
    var ov = document.getElementById("snOv"); if (!ov) return;
    var b = ov.querySelector(".sn-b"); b.innerHTML = "";
    if ("Notification" in window && Notification.permission !== "granted") {
      var pb = el("button", "sn-btn", Notification.permission === "denied" ? "الإشعارات محظورة — فعّلها من إعدادات المتصفح" : "🔔 تفعيل إشعارات الهاتف");
      pb.type = "button"; pb.disabled = Notification.permission === "denied";
      pb.onclick = function () { App.requestNotifyPermission(); };
      b.appendChild(pb);
    }
    var l = load();
    if (!l.length) b.appendChild(el("div", "sn-e", "لا توجد إشعارات بعد"));
    l.forEach(function (x) {
      var it = el("div", "sn-it" + (x.read ? "" : " u"));
      it.appendChild(el("div", "sn-t", x.title)); if (x.body) it.appendChild(el("div", "sn-p", x.body));
      it.appendChild(el("div", "sn-d", fmt(x.ts))); b.appendChild(it);
    });
  }

  function open() {
    if (document.getElementById("snOv")) return;
    var ov = el("div", "sn-ov"); ov.id = "snOv";
    var h = el("div", "sn-h"); h.appendChild(el("span", "", "🔔 الإشعارات"));
    var x = el("button", "sn-x", "إغلاق"); x.type = "button";
    x.onclick = function () { var l = load(); l.forEach(function (i) { i.read = true; }); save(l); badge(); ov.remove(); };
    h.appendChild(x); ov.appendChild(h); ov.appendChild(el("div", "sn-b")); document.body.appendChild(ov); render();
  }
  App.openNotifications = open;

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("#pNavNotify")) { e.preventDefault(); e.stopImmediatePropagation(); open(); }
    else if (t.closest("#sOrderBtn")) App.requestNotifyPermission(); // لفتة المستخدم: نطلب إذن الإشعارات عند أول طلب
  }, true);

  if ("serviceWorker" in navigator) { try { navigator.serviceWorker.register("sw.js").catch(function () {}); } catch (_) {} }
  // نطلب إذن الإشعارات عند أول لمسة في التطبيق (يلزم تفاعل المستخدم)، لا عند أول طلب فقط
  document.addEventListener("click", function () { App.requestNotifyPermission(); }, { once: true, capture: true });
  function init() { badge(); setTimeout(badge, 1500); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
