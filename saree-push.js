/* إشعارات سريع: يحفظ رمز الجهاز ويبلّغ الخادم بالأحداث */
(function () {
  "use strict";
  // شريط تشخيص مؤقت أعلى الشاشة
  function note(text) {
    var d = document.createElement("div");
    d.textContent = text;
    d.style.cssText = "position:fixed;left:8px;right:8px;top:90px;z-index:99999;background:#111827;color:#fff;padding:12px;border-radius:12px;font-size:14px;text-align:center;direction:rtl";
    (document.body || document.documentElement).appendChild(d);
    setTimeout(function () { d.remove(); }, 9000);
  }
  var SERVER = "https://saree-push.netlify.app/.netlify/functions/push";
  var token = "", saved = "", duty = true, owner = function () { return ""; };

  function save() {
    var id = owner(), key = id + token + duty;
    if (!token || !/^(cap|c)_[0-9]{10,13}$/.test(id) || key === saved || !window.firebase || !firebase.apps.length) return;
    saved = key;
    firebase.firestore().collection("push_tokens").doc(id).set({ token: token, on: duty, ts: Date.now() })
      .catch(function () { saved = ""; });
  }

  function send(event, id, after) {
    if (!SERVER || !id) return Promise.resolve();
    return fetch(SERVER, { method: "POST", keepalive: true, headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: event, id: id, after: after }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.next) return send(event, id, j.next); })
      .catch(function () {});
  }

  // تنبيها «وصل الكابتن» و«بدأت الرحلة» يُرسلان عند حفظ وقتهما في الرحلة
  var hooked = false;
  function hook() {
    var D = window.firebase && firebase.firestore && firebase.firestore.DocumentReference;
    if (hooked || !D) return;
    hooked = true;
    var update = D.prototype.update;
    D.prototype.update = function (data) {
      var ref = this;
      return update.apply(ref, arguments).then(function (v) {
        if (data && ref.parent.id === "rides") {
          if (data.arrivedAt) send("ride_arrived", ref.id);
          if (data.startedAt) send("ride_started", ref.id);
        }
        return v;
      });
    };
  }

  function init(getOwner) {
    hook();
    owner = getOwner;
    var P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
    if (!P) return; // المتصفح العادي: لا إشعارات أصلية
    P.addListener("registrationError", function (e) { note("فشل تسجيل الإشعارات: " + ((e && e.error) || "")); });
    P.addListener("pushNotificationReceived", function (n) { note("📩 استلم التطبيق: " + ((n && n.title) || "")); });
    if (P.createChannel) Promise.resolve(P.createChannel({ id: "saree", name: "تنبيهات سريع", importance: 5, visibility: 1, vibration: true })).catch(function () {});
    var perm = "؟";
    setTimeout(function () { note("إشعارات: الإذن " + perm + " · الرمز " + (token ? "موجود" : "غير موجود")); }, 6000);
    P.addListener("registration", function (t) { token = t.value; save(); });
    P.requestPermissions().then(function (r) { perm = r.receive; if (r.receive === "granted") P.register(); }).catch(function () { perm = "خطأ"; });
    setInterval(save, 5000);
  }

  window.SareePush = { init: init, send: send, duty: function (on) { duty = !!on; save(); } };
})();
