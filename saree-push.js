/* إشعارات سريع: يحفظ رمز الجهاز ويبلّغ الخادم بالأحداث */
(function () {
  "use strict";
  var SERVER = ""; // ضع هنا رابط الـ Worker مثل https://saree-push.NAME.workers.dev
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

  function init(getOwner) {
    owner = getOwner;
    var P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
    if (!P) return; // المتصفح العادي: لا إشعارات أصلية
    P.addListener("registration", function (t) { token = t.value; save(); });
    P.requestPermissions().then(function (r) { if (r.receive === "granted") P.register(); });
    setInterval(save, 5000);
  }

  window.SareePush = { init: init, send: send, duty: function (on) { duty = !!on; save(); } };
})();
