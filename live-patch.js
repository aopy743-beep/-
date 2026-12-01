document.addEventListener("DOMContentLoaded", function () {
  const RIDES_COL = "طلبات_الركوب";
  const CAPTAINS_COL = "captains";
  const BAGHDAD = [33.3152, 44.3661];

  let liveCarPin = null;
  let lastOrderCount = -1;
  let screenLock = null;

  function getFirebaseDb() {
    if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length > 0) {
      return firebase.firestore();
    }
    return null;
  }

  function playAlertBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.4);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch (_) {}
  }

  async function lockScreenOn() {
    try {
      if ("wakeLock" in navigator && !screenLock) {
        screenLock = await navigator.wakeLock.request("screen");
      }
    } catch (_) {}
  }

  // 1. تفعيل زر "اطلب الرحلة الآن" لإرسال الطلب فوراً للسحابة
  function enableLiveOrderSending() {
    const customerView = document.getElementById("customerView");
    if (!customerView) return;

    if (window.map) {
      window.map.on("click", function (e) {
        if (e && e.latlng) {
          window.__clickedDropoff = [Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))];
        }
      });
    }

    customerView.addEventListener("click", async function (e) {
      const btn = e.target.closest("button");
      if (!btn) return;
      const label = (btn.textContent || "").trim();
      if (!label.includes("اطلب الرحلة الآن")) return;

      const db = getFirebaseDb();
      if (!db) return;

      const inputs = Array.from(customerView.querySelectorAll("input"));
      const fromTxt = (inputs[0]?.value || "بغداد - موقعي الحالي").trim();
      const toTxt = (inputs[1]?.value || "وجهة محددة على الخريطة").trim();

      let fare = 4000;
      const fareEl = document.getElementById("fareAmount");
      if (fareEl) {
        const parsed = Number((fareEl.textContent || "").replace(/[^\d]/g, ""));
        if (parsed > 0) fare = parsed;
      }

      let pickCoords = window.pickupLatLng || window.sareePickupCoords || [...BAGHDAD];
      let dropCoords = window.dropoffLatLng || window.sareeDropoffCoords || window.__clickedDropoff || [33.3406, 44.3955];

      if (navigator.geolocation && !window.pickupLatLng) {
        try {
          const pos = await new Promise((res, rej) =>
            navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 3000 })
          );
          pickCoords = [Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6))];
        } catch (_) {}
      }

      const payMethodEl = document.getElementById("ridePaymentMethod");
      const payMethod = payMethodEl ? payMethodEl.value : "cash";
      const uid = localStorage.getItem("saree_user_uid") || ("usr_" + Date.now());

      const orderData = {
        "معرف العميل": uid,
        "من": fromTxt,
        "إلى": toTxt,
        "رقم الأجرة": fare,
        fareText: fare.toLocaleString() + " د.ع",
        "طريقة الدفع": payMethod === "wallet" ? "المحفظة" : "نقداً",
        "الحالة": "معلق",
        status: "pending",
        "المرحلة": "pending",
        "وصف المرحلة": "1️⃣ بانتظار قبول الكابتن",
        "إحداثيات العميل": pickCoords,
        "إحداثيات نقطة الإسقاط": dropCoords,
        "الطابع الزمني": Date.now()
      };

      try {
        const docRef = await db.collection(RIDES_COL).add(orderData);
        localStorage.setItem("saree_active_customer_ride_id", docRef.id);
        trackCaptainLive(docRef.id);
      } catch (err) {
        console.error("خطأ في إرسال الطلب:", err);
      }
    }, true);
  }

  // 2. تحريك أيقونة الكابتن الحية على خريطة الزبون
  function trackCaptainLive(rideId) {
    const db = getFirebaseDb();
    if (!db || !rideId) return;

    db.collection(RIDES_COL).doc(rideId).onSnapshot((doc) => {
      if (!doc.exists) return;
      const d = doc.data();

      if (Array.isArray(d.captainLiveCoords) && d.captainLiveCoords.length === 2 && window.map && typeof L !== "undefined") {
        const [lat, lng] = d.captainLiveCoords;
        if (!liveCarPin) {
          const icon = L.divIcon({
            className: "",
            html: `<div style="font-size:22px;line-height:1;">🚖</div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          });
          liveCarPin = L.marker([lat, lng], { icon }).addTo(window.map);
        } else {
          liveCarPin.setLatLng([lat, lng]);
        }
        window.map.panTo([lat, lng]);
      }
    });
  }

  // 3. بث إحداثيات الكابتن الحية وتنبيهه صوتياً عند وصول طلب جديد
  function enableCaptainLiveRadar() {
    const db = getFirebaseDb();
    if (!db) return;

    db.collection(RIDES_COL).where("status", "==", "pending").onSnapshot((snap) => {
      if (lastOrderCount !== -1 && snap.size > lastOrderCount) {
        playAlertBeep();
      }
      lastOrderCount = snap.size;
    });

    if ("geolocation" in navigator) {
      navigator.geolocation.watchPosition(
        async (pos) => {
          const coords = [Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6))];
          const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
          if (!cap) return;

          lockScreenOn();
          const cleanPhone = String(cap.phone || "").replace(/[^\d]/g, "");
          if (cleanPhone.length >= 6) {
            db.collection(CAPTAINS_COL).doc("cap_" + cleanPhone).set({
              liveCoords: coords,
              isOnline: true,
              lastSeen: Date.now()
            }, { merge: true }).catch(() => {});
          }

          const activeSnap = await db.collection(RIDES_COL)
            .where("captainPhone", "==", cap.phone)
            .where("status", "in", ["accepted", "in_progress"])
            .limit(1)
            .get();

          activeSnap.forEach((doc) => {
            doc.ref.update({ captainLiveCoords: coords }).catch(() => {});
          });
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 5000 }
      );
    }
  }

  setTimeout(() => {
    enableLiveOrderSending();
    enableCaptainLiveRadar();
    const savedRide = localStorage.getItem("saree_active_customer_ride_id");
    if (savedRide) trackCaptainLive(savedRide);
  }, 1500);
});
                                                           
