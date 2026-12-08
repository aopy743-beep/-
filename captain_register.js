/* =====================================================================
   تكسي سريع - تسجيل الكابتن (طلب قيد التدقيق ثم تفعيل من الأدمن)
   ضعه بعد saree-captain.js:  <script src="captain-register.js?v=1"></script>
   ===================================================================== */
(function () {
  "use strict";

  var PROVINCES = ["بغداد", "نينوى", "البصرة", "ذي قار", "أربيل", "السليمانية", "دهوك", "كركوك", "الأنبار", "ديالى", "صلاح الدين", "بابل", "كربلاء", "النجف", "واسط", "ميسان", "المثنى", "القادسية"];
  var FILES = [
    ["selfie", "الصورة الشخصية"],
    ["idFront", "الهوية – الوجه الأمامي"],
    ["idBack", "الهوية – الوجه الخلفي"],
    ["residence", "بطاقة السكن"]
  ];
  var REQ_KEY = "saree_cap_req";
  var shots = {}, draft = {}, unsub = null, busy = false, root = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function db() { try { return firebase.apps.length ? firebase.firestore() : null; } catch (e) { return null; } }
  function isActive() { return !!localStorage.getItem("saree_cap_data"); }
  function toast(m) { if (window.SareeApp && SareeApp.toast) SareeApp.toast(m); else alert(m); }

  /* رقم عراقي: يقبل 07xxxxxxxxx أو 7xxxxxxxxx أو +9647xxxxxxxxx ويعيد 10 أرقام تبدأ بـ 7 */
  function normPhone(v) {
    var d = String(v || "").replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/\D/g, "");
    if (d.indexOf("964") === 0) d = d.slice(3);
    if (d.charAt(0) === "0") d = d.slice(1);
    return /^7\d{9}$/.test(d) ? d : null;
  }

  function shrink(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = rej;
      fr.onload = function () {
        var im = new Image();
        im.onerror = rej;
        im.onload = function () {
          var k = Math.min(1, 900 / Math.max(im.width, im.height));
          var c = document.createElement("canvas");
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
          var q = 0.6, out = c.toDataURL("image/jpeg", q);
          while (out.length > 380000 && q > 0.3) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
          res(out);
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  function css() {
    if ($("capRegCss")) return;
    var s = document.createElement("style");
    s.id = "capRegCss";
    s.textContent =
      "#capReg{position:fixed;inset:0;z-index:99999;background:#F4F6FA;overflow:auto;direction:rtl;font-family:inherit;color:#1B2030}" +
      "#capReg .w{max-width:480px;margin:0 auto;padding:16px 16px 40px}" +
      "#capReg h2{font-size:20px;margin:10px 0 4px}#capReg p.s{color:#6B7388;font-size:13px;margin:0 0 14px;line-height:1.7}" +
      "#capReg .c{background:#fff;border:1px solid #E6E9F0;border-radius:18px;padding:16px;margin-top:12px}" +
      "#capReg label{display:block;font-size:13px;font-weight:700;margin:12px 0 6px}" +
      "#capReg input[type=text],#capReg input[type=tel],#capReg select{width:100%;font:inherit;font-size:16px;background:#F1F3F8;border:1px solid #E6E9F0;border-radius:12px;padding:13px;color:#1B2030}" +
      "#capReg .ph{display:flex;direction:ltr;gap:8px}#capReg .ph b{background:#E6E9F0;border-radius:12px;padding:13px;font-size:16px}#capReg .ph input{text-align:left}" +
      "#capReg .pic{display:flex;align-items:center;gap:12px;background:#F1F3F8;border:2px dashed #C9CEDB;border-radius:14px;padding:10px;cursor:pointer}" +
      "#capReg .pic img{width:64px;height:64px;object-fit:cover;border-radius:10px;background:#E6E9F0}#capReg .pic input{display:none}#capReg .pic span{font-size:13px;color:#6B7388}" +
      "#capReg .pic.ok{border-color:#16A34A;border-style:solid}" +
      "#capReg button{width:100%;font:inherit;font-weight:800;font-size:16px;border:0;border-radius:14px;padding:14px;margin-top:14px;background:#E8650A;color:#fff;cursor:pointer}" +
      "#capReg button.g{background:#E6E9F0;color:#1B2030}#capReg button:disabled{opacity:.55}" +
      "#capReg .err{color:#B3261E;font-size:13px;font-weight:700;margin-top:10px;min-height:18px}" +
      "#capReg .big{text-align:center;padding:26px 10px}#capReg .big .i{font-size:54px}" +
      "#capReg .code{font-size:32px;font-weight:900;letter-spacing:3px;background:#FFF1E6;color:#E8650A;border-radius:14px;padding:14px;margin:14px 0;direction:ltr}" +
      "#capReg .tag{display:inline-block;font-size:13px;font-weight:800;padding:5px 14px;border-radius:99px}";
    document.head.appendChild(s);
  }

  function shell(inner, showClose) {
    css();
    if (!root) { root = document.createElement("div"); root.id = "capReg"; document.body.appendChild(root); }
    root.innerHTML = '<div class="w">' + (showClose === false ? "" : '<button type="button" class="g" id="crClose" style="margin:0 0 6px;padding:10px;width:auto">✕ إغلاق</button>') + inner + "</div>";
    var cl = $("crClose"); if (cl) cl.onclick = close;
  }
  function close() { if (unsub) { unsub(); unsub = null; } if (root) { root.remove(); root = null; } }

  /* ---------- نموذج التسجيل ---------- */
  function renderForm(pre) {
    pre = pre || {};
    var h = '<h2>تسجيل كابتن جديد</h2><p class="s">املأ البيانات وأرفق الصور المطلوبة. سيُراجع الأدمن طلبك ويفعّل حسابك ثم يزوّدك بكود الحساب.</p><div class="c">' +
      '<label for="crName">الاسم الرباعي</label><input type="text" id="crName" autocomplete="name" placeholder="الاسم واسم الأب والجد واللقب" value="' + esc(pre.name || draft.name || "") + '">' +
      '<label for="crPhone">رقم الهاتف (واتساب)</label><div class="ph"><input type="tel" id="crPhone" inputmode="tel" placeholder="7XX XXX XXXX" value="' + esc(pre.phone ? pre.phone.replace(/^0/, "") : draft.phone || "") + '"><b>+964</b></div>' +
      '<label for="crProv">المحافظة</label><select id="crProv"><option value="">اختر المحافظة</option>' +
      PROVINCES.map(function (p) { return '<option' + ((pre.province || draft.province) === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select>" +
      '<label for="crCar">نوع السيارة</label><input type="text" id="crCar" placeholder="مثال: النترا 2021" value="' + esc(pre.car || draft.car || "") + '">' +
      '<label for="crPlate">رقم اللوحة</label><input type="text" id="crPlate" placeholder="مثال: 45210 بغداد" value="' + esc(pre.plate || draft.plate || "") + '">';
    FILES.forEach(function (f) {
      h += '<label>' + f[1] + '</label><label class="pic' + (shots[f[0]] ? " ok" : "") + '" id="pic_' + f[0] + '" style="font-weight:400;margin:0">' +
        '<input type="file" accept="image/*" data-k="' + f[0] + '"><img alt="" ' + (shots[f[0]] ? 'src="' + shots[f[0]] + '"' : 'src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="') + '"><span>' + (shots[f[0]] ? "تم اختيار الصورة ✓ (اضغط للتغيير)" : "اضغط لالتقاط صورة أو اختيارها") + "</span></label>";
    });
    h += '<div class="err" id="crErr"></div><button type="button" id="crSend">إرسال الطلب للتدقيق</button>' +
      '<button type="button" class="g" id="crPrev">لدي طلب سابق، أريد معرفة حالته</button></div>';
    shell(h);

    root.querySelectorAll("input[type=file]").forEach(function (inp) {
      inp.onchange = function () {
        var k = inp.getAttribute("data-k"), f = inp.files && inp.files[0];
        if (!f) return;
        saveDraft();
        shrink(f).then(function (d) { shots[k] = d; renderForm(pre); }).catch(function () { $("crErr").textContent = "تعذر قراءة الصورة، جرّب صورة أخرى"; });
      };
    });
    $("crSend").onclick = submit;
    $("crPrev").onclick = function () {
      var p = normPhone(prompt("اكتب رقم هاتفك المسجل في الطلب"));
      if (!p) return toast("رقم غير صحيح");
      localStorage.setItem(REQ_KEY, "req_0" + p); watch("req_0" + p);
    };
  }
  function saveDraft() { draft = { name: ($("crName") || {}).value, phone: ($("crPhone") || {}).value, province: ($("crProv") || {}).value, car: ($("crCar") || {}).value, plate: ($("crPlate") || {}).value }; }

  async function submit() {
    if (busy) return;
    saveDraft();
    var err = $("crErr"), name = String(draft.name || "").trim().replace(/\s+/g, " "), p = normPhone(draft.phone);
    if (name.split(" ").length < 4) return (err.textContent = "اكتب الاسم الرباعي كاملاً (أربعة أسماء)");
    if (!p) return (err.textContent = "اكتب رقماً عراقياً صحيحاً: 7XX XXX XXXX بعد +964");
    if (!draft.province) return (err.textContent = "اختر المحافظة");
    var car = String(draft.car || "").trim(), plate = String(draft.plate || "").trim();
    if (car.length < 2) return (err.textContent = "اكتب نوع السيارة");
    for (var i = 0; i < FILES.length; i++) if (!shots[FILES[i][0]]) return (err.textContent = "أرفق: " + FILES[i][1]);
    var d = db();
    if (!d) return (err.textContent = "تعذر الاتصال بالخادم");

    busy = true; $("crSend").disabled = true; $("crSend").textContent = "جاري الإرسال...";
    var id = "req_0" + p, ref = d.collection("captain_requests").doc(id), b = d.batch();
    b.set(ref, { name: name, phone: "0" + p, phoneIntl: "+964" + p, province: draft.province, car: car.slice(0, 40), plate: plate.slice(0, 30), status: "pending", createdAt: Date.now() });
    FILES.forEach(function (f) { b.set(ref.collection("files").doc(f[0]), { data: shots[f[0]] }); });
    try {
      await b.commit();
      localStorage.setItem(REQ_KEY, id);
      shots = {}; draft = {};
      watch(id);
    } catch (e) {
      busy = false;
      var m = e && e.code === "permission-denied" ? "يوجد طلب سابق لهذا الرقم. اضغط «لدي طلب سابق» لمعرفة حالته." : "تعذر إرسال الطلب، تحقق من الاتصال وحاول مجدداً";
      renderForm(); $("crErr").textContent = m;
    }
    busy = false;
  }

  /* ---------- متابعة حالة الطلب ---------- */
  function watch(id) {
    if (unsub) unsub();
    shell('<div class="big"><div class="i">⏳</div><p class="s">جاري تحميل حالة الطلب...</p></div>');
    var d = db();
    if (!d) return;
    unsub = d.collection("captain_requests").doc(id).onSnapshot(function (s) {
      if (!s.exists) { localStorage.removeItem(REQ_KEY); renderForm(); return; }
      renderStatus(s.data());
    }, function () { shell('<div class="big"><div class="i">⚠️</div><p class="s">تعذر تحميل حالة الطلب، حاول لاحقاً</p></div>'); });
  }

  function renderStatus(r) {
    var info = '<p class="s"><b>' + esc(r.name) + "</b><br>" + esc(r.phoneIntl) + " • " + esc(r.province) + (r.car ? "<br>" + esc(r.car) + (r.plate ? " • " + esc(r.plate) : "") : "") + "</p>";
    if (r.status === "approved") {
      shell('<div class="big"><div class="i">✅</div><h2>تم تفعيل حسابك</h2>' + info +
        '<div class="p s">كود حسابك</div><div class="code" id="crCode">' + esc(r.captainCode) + '</div>' +
        '<p class="s">احتفظ بهذا الكود. يمكنك الآن الدخول إلى حساب الكابتن.</p><button type="button" id="crGo">الدخول إلى حسابي</button></div>', false);
      $("crGo").onclick = function () { activate(r); };
    } else if (r.status === "rejected") {
      shell('<div class="big"><div class="i">❌</div><h2>تم رفض الطلب</h2>' + info +
        '<p class="s">' + (r.reason ? "السبب: " + esc(r.reason) : "يرجى مراجعة بياناتك وصورك وإعادة الإرسال.") + '</p><button type="button" id="crAgain">تعديل البيانات وإعادة الإرسال</button></div>');
      $("crAgain").onclick = function () { if (unsub) { unsub(); unsub = null; } renderForm(r); };
    } else {
      shell('<div class="big"><div class="i">⏳</div><h2>طلبك قيد التدقيق</h2>' + info +
        '<span class="tag" style="background:#FEF3C7;color:#92400E">بانتظار موافقة الأدمن</span>' +
        '<p class="s" style="margin-top:14px">سنراجع بياناتك وصورك، وعند التفعيل يظهر لك كود الحساب هنا. قد نتواصل معك عبر واتساب على نفس الرقم.</p></div>');
    }
  }

  function activate(r) {
    var cap = { name: r.name, phone: r.phone, car: r.car || "", plate: r.plate || "", province: r.province || "", code: r.captainCode, status: "active" };
    localStorage.setItem("saree_cap_data", JSON.stringify(cap));
    close();
    if (typeof window.enterCaptainDashboard === "function") window.enterCaptainDashboard(cap); else location.reload();
  }

  function open() {
    if (isActive()) return false;
    var id = localStorage.getItem(REQ_KEY);
    if (id) watch(id); else renderForm();
    return true;
  }
  window.SareeRegister = { open: open };

  /* ربط آمن: نلفّ دالتين موجودتين في التطبيق دون المساس بباقي الأزرار.
     إن كان الكابتن مفعّلاً (saree_cap_data موجود) يعمل التطبيق كما كان تماماً. */
  var origOpen = window.openCaptainSection;
  window.openCaptainSection = function () {
    if (isActive() && typeof origOpen === "function") return origOpen.apply(this, arguments);
    return open();
  };
  var origNav = window.navigateToView;
  if (typeof origNav === "function") {
    window.navigateToView = function (viewId) {
      if (viewId === "captainRegisterView" && !isActive()) return open();
      return origNav.apply(this, arguments);
    };
  }
})();
