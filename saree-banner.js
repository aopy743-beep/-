/* المساحة الإعلانية في الرئيسية: يتحكم بها المدير من مستند settings/ads */
(function () {
  var KEY = "saree_ad_slot", list = [], i = 0, box = null, listening = false;
  function safeLink(u) { return /^(https?:\/\/|tel:)/i.test(u || "") ? u : ""; }
  function draw() {
    var home = document.getElementById("homeView"); if (!home) return;
    if (!box) {
      box = document.createElement("a"); box.id = "sareeAdSlot"; box.dir = "rtl"; box.target = "_blank"; box.rel = "noopener";
      box.style.cssText = "display:none;margin:14px 14px 0;border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,.08);text-decoration:none;color:#111827";
    }
    var next = document.getElementById("sareeAds");
    // نضعه داخل الرئيسية الجديدة مباشرة فوق البنرات
    if (!next) return;
    if (box.nextSibling !== next) next.parentNode.insertBefore(box, next);
    var ad = list[i % (list.length || 1)];
    if (!ad) { box.style.display = "none"; return; }
    box.style.display = "block"; box.textContent = "";
    if (/^(data:image\/|https:\/\/)/.test(ad.image || "")) {
      var img = document.createElement("img"); img.src = ad.image; img.alt = ad.title || "إعلان";
      img.style.cssText = "display:block;width:100%;aspect-ratio:2/1;object-fit:cover"; box.appendChild(img);
    }
    [[ad.title, "font-weight:800;font-size:15px"], [ad.text, "color:#4B5563;font-size:13px"]].forEach(function (x) {
      if (!x[0]) return;
      var d = document.createElement("div"); d.textContent = x[0]; d.style.cssText = "padding:8px 14px 0;" + x[1]; box.appendChild(d);
    });
    if (ad.title || ad.text) box.lastChild.style.paddingBottom = "10px";
    var link = safeLink(ad.link);
    if (link) box.href = link; else box.removeAttribute("href");
  }
  function use(ads) { list = (ads || []).filter(function (a) { return a && a.active && (a.image || a.title || a.text); }); i = 0; draw(); }
  try { use(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch (e) {}
  setInterval(function () {
    if (listening || !window.firebase || !firebase.apps.length || !firebase.firestore) return;
    listening = true;
    firebase.firestore().collection("settings").doc("ads").onSnapshot(function (s) {
      var ads = (s.exists && s.data().items) || [];
      try { localStorage.setItem(KEY, JSON.stringify(ads)); } catch (e) {}
      use(ads);
    }, function () { listening = false; });
  }, 1500);
  setInterval(function () { if (list.length > 1) { i++; draw(); } }, 6000);
  setTimeout(draw, 800); setTimeout(draw, 2500);
})();
