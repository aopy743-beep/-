  // =========================================================================
  // 3. إدارة المحفظة والكرتات والخصم والتحذير والتحويل
  // =========================================================================
  let lastPaidTrip = null;

  function getLocalWallet() {
    return {
      balance: Number(localStorage.getItem("saree_wallet_balance") || 0),
      vouchers: JSON.parse(localStorage.getItem("saree_vouchers_db") || "[]"),
      history: JSON.parse(localStorage.getItem("saree_wallet_history") || "[]")
    };
  }

  function saveLocalWallet(w) {
    localStorage.setItem("saree_wallet_balance", String(w.balance));
    localStorage.setItem("saree_vouchers_db", JSON.stringify(w.vouchers));
    localStorage.setItem("saree_wallet_history", JSON.stringify(w.history));
  }

  function getLocalCaptainWallet() {
    return JSON.parse(localStorage.getItem("saree_cap_wallet") || '{"balance":0,"history":[]}');
  }

  function saveLocalCaptainWallet(w) {
    localStorage.setItem("saree_cap_wallet", JSON.stringify(w));
  }

  function getLocalOwnerLedger() {
    return JSON.parse(localStorage.getItem("saree_owner_ledger") || '{"balance":0,"sales":[]}');
  }

  function saveLocalOwnerLedger(ledger) {
    localStorage.setItem("saree_owner_ledger", JSON.stringify(ledger));
  }

  function buildInsufficientWarningText(selectedAmount, availableBal) {
    if (availableBal <= 0) {
      return `⚠️ تحذير: لا تملك أي رصيد في المحفظة حالياً (الرصيد: 0 د.ع) لشراء كرت بقيمة ${selectedAmount.toLocaleString()} د.ع.`;
    }
    return `⚠️ تحذير: رصيد المحفظة الحالي (${availableBal.toLocaleString()} د.ع) لا يغطي سعر الكرت (${selectedAmount.toLocaleString()} د.ع).`;
  }

  function syncWalletWarningState() {
    const tierSelect = document.getElementById("capVoucherTier");
    const selectedAmount = Number(tierSelect ? tierSelect.value : 5000);
    const availableBal = getActivePurchaseWalletBalance();
    const badge = document.getElementById("capWalletBalanceBadge");
    const warnBox = document.getElementById("walletLowWarningBox");

    if (badge) {
      badge.textContent = `رصيد المحفظة: ${availableBal.toLocaleString()} د.ع`;
    }
    if (warnBox) {
      if (availableBal < selectedAmount) {
        warnBox.textContent = buildInsufficientWarningText(selectedAmount, availableBal);
        warnBox.style.display = "block";
      } else {
        warnBox.style.display = "none";
        warnBox.textContent = "";
      }
    }
  }

  function renderHistoryList(items) {
    const histEl = document.getElementById("walletHistoryList");
    if (!histEl) return;
    if (!items || items.length === 0) {
      histEl.innerHTML = `<p style="font-size:12px;color:#6B7280;">لا توجد حركات مالية حتى الآن.</p>`;
      return;
    }
    histEl.innerHTML = items.map(item => `
      <div class="saree-row-item">
        <div>
          <strong style="font-size:13px;display:block;">${item.title}</strong>
          <span style="font-size:11px;color:#6B7280;">${item.dateStr || item.date || ""}</span>
        </div>
        <strong style="font-size:13px;color:${item.type === "in" ? "#16A34A" : "#DC2626"};">
          ${item.type === "in" ? "+" : "-"}${Number(item.amount).toLocaleString()} د.ع
        </strong>
      </div>
    `).join("");
  }

  async function refreshWalletDisplays() {
    const badge = document.getElementById("walletSyncBadge");
    const balDisplay = document.getElementById("walletBalanceDisplay");
    const hintEl = document.getElementById("liveWalletHint");
    const cloudDb = await ensureFirestore();

    if (cloudDb) {
      if (badge) badge.textContent = "متصل بالسحابة ✓";
      const userId = getUserId();
      const capId = getCaptainWalletId();

      cloudDb.collection("wallets").doc(userId).onSnapshot((doc) => {
        const bal = doc.exists ? Number(doc.data().balance || 0) : 0;
        currentUserBalance = bal;
        if (balDisplay) balDisplay.textContent = bal.toLocaleString() + " د.ع";
        if (hintEl) hintEl.textContent = `رصيد المحفظة: ${bal.toLocaleString()} د.ع`;
        syncWalletWarningState();
      });

      cloudDb.collection("captain_wallets").doc(capId).onSnapshot((doc) => {
        const capBal = doc.exists ? Number(doc.data().balance || 0) : 0;
        currentCaptainBalance = capBal;
        syncWalletWarningState();
      });

      cloudDb.collection("wallets").doc(userId).collection("transactions")
        .orderBy("timestamp", "desc").limit(20).onSnapshot((snap) => {
          renderHistoryList(snap.docs.map(d => d.data()));
        });
    } else {
      if (badge) badge.textContent = "وضع محلي";
      const local = getLocalWallet();
      const capLocal = getLocalCaptainWallet();
      currentUserBalance = Number(local.balance || 0);
      currentCaptainBalance = Number(capLocal.balance || 0);
      if (balDisplay) balDisplay.textContent = currentUserBalance.toLocaleString() + " د.ع";
      if (hintEl) hintEl.textContent = `رصيد المحفظة: ${currentUserBalance.toLocaleString()} د.ع`;
      syncWalletWarningState();
      renderHistoryList(local.history.slice().reverse());
    }
  }

  function showSinglePurchasedVoucher(code) {
    const box = document.getElementById("singlePurchasedVoucherBox");
    const codeText = document.getElementById("singleVoucherCodeText");
    if (!box || !codeText) return;
    codeText.textContent = code;
    box.style.display = "flex";
  }

  document.getElementById("capVoucherTier").addEventListener("change", syncWalletWarningState);

  document.getElementById("copySingleVoucherBtn").addEventListener("click", function () {
    const codeText = document.getElementById("singleVoucherCodeText");
    const val = codeText ? codeText.textContent.trim() : "";
    if (!val) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    notify("تم نسخ رمز الكرت: " + val);
  });

  document.getElementById("buyCaptainVoucherBtn").addEventListener("click", async function () {
    const amount = Number(document.getElementById("capVoucherTier").value || 5000);
    const availableBal = getActivePurchaseWalletBalance();

    if (availableBal <= 0 || availableBal < amount) {
      const warnMsg = buildInsufficientWarningText(amount, availableBal);
      const warnBox = document.getElementById("walletLowWarningBox");
      if (warnBox) {
        warnBox.textContent = warnMsg;
        warnBox.style.display = "block";
      }
      notify(warnMsg);
      return;
    }

    const buyBtn = document.getElementById("buyCaptainVoucherBtn");
    buyBtn.disabled = true;
    buyBtn.textContent = "جاري الخصم وإصدار الكرت...";

    try {
      const buyer = getCaptainProfile();
      const userId = getUserId();
      const capId = getCaptainWalletId();
      const code = generateVoucherCode();
      const dateStr = new Date().toLocaleString("ar-IQ");
      const nowTs = Date.now();
      const cloudDb = await ensureFirestore();

      const voucherObj = {
        code,
        amount,
        used: false,
        usedBy: null,
        usedAt: null,
        paymentMethod: "wallet_deduction",
        issuedToCaptain: buyer.name,
        captainPhone: buyer.phone,
        createdAt: dateStr,
        timestamp: nowTs
      };

      if (cloudDb) {
        const userWalletRef = cloudDb.collection("wallets").doc(userId);
        const capWalletRef = cloudDb.collection("captain_wallets").doc(capId);
        const ownerRef = cloudDb.collection("owner_ledger").doc(OWNER_ACCOUNT_ID);
        const voucherRef = cloudDb.collection("vouchers").doc(code);

        await cloudDb.runTransaction(async (tx) => {
          const uDoc = await tx.get(userWalletRef);
          const cDoc = await tx.get(capWalletRef);
          const uBal = uDoc.exists ? Number(uDoc.data().balance || 0) : 0;
          const cBal = cDoc.exists ? Number(cDoc.data().balance || 0) : 0;

          if (cBal >= amount) {
            tx.set(capWalletRef, { balance: cBal - amount, updatedAt: dateStr }, { merge: true });
            tx.set(capWalletRef.collection("transactions").doc(), {
              title: `شراء كرت رحلات (${code})`,
              amount,
              type: "out",
              dateStr,
              timestamp: nowTs
            });
          } else if (uBal >= amount) {
            tx.set(userWalletRef, { balance: uBal - amount, updatedAt: dateStr }, { merge: true });
            tx.set(userWalletRef.collection("transactions").doc(), {
              title: `شراء كرت رحلات (${code})`,
              amount,
              type: "out",
              dateStr,
              timestamp: nowTs
            });
          } else {
            throw new Error(buildInsufficientWarningText(amount, Math.max(uBal, cBal)));
          }

          const ownerDoc = await tx.get(ownerRef);
          const ownerBal = ownerDoc.exists ? Number(ownerDoc.data().balance || 0) : 0;
          tx.set(ownerRef, { balance: ownerBal + amount, updatedAt: dateStr }, { merge: true });
          tx.set(ownerRef.collection("sales").doc(), {
            voucherCode: code,
            amount,
            paymentMethod: "wallet_deduction",
            buyerName: buyer.name,
            buyerPhone: buyer.phone,
            dateStr,
            timestamp: nowTs
          });

          tx.set(voucherRef, voucherObj);
        });
      } else {
        const capLocal = getLocalCaptainWallet();
        const localWallet = getLocalWallet();
        const cBal = Number(capLocal.balance || 0);
        const uBal = Number(localWallet.balance || 0);

        if (cBal >= amount) {
          capLocal.balance = cBal - amount;
          capLocal.history.unshift({ title: `شراء كرت رحلات (${code})`, amount, type: "out", dateStr });
          saveLocalCaptainWallet(capLocal);
        } else if (uBal >= amount) {
          localWallet.balance = uBal - amount;
          localWallet.history.push({ title: `شراء كرت رحلات (${code})`, amount, type: "out", dateStr });
          localWallet.vouchers.push(voucherObj);
          saveLocalWallet(localWallet);
        } else {
          throw new Error(buildInsufficientWarningText(amount, Math.max(uBal, cBal)));
        }

        if (cBal >= amount) {
          const updatedLocal = getLocalWallet();
          updatedLocal.vouchers.push(voucherObj);
          saveLocalWallet(updatedLocal);
        }

        const ownerLedger = getLocalOwnerLedger();
        ownerLedger.balance = Number(ownerLedger.balance || 0) + amount;
        ownerLedger.sales.unshift({
          voucherCode: code,
          amount,
          paymentMethod: "wallet_deduction",
          buyerName: buyer.name,
          buyerPhone: buyer.phone,
          dateStr,
          timestamp: nowTs
        });
        saveLocalOwnerLedger(ownerLedger);
      }

      showSinglePurchasedVoucher(code);
      await refreshWalletDisplays();
      notify(`تم خصم ${amount.toLocaleString()} د.ع وإصدار الكرت ${code}`);
    } catch (err) {
      const msg = err.message || "تعذر إتمام شراء الكرت";
      const warnBox = document.getElementById("walletLowWarningBox");
      if (warnBox) {
        warnBox.textContent = msg;
        warnBox.style.display = "block";
      }
      notify(msg);
    } finally {
      buyBtn.disabled = false;
      buyBtn.textContent = "شراء الكرت";
    }
  });

  document.getElementById("redeemVoucherBtn").addEventListener("click", async () => {
    const inputEl = document.getElementById("voucherCodeInput");
    const code = inputEl.value.trim().toUpperCase();
    if (!code) {
      notify("أدخل رمز الكرت أولاً");
      return;
    }

    const redeemBtn = document.getElementById("redeemVoucherBtn");
    redeemBtn.disabled = true;
    redeemBtn.textContent = "جاري التحقق...";

    try {
      const cloudDb = await ensureFirestore();
      const userId = getUserId();
      const dateStr = new Date().toLocaleString("ar-IQ");

      if (cloudDb) {
        const voucherRef = cloudDb.collection("vouchers").doc(code);
        const walletRef = cloudDb.collection("wallets").doc(userId);

        const added = await cloudDb.runTransaction(async (tx) => {
          const vDoc = await tx.get(voucherRef);
          if (!vDoc.exists) throw new Error("رمز الكرت غير صحيح أو غير موجود");
          const vData = vDoc.data();
          if (vData.used === true) throw new Error("هذا الكرت مستخدم مسبقاً ولا يمكن تكراره");

          const wDoc = await tx.get(walletRef);
          const curBal = wDoc.exists ? Number(wDoc.data().balance || 0) : 0;
          const amt = Number(vData.amount || 0);

          tx.update(voucherRef, { used: true, usedBy: userId, usedAt: dateStr });
          tx.set(walletRef, { balance: curBal + amt, updatedAt: dateStr }, { merge: true });
          tx.set(walletRef.collection("transactions").doc(), {
            title: `شحن كرت (${code})`,
            amount: amt,
            type: "in",
            dateStr,
            timestamp: Date.now()
          });
          return amt;
        });

        inputEl.value = "";
        notify(`تم شحن المحفظة بمبلغ ${added.toLocaleString()} د.ع`);
      } else {
        const local = getLocalWallet();
        const v = local.vouchers.find(item => item.code === code);
        if (!v) {
          notify("رمز الكرت غير صحيح أو غير موجود");
          return;
        }
        if (v.used) {
          notify(`هذا الكرت مستخدم مسبقاً (${v.usedAt}) ولا يمكن تكراره`);
          return;
        }
        v.used = true;
        v.usedAt = dateStr;
        local.balance += Number(v.amount || 0);
        local.history.push({ title: `شحن كرت (${code})`, amount: Number(v.amount || 0), type: "in", dateStr });
        saveLocalWallet(local);
        inputEl.value = "";
        await refreshWalletDisplays();
        notify(`تم شحن المحفظة بمبلغ ${Number(v.amount).toLocaleString()} د.ع`);
      }
    } catch (err) {
      notify(err.message || "تعذر تفعيل الكرت");
    } finally {
      redeemBtn.disabled = false;
      redeemBtn.textContent = "تفعيل الكرت وإضافة الرصيد";
    }
  });

  async function deductCustomerFare(amount, tripLabel) {
    const hasTakenFirstRide = localStorage.getItem("saree_first_ride_used") === "true";
    if (window.remoteAppConfig && window.remoteAppConfig.first_ride_free === true && !hasTakenFirstRide) {
      localStorage.setItem("saree_first_ride_used", "true");
      notify("🎉 مبروك! رحلتك الأولى مجانية هدية من تكسي سريع");
      return { ok: true, isFreeGift: true };
    }

    const dateStr = new Date().toLocaleString("ar-IQ");
    const cloudDb = await ensureFirestore();
    const userId = getUserId();

    if (cloudDb) {
      const walletRef = cloudDb.collection("wallets").doc(userId);
      await cloudDb.runTransaction(async (tx) => {
        const wDoc = await tx.get(walletRef);
        const curBal = wDoc.exists ? Number(wDoc.data().balance || 0) : 0;
        if (curBal < amount) {
          throw new Error(`رصيد المحفظة (${curBal.toLocaleString()} د.ع) أقل من الأجرة (${amount.toLocaleString()} د.ع)`);
        }
        tx.set(walletRef, { balance: curBal - amount, updatedAt: dateStr }, { merge: true });
        tx.set(walletRef.collection("transactions").doc(), {
          title: tripLabel,
          amount,
          type: "out",
          dateStr,
          timestamp: Date.now()
        });
      });
      return { ok: true };
    }

    const local = getLocalWallet();
    if (local.balance < amount) {
      return { ok: false, message: `رصيد المحفظة (${local.balance.toLocaleString()} د.ع) غير كافٍ` };
    }
    local.balance -= amount;
    local.history.push({ title: tripLabel, amount, type: "out", dateStr });
    saveLocalWallet(local);
    await refreshWalletDisplays();
    return { ok: true };
  }

  async function creditCaptainOnTripComplete(tripObj) {
    if (!tripObj || !tripObj.paidFromWallet || !tripObj.fareNumber || tripObj.fareNumber <= 0) return;
    const netAmount = Math.max(0, Math.round(tripObj.fareNumber * (1 - CAPTAIN_COMMISSION_RATE)));
    const dateStr = new Date().toLocaleString("ar-IQ");
    const capId = getCaptainWalletId();
    const cloudDb = await ensureFirestore();

    if (cloudDb) {
      const capWalletRef = cloudDb.collection("captain_wallets").doc(capId);
      await cloudDb.runTransaction(async (tx) => {
        const doc = await tx.get(capWalletRef);
        const curBal = doc.exists ? Number(doc.data().balance || 0) : 0;
        tx.set(capWalletRef, { balance: curBal + netAmount, updatedAt: dateStr }, { merge: true });
        tx.set(capWalletRef.collection("transactions").doc(), {
          title: `أجرة رحلة (${tripObj.from} ← ${tripObj.to})`,
          amount: netAmount,
          type: "in",
          dateStr,
          timestamp: Date.now()
        });
      });
    } else {
      const capLocal = getLocalCaptainWallet();
      capLocal.balance += netAmount;
      capLocal.history.push({ title: `أجرة رحلة (${tripObj.from} ← ${tripObj.to})`, amount: netAmount, type: "in", dateStr });
      saveLocalCaptainWallet(capLocal);
    }

    tripObj.paidFromWallet = false;
    await refreshWalletDisplays();
    notify(`تم تحويل ${netAmount.toLocaleString()} د.ع إلى محفظة الكابتن`);
  }

  // =========================================================================
  // 4. إضافة خيار الدفع من المحفظة داخل شاشة التكسي (#customerView)
  // =========================================================================
  const customerView = document.getElementById("customerView");
  if (customerView && !document.getElementById("sareePayMethodBox")) {
    const payBox = document.createElement("div");
    payBox.id = "sareePayMethodBox";
    payBox.style.cssText = `margin: 10px 0; padding: 10px 12px; background: #FFF4EC; border: 1px solid #FFD8BF; border-radius: 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; font-weight: 800;`;
    payBox.innerHTML = `
      <div>
        <span style="display:block;color:#1F2937;">طريقة الدفع للرحلة:</span>
        <span id="liveWalletHint" style="color:#E56509;font-size:11px;">رصيد المحفظة: 0 د.ع</span>
      </div>
      <select id="ridePaymentMethod" style="padding:7px 10px;border-radius:10px;border:1px solid #FDBA74;background:#fff;font-weight:800;font-size:12px;color:#1F2937;">
        <option value="wallet">المحفظة (خصم تلقائي)</option>
        <option value="cash">نقداً للكابتن</option>
      </select>
    `;

    const fareEl = document.getElementById("fareAmount");
    if (fareEl && fareEl.parentElement) {
      fareEl.parentElement.insertAdjacentElement("afterend", payBox);
    } else {
      customerView.prepend(payBox);
    }

    customerView.addEventListener("click", async function (e) {
      const btn = e.target.closest("button");
      if (!btn) return;
      const txt = (btn.textContent || "").trim();
      const isOrderBtn = txt.includes("تأكيد") || txt.includes("طلب") || txt.includes("احجز");
      if (!isOrderBtn || btn.dataset.walletPass === "true") return;

      const methodEl = document.getElementById("ridePaymentMethod");
      if (!methodEl || methodEl.value !== "wallet") return;

      const fareNum = parseFareAmount();
      if (fareNum <= 0) return;

      e.preventDefault();
      e.stopImmediatePropagation();

      const pickup = (document.getElementById("pickupInput")?.value || "").trim() || "نقطة الانطلاق";
      const dropoff = (document.getElementById("dropoffInput")?.value || "").trim() || "الوجهة";
      const label = `رحلة: ${pickup} ← ${dropoff}`;

      btn.disabled = true;
      const prevLabel = btn.textContent;
      btn.textContent = "جاري الخصم...";

      try {
        const res = await deductCustomerFare(fareNum, label);
        if (!res.ok) {
          notify(res.message || "رصيد المحفظة غير كافٍ");
          return;
        }
        lastPaidTrip = {
          from: pickup,
          to: dropoff,
          fareText: fareNum.toLocaleString() + " د.ع",
          fareNumber: fareNum,
          paidFromWallet: true
        };
        await refreshWalletDisplays();
      // =========================================================================
  // 3. إدارة المحفظة والكرتات والخصم والتحذير والتحويل
  // =========================================================================
  let lastPaidTrip = null;

  function getLocalWallet() {
    return {
      balance: Number(localStorage.getItem("saree_wallet_balance") || 0),
      vouchers: JSON.parse(localStorage.getItem("saree_vouchers_db") || "[]"),
      history: JSON.parse(localStorage.getItem("saree_wallet_history") || "[]")
    };
  }

  function saveLocalWallet(w) {
    localStorage.setItem("saree_wallet_balance", String(w.balance));
    localStorage.setItem("saree_vouchers_db", JSON.stringify(w.vouchers));
    localStorage.setItem("saree_wallet_history", JSON.stringify(w.history));
  }

  function getLocalCaptainWallet() {
    return JSON.parse(localStorage.getItem("saree_cap_wallet") || '{"balance":0,"history":[]}');
  }

  function saveLocalCaptainWallet(w) {
    localStorage.setItem("saree_cap_wallet", JSON.stringify(w));
  }

  function getLocalOwnerLedger() {
    return JSON.parse(localStorage.getItem("saree_owner_ledger") || '{"balance":0,"sales":[]}');
  }

  function saveLocalOwnerLedger(ledger) {
    localStorage.setItem("saree_owner_ledger", JSON.stringify(ledger));
  }

  function buildInsufficientWarningText(selectedAmount, availableBal) {
    if (availableBal <= 0) {
      return `⚠️ تحذير: لا تملك أي رصيد في المحفظة حالياً (الرصيد: 0 د.ع) لشراء كرت بقيمة ${selectedAmount.toLocaleString()} د.ع.`;
    }
    return `⚠️ تحذير: رصيد المحفظة الحالي (${availableBal.toLocaleString()} د.ع) لا يغطي سعر الكرت (${selectedAmount.toLocaleString()} د.ع).`;
  }

  function syncWalletWarningState() {
    const tierSelect = document.getElementById("capVoucherTier");
    const selectedAmount = Number(tierSelect ? tierSelect.value : 5000);
    const availableBal = getActivePurchaseWalletBalance();
    const badge = document.getElementById("capWalletBalanceBadge");
    const warnBox = document.getElementById("walletLowWarningBox");

    if (badge) {
      badge.textContent = `رصيد المحفظة: ${availableBal.toLocaleString()} د.ع`;
    }
    if (warnBox) {
      if (availableBal < selectedAmount) {
        warnBox.textContent = buildInsufficientWarningText(selectedAmount, availableBal);
        warnBox.style.display = "block";
      } else {
        warnBox.style.display = "none";
        warnBox.textContent = "";
      }
    }
  }

  function renderHistoryList(items) {
    const histEl = document.getElementById("walletHistoryList");
    if (!histEl) return;
    if (!items || items.length === 0) {
      histEl.innerHTML = `<p style="font-size:12px;color:#6B7280;">لا توجد حركات مالية حتى الآن.</p>`;
      return;
    }
    histEl.innerHTML = items.map(item => `
      <div class="saree-row-item">
        <div>
          <strong style="font-size:13px;display:block;">${item.title}</strong>
          <span style="font-size:11px;color:#6B7280;">${item.dateStr || item.date || ""}</span>
        </div>
        <strong style="font-size:13px;color:${item.type === "in" ? "#16A34A" : "#DC2626"};">
          ${item.type === "in" ? "+" : "-"}${Number(item.amount).toLocaleString()} د.ع
        </strong>
      </div>
    `).join("");
  }

  async function refreshWalletDisplays() {
    const badge = document.getElementById("walletSyncBadge");
    const balDisplay = document.getElementById("walletBalanceDisplay");
    const hintEl = document.getElementById("liveWalletHint");
    const cloudDb = await ensureFirestore();

    if (cloudDb) {
      if (badge) badge.textContent = "متصل بالسحابة ✓";
      const userId = getUserId();
      const capId = getCaptainWalletId();

      cloudDb.collection("wallets").doc(userId).onSnapshot((doc) => {
        const bal = doc.exists ? Number(doc.data().balance || 0) : 0;
        currentUserBalance = bal;
        if (balDisplay) balDisplay.textContent = bal.toLocaleString() + " د.ع";
        if (hintEl) hintEl.textContent = `رصيد المحفظة: ${bal.toLocaleString()} د.ع`;
        syncWalletWarningState();
      });

      cloudDb.collection("captain_wallets").doc(capId).onSnapshot((doc) => {
        const capBal = doc.exists ? Number(doc.data().balance || 0) : 0;
        currentCaptainBalance = capBal;
        syncWalletWarningState();
      });

      cloudDb.collection("wallets").doc(userId).collection("transactions")
        .orderBy("timestamp", "desc").limit(20).onSnapshot((snap) => {
          renderHistoryList(snap.docs.map(d => d.data()));
        });
    } else {
      if (badge) badge.textContent = "وضع محلي";
      const local = getLocalWallet();
      const capLocal = getLocalCaptainWallet();
      currentUserBalance = Number(local.balance || 0);
      currentCaptainBalance = Number(capLocal.balance || 0);
      if (balDisplay) balDisplay.textContent = currentUserBalance.toLocaleString() + " د.ع";
      if (hintEl) hintEl.textContent = `رصيد المحفظة: ${currentUserBalance.toLocaleString()} د.ع`;
      syncWalletWarningState();
      renderHistoryList(local.history.slice().reverse());
    }
  }

  function showSinglePurchasedVoucher(code) {
    const box = document.getElementById("singlePurchasedVoucherBox");
    const codeText = document.getElementById("singleVoucherCodeText");
    if (!box || !codeText) return;
    codeText.textContent = code;
    box.style.display = "flex";
  }

  document.getElementById("capVoucherTier").addEventListener("change", syncWalletWarningState);

  document.getElementById("copySingleVoucherBtn").addEventListener("click", function () {
    const codeText = document.getElementById("singleVoucherCodeText");
    const val = codeText ? codeText.textContent.trim() : "";
    if (!val) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    notify("تم نسخ رمز الكرت: " + val);
  });

  document.getElementById("buyCaptainVoucherBtn").addEventListener("click", async function () {
    const amount = Number(document.getElementById("capVoucherTier").value || 5000);
    const availableBal = getActivePurchaseWalletBalance();

    if (availableBal <= 0 || availableBal < amount) {
      const warnMsg = buildInsufficientWarningText(amount, availableBal);
      const warnBox = document.getElementById("walletLowWarningBox");
      if (warnBox) {
        warnBox.textContent = warnMsg;
        warnBox.style.display = "block";
      }
      notify(warnMsg);
      return;
    }

    const buyBtn = document.getElementById("buyCaptainVoucherBtn");
    buyBtn.disabled = true;
    buyBtn.textContent = "جاري الخصم وإصدار الكرت...";

    try {
      const buyer = getCaptainProfile();
      const userId = getUserId();
      const capId = getCaptainWalletId();
      const code = generateVoucherCode();
      const dateStr = new Date().toLocaleString("ar-IQ");
      const nowTs = Date.now();
      const cloudDb = await ensureFirestore();

      const voucherObj = {
        code,
        amount,
        used: false,
        usedBy: null,
        usedAt: null,
        paymentMethod: "wallet_deduction",
        issuedToCaptain: buyer.name,
        captainPhone: buyer.phone,
        createdAt: dateStr,
        timestamp: nowTs
      };

      if (cloudDb) {
        const userWalletRef = cloudDb.collection("wallets").doc(userId);
        const capWalletRef = cloudDb.collection("captain_wallets").doc(capId);
        const ownerRef = cloudDb.collection("owner_ledger").doc(OWNER_ACCOUNT_ID);
        const voucherRef = cloudDb.collection("vouchers").doc(code);

        await cloudDb.runTransaction(async (tx) => {
          const uDoc = await tx.get(userWalletRef);
          const cDoc = await tx.get(capWalletRef);
          const uBal = uDoc.exists ? Number(uDoc.data().balance || 0) : 0;
          const cBal = cDoc.exists ? Number(cDoc.data().balance || 0) : 0;

          if (cBal >= amount) {
            tx.set(capWalletRef, { balance: cBal - amount, updatedAt: dateStr }, { merge: true });
            tx.set(capWalletRef.collection("transactions").doc(), {
              title: `شراء كرت رحلات (${code})`,
              amount,
              type: "out",
              dateStr,
              timestamp: nowTs
            });
          } else if (uBal >= amount) {
            tx.set(userWalletRef, { balance: uBal - amount, updatedAt: dateStr }, { merge: true });
            tx.set(userWalletRef.collection("transactions").doc(), {
              title: `شراء كرت رحلات (${code})`,
              amount,
              type: "out",
              dateStr,
              timestamp: nowTs
            });
          } else {
            throw new Error(buildInsufficientWarningText(amount, Math.max(uBal, cBal)));
          }

          const ownerDoc = await tx.get(ownerRef);
          const ownerBal = ownerDoc.exists ? Number(ownerDoc.data().balance || 0) : 0;
          tx.set(ownerRef, { balance: ownerBal + amount, updatedAt: dateStr }, { merge: true });
          tx.set(ownerRef.collection("sales").doc(), {
            voucherCode: code,
            amount,
            paymentMethod: "wallet_deduction",
            buyerName: buyer.name,
            buyerPhone: buyer.phone,
            dateStr,
            timestamp: nowTs
          });

          tx.set(voucherRef, voucherObj);
        });
      } else {
        const capLocal = getLocalCaptainWallet();
        const localWallet = getLocalWallet();
        const cBal = Number(capLocal.balance || 0);
        const uBal = Number(localWallet.balance || 0);

        if (cBal >= amount) {
          capLocal.balance = cBal - amount;
          capLocal.history.unshift({ title: `شراء كرت رحلات (${code})`, amount, type: "out", dateStr });
          saveLocalCaptainWallet(capLocal);
        } else if (uBal >= amount) {
          localWallet.balance = uBal - amount;
          localWallet.history.push({ title: `شراء كرت رحلات (${code})`, amount, type: "out", dateStr });
          localWallet.vouchers.push(voucherObj);
          saveLocalWallet(localWallet);
        } else {
          throw new Error(buildInsufficientWarningText(amount, Math.max(uBal, cBal)));
        }

        if (cBal >= amount) {
          const updatedLocal = getLocalWallet();
          updatedLocal.vouchers.push(voucherObj);
          saveLocalWallet(updatedLocal);
        }

        const ownerLedger = getLocalOwnerLedger();
        ownerLedger.balance = Number(ownerLedger.balance || 0) + amount;
        ownerLedger.sales.unshift({
          voucherCode: code,
          amount,
          paymentMethod: "wallet_deduction",
          buyerName: buyer.name,
          buyerPhone: buyer.phone,
          dateStr,
          timestamp: nowTs
        });
        saveLocalOwnerLedger(ownerLedger);
      }

      showSinglePurchasedVoucher(code);
      await refreshWalletDisplays();
      notify(`تم خصم ${amount.toLocaleString()} د.ع وإصدار الكرت ${code}`);
    } catch (err) {
      const msg = err.message || "تعذر إتمام شراء الكرت";
      const warnBox = document.getElementById("walletLowWarningBox");
      if (warnBox) {
        warnBox.textContent = msg;
        warnBox.style.display = "block";
      }
      notify(msg);
    } finally {
      buyBtn.disabled = false;
      buyBtn.textContent = "شراء الكرت";
    }
  });

  document.getElementById("redeemVoucherBtn").addEventListener("click", async () => {
    const inputEl = document.getElementById("voucherCodeInput");
    const code = inputEl.value.trim().toUpperCase();
    if (!code) {
      notify("أدخل رمز الكرت أولاً");
      return;
    }

    const redeemBtn = document.getElementById("redeemVoucherBtn");
    redeemBtn.disabled = true;
    redeemBtn.textContent = "جاري التحقق...";

    try {
      const cloudDb = await ensureFirestore();
      const userId = getUserId();
      const dateStr = new Date().toLocaleString("ar-IQ");

      if (cloudDb) {
        const voucherRef = cloudDb.collection("vouchers").doc(code);
        const walletRef = cloudDb.collection("wallets").doc(userId);

        const added = await cloudDb.runTransaction(async (tx) => {
          const vDoc = await tx.get(voucherRef);
          if (!vDoc.exists) throw new Error("رمز الكرت غير صحيح أو غير موجود");
          const vData = vDoc.data();
          if (vData.used === true) throw new Error("هذا الكرت مستخدم مسبقاً ولا يمكن تكراره");

          const wDoc = await tx.get(walletRef);
          const curBal = wDoc.exists ? Number(wDoc.data().balance || 0) : 0;
          const amt = Number(vData.amount || 0);

          tx.update(voucherRef, { used: true, usedBy: userId, usedAt: dateStr });
          tx.set(walletRef, { balance: curBal + amt, updatedAt: dateStr }, { merge: true });
          tx.set(walletRef.collection("transactions").doc(), {
            title: `شحن كرت (${code})`,
            amount: amt,
            type: "in",
            dateStr,
            timestamp: Date.now()
          });
          return amt;
        });

        inputEl.value = "";
        notify(`تم شحن المحفظة بمبلغ ${added.toLocaleString()} د.ع`);
      } else {
        const local = getLocalWallet();
        const v = local.vouchers.find(item => item.code === code);
        if (!v) {
          notify("رمز الكرت غير صحيح أو غير موجود");
          return;
        }
        if (v.used) {
          notify(`هذا الكرت مستخدم مسبقاً (${v.usedAt}) ولا يمكن تكراره`);
          return;
        }
        v.used = true;
        v.usedAt = dateStr;
        local.balance += Number(v.amount || 0);
        local.history.push({ title: `شحن كرت (${code})`, amount: Number(v.amount || 0), type: "in", dateStr });
        saveLocalWallet(local);
        inputEl.value = "";
        await refreshWalletDisplays();
        notify(`تم شحن المحفظة بمبلغ ${Number(v.amount).toLocaleString()} د.ع`);
      }
    } catch (err) {
      notify(err.message || "تعذر تفعيل الكرت");
    } finally {
      redeemBtn.disabled = false;
      redeemBtn.textContent = "تفعيل الكرت وإضافة الرصيد";
    }
  });

  async function deductCustomerFare(amount, tripLabel) {
    const hasTakenFirstRide = localStorage.getItem("saree_first_ride_used") === "true";
    if (window.remoteAppConfig && window.remoteAppConfig.first_ride_free === true && !hasTakenFirstRide) {
      localStorage.setItem("saree_first_ride_used", "true");
      notify("🎉 مبروك! رحلتك الأولى مجانية هدية من تكسي سريع");
      return { ok: true, isFreeGift: true };
    }

    const dateStr = new Date().toLocaleString("ar-IQ");
    const cloudDb = await ensureFirestore();
    const userId = getUserId();

    if (cloudDb) {
      const walletRef = cloudDb.collection("wallets").doc(userId);
      await cloudDb.runTransaction(async (tx) => {
        const wDoc = await tx.get(walletRef);
        const curBal = wDoc.exists ? Number(wDoc.data().balance || 0) : 0;
        if (curBal < amount) {
          throw new Error(`رصيد المحفظة (${curBal.toLocaleString()} د.ع) أقل من الأجرة (${amount.toLocaleString()} د.ع)`);
        }
        tx.set(walletRef, { balance: curBal - amount, updatedAt: dateStr }, { merge: true });
        tx.set(walletRef.collection("transactions").doc(), {
          title: tripLabel,
          amount,
          type: "out",
          dateStr,
          timestamp: Date.now()
        });
      });
      return { ok: true };
    }

    const local = getLocalWallet();
    if (local.balance < amount) {
      return { ok: false, message: `رصيد المحفظة (${local.balance.toLocaleString()} د.ع) غير كافٍ` };
    }
    local.balance -= amount;
    local.history.push({ title: tripLabel, amount, type: "out", dateStr });
    saveLocalWallet(local);
    await refreshWalletDisplays();
    return { ok: true };
  }

  async function creditCaptainOnTripComplete(tripObj) {
    if (!tripObj || !tripObj.paidFromWallet || !tripObj.fareNumber || tripObj.fareNumber <= 0) return;
    const netAmount = Math.max(0, Math.round(tripObj.fareNumber * (1 - CAPTAIN_COMMISSION_RATE)));
    const dateStr = new Date().toLocaleString("ar-IQ");
    const capId = getCaptainWalletId();
    const cloudDb = await ensureFirestore();

    if (cloudDb) {
      const capWalletRef = cloudDb.collection("captain_wallets").doc(capId);
      await cloudDb.runTransaction(async (tx) => {
        const doc = await tx.get(capWalletRef);
        const curBal = doc.exists ? Number(doc.data().balance || 0) : 0;
        tx.set(capWalletRef, { balance: curBal + netAmount, updatedAt: dateStr }, { merge: true });
        tx.set(capWalletRef.collection("transactions").doc(), {
          title: `أجرة رحلة (${tripObj.from} ← ${tripObj.to})`,
          amount: netAmount,
          type: "in",
          dateStr,
          timestamp: Date.now()
        });
      });
    } else {
      const capLocal = getLocalCaptainWallet();
      capLocal.balance += netAmount;
      capLocal.history.push({ title: `أجرة رحلة (${tripObj.from} ← ${tripObj.to})`, amount: netAmount, type: "in", dateStr });
      saveLocalCaptainWallet(capLocal);
    }

    tripObj.paidFromWallet = false;
    await refreshWalletDisplays();
    notify(`تم تحويل ${netAmount.toLocaleString()} د.ع إلى محفظة الكابتن`);
  }

  // =========================================================================
  // 4. إضافة خيار الدفع من المحفظة داخل شاشة التكسي (#customerView)
  // =========================================================================
  const customerView = document.getElementById("customerView");
  if (customerView && !document.getElementById("sareePayMethodBox")) {
    const payBox = document.createElement("div");
    payBox.id = "sareePayMethodBox";
    payBox.style.cssText = `margin: 10px 0; padding: 10px 12px; background: #FFF4EC; border: 1px solid #FFD8BF; border-radius: 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; font-weight: 800;`;
    payBox.innerHTML = `
      <div>
        <span style="display:block;color:#1F2937;">طريقة الدفع للرحلة:</span>
        <span id="liveWalletHint" style="color:#E56509;font-size:11px;">رصيد المحفظة: 0 د.ع</span>
      </div>
      <select id="ridePaymentMethod" style="padding:7px 10px;border-radius:10px;border:1px solid #FDBA74;background:#fff;font-weight:800;font-size:12px;color:#1F2937;">
        <option value="wallet">المحفظة (خصم تلقائي)</option>
        <option value="cash">نقداً للكابتن</option>
      </select>
    `;

    const fareEl = document.getElementById("fareAmount");
    if (fareEl && fareEl.parentElement) {
      fareEl.parentElement.insertAdjacentElement("afterend", payBox);
    } else {
      customerView.prepend(payBox);
    }

    customerView.addEventListener("click", async function (e) {
      const btn = e.target.closest("button");
      if (!btn) return;
      const txt = (btn.textContent || "").trim();
      const isOrderBtn = txt.includes("تأكيد") || txt.includes("طلب") || txt.includes("احجز");
      if (!isOrderBtn || btn.dataset.walletPass === "true") return;

      const methodEl = document.getElementById("ridePaymentMethod");
      if (!methodEl || methodEl.value !== "wallet") return;

      const fareNum = parseFareAmount();
      if (fareNum <= 0) return;

      e.preventDefault();
      e.stopImmediatePropagation();

      const pickup = (document.getElementById("pickupInput")?.value || "").trim() || "نقطة الانطلاق";
      const dropoff = (document.getElementById("dropoffInput")?.value || "").trim() || "الوجهة";
      const label = `رحلة: ${pickup} ← ${dropoff}`;

      btn.disabled = true;
      const prevLabel = btn.textContent;
      btn.textContent = "جاري الخصم...";

      try {
        const res = await deductCustomerFare(fareNum, label);
        if (!res.ok) {
          notify(res.message || "رصيد المحفظة غير كافٍ");
          return;
        }
        lastPaidTrip = {
          from: pickup,
          to: dropoff,
          fareText: fareNum.toLocaleString() + " د.ع",
          fareNumber: fareNum,
          paidFromWallet: true
        };
        await refreshWalletDisplays();
        if (!res.isFreeGift) {
          notify(`تم خصم ${fareNum.toLocaleString()} د.ع من المحفظة`);
        }

        btn.dataset.walletPass = "true";
        btn.disabled = false;
        btn.textContent = prevLabel;
        btn.click();
        setTimeout(() => { delete btn.dataset.walletPass; }, 400);
      } catch (err) {
        notify(err.message || "تعذر خصم الأجرة من المحفظة");
      } finally {
        btn.disabled = false;
        btn.textContent = prevLabel;
      }
    }, true);
  }

  // =========================================================================
  // 5. وضع الكابتن: خريطة طلبات قريبة + مسار الرحلة + 30 ثانية
  // =========================================================================
  const nearbyRequestsQueue = [
    { id: "req_1", from: "التاجي - الشارع العام", to: "باب المعظم - بغداد", fareText: "5,000 د.ع", fareNumber: 5000, customerCoords: [33.525, 44.265], dropoffCoords: [33.347, 44.385] },
    { id: "req_2", from: "الكاظمية - ساحة الزهراء", to: "المنصور - شارع 14 رمضان", fareText: "6,000 د.ع", fareNumber: 6000, customerCoords: [33.379, 44.342], dropoffCoords: [33.318, 44.349] },
    { id: "req_3", from: "الكرادة - ساحة كهرمانة", to: "الرصافي - ساحة التحرير", fareText: "4,500 د.ع", fareNumber: 4500, customerCoords: [33.307, 44.426], dropoffCoords: [33.328, 44.410] }
  ];

  let currentQueueIndex = 0;
  let countdownInterval = null;
  let remainingAcceptSeconds = ACCEPT_WINDOW_SECONDS;

  let activeTripData = {
    from: nearbyRequestsQueue[0].from,
    to: nearbyRequestsQueue[0].to,
    fareText: nearbyRequestsQueue[0].fareText,
    fareNumber: nearbyRequestsQueue[0].fareNumber,
    paidFromWallet: false,
    customerCoords: nearbyRequestsQueue[0].customerCoords,
    dropoffCoords: nearbyRequestsQueue[0].dropoffCoords
  };

  let radarMapInstance = null;
  let radarCaptainMarker = null;
  let radarRequestMarkers = [];
  let radarRouteLayer = null;

  let captainMapInstance = null;
  let customerPinMarker = null;
  let dropoffPinMarker = null;
  let captainRouteLayer = null;

  async function fetchRoadRouteCoords(fromCoords, toCoords) {
    const fallback = [fromCoords, toCoords];
    try {
      const url = `https://project-osrm.org{fromCoords[1]},${fromCoords[0]};${toCoords[1]},${toCoords[0]}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      if (!res.ok) return fallback;
      const data = await res.json();
      const line = data && data.routes && data.routes[0] && data.routes[0].geometry && data.routes[0].geometry.coordinates;
      if (!Array.isArray(line) || line.length === 0) return fallback;
      return line.map(pt => [pt[1], pt[0]]);
    } catch (_) {
      return fallback;
    }
  }

  const driverView = document.getElementById("driverView");
  if (driverView) {
    const oldIncoming = document.getElementById("incomingRequests");
    if (oldIncoming) oldIncoming.style.display = "none";

    if (!document.getElementById("captainRadarAndDispatchBox")) {
      const dispatchBox = document.createElement("div");
      dispatchBox.id = "captainRadarAndDispatchBox";
      dispatchBox.innerHTML = `
        <div class="captain-radar-section">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13px;color:#1F2937;">🗺️ خريطة الطلبات القريبة ومسار الرحلة</strong>
            <span style="font-size:11px;font-weight:800;color:#1D4ED8;">بغداد</span>
          </div>
          <div id="captain-radar-map"></div>
        </div>

        <div class="captain-request-card" id="captainLiveRequestCard">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="font-size:14px;color:#FF7A1A;">طلب رحلة جديد</strong>
            <span id="captainAcceptTimerBadge" class="captain-timer-badge">⏱️ 30 ثانية للقبول</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
            <span style="font-size:12px;font-weight:800;color:#6B7280;">الأجرة المقدرة</span>
            <strong id="liveReqFareText" style="font-size:16px;font-weight:900;color:#1D4ED8;">5,000 د.ع</strong>
          </div>
          <div class="trip-route-box">
            <div class="trip-point-row"><span class="dot-from"></span><span>من أين: <strong id="liveReqFromText">التاجي - الشارع العام</strong></span></div>
            <div class="trip-point-row"><span class="dot-to"></span><span>إلى أين: <strong id="liveReqToText">باب المعظم - بغداد</strong></span></div>
          </div>
          <button type="button" class="primary-btn" id="captainAcceptLiveBtn">قبول الرحلة</button>
        </div>

        <div class="captain-active-trip" id="captainAcceptedTripBox">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:14px;color:#FF7A1A;">✅ الرحلة قيد التنفيذ</strong>
            <span id="acceptedTripFare" style="font-size:14px;font-weight:900;color:#1D4ED8;">5,000 د.ع</span>
          </div>
          <div class="trip-route-box">
            <div class="trip-point-row"><span class="dot-from"></span><span>من أين: <strong id="acceptedFromText">التاجي - الشارع العام</strong></span></div>
            <div class="trip-point-row"><span class="dot-to"></span><span>إلى أين: <strong id="acceptedToText">باب المعظم - بغداد</strong></span></div>
          </div>
          <div style="font-size:12px;font-weight:800;color:#374151;">📍 مسار الرحلة وموقع الزبون والوجهة على الخريطة:</div>
          <div id="captain-map"></div>
          <button type="button" class="primary-btn blue" style="margin-top:10px;padding:10px;font-size:13px;" id="completeCaptainTripBtn">إتمام الرحلة</button>
        </div>
      `;
      const driverCard = driverView.querySelector(".driver-card") || driverView;
      driverCard.appendChild(dispatchBox);
    }
  }

  function getActiveRequestItem() {
    return nearbyRequestsQueue[currentQueueIndex % nearbyRequestsQueue.length];
  }

  async function drawRouteOnMap(mapObj, existingLayerRefSetter, fromCoords, toCoords, color) {
    if (!mapObj || typeof L === "undefined") return;
    const coords = await fetchRoadRouteCoords(fromCoords, toCoords);
    const poly = L.polyline(coords, { color: color || "#FF7A1A", weight: 4, opacity: 0.9 }).addTo(mapObj);
    existingLayerRefSetter(poly);
    return poly;
  }

  async function renderRadarMapWithRequests(selectedReq) {
    if (typeof L === "undefined") return;
    const radarEl = document.getElementById("captain-radar-map");
    if (!radarEl) return;

    const captainPos = [33.520, 44.270];
    if (!radarMapInstance) {
      radarMapInstance = L.map("captain-radar-map", { zoomControl: false }).setView(captainPos, 12);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(radarMapInstance);

      const capIcon = L.divIcon({
        className: "",
        html: `<div style="background:#111827;color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #FF7A1A;white-space:nowrap;">موقع الكابتن</div>`,
        iconSize: [90, 26],
        iconAnchor: [45, 13]
      });
      radarCaptainMarker = L.marker(captainPos, { icon: capIcon }).addTo(radarMapInstance);
    }

    radarRequestMarkers.forEach(m => radarMapInstance.removeLayer(m));
    radarRequestMarkers = [];

    nearbyRequestsQueue.forEach((req, idx) => {
      const isSelected = selectedReq && req.id === selectedReq.id;
      const pinIcon = L.divIcon({
        className: "",
        html: `<div style="background:${isSelected ? "#FF7A1A" : "#1D4ED8"};color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.22);">طلب ${idx + 1} • ${req.fareText}</div>`,
        iconSize: [110, 26],
        iconAnchor: [55, 13]
      });

      const marker = L.marker(req.customerCoords, { icon: pinIcon }).addTo(radarMapInstance);
      marker.on("click", function () {
        currentQueueIndex = idx;
        startRequestCountdownForCurrentItem();
      });
      radarRequestMarkers.push(marker);
    });

    if (radarRouteLayer) {
      radarMapInstance.removeLayer(radarRouteLayer);
      radarRouteLayer = null;
    }

    if (selectedReq) {
      const routePoly = await drawRouteOnMap(radarMapInstance, (layer) => { radarRouteLayer = layer; }, selectedReq.customerCoords, selectedReq.dropoffCoords, "#FF7A1A");
      if (routePoly) {
        const bounds = L.latLngBounds([captainPos, selectedReq.customerCoords, selectedReq.dropoffCoords]);
        radarMapInstance.fitBounds(bounds, { padding: [30, 30] });
      }
    }

    setTimeout(() => radarMapInstance.invalidateSize(), 200);
  }

  function updateTimerBadgeUI(sec) {
    const badge = document.getElementById("captainAcceptTimerBadge");
    if (!badge) return;
    badge.textContent = `⏱️ ${sec} ثانية للقبول`;
    if (sec <= 10) badge.classList.add("urgent");
    else badge.classList.remove("urgent");
  }

  function stopRequestCountdown() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  }

  function startRequestCountdownForCurrentItem() {
    stopRequestCountdown();
    const item = getActiveRequestItem();
    remainingAcceptSeconds = ACCEPT_WINDOW_SECONDS;

    const fromEl = document.getElementById("liveReqFromText");
    const toEl = document.getElementById("liveReqToText");
    const fareEl = document.getElementById("liveReqFareText");
    const cardEl = document.getElementById("captainLiveRequestCard");

    if (fromEl) fromEl.textContent = item.from;
    if (toEl) toEl.textContent = item.to;
    if (fareEl) fareEl.textContent = item.fareText;
    if (cardEl) cardEl.style.display = "block";

    updateTimerBadgeUI(remainingAcceptSeconds);
    renderRadarMapWithRequests(item);

    countdownInterval = setInterval(() => {
      remainingAcceptSeconds -= 1;
      updateTimerBadgeUI(Math.max(0, remainingAcceptSeconds));

      if (remainingAcceptSeconds <= 0) {
        stopRequestCountdown();
        notify("انتهت مهلة الـ 30 ثانية للطلب • الانتقال للطلب القريب التالي");
        currentQueueIndex = (currentQueueIndex + 1) % nearbyRequestsQueue.length;
        startRequestCountdownForCurrentItem();
      }
    }, 1000);
  }

  async function renderCaptainMap(trip) {
    if (typeof L === "undefined") return;
    const mapEl = document.getElementById("captain-map");
    if (!mapEl) return;

    const custPos = trip.customerCoords || [33.525, 44.265];
    const dropPos = trip.dropoffCoords || [33.347, 44.385];

    if (!captainMapInstance) {
      captainMapInstance = L.map("captain-map", { zoomControl: false }).setView(custPos, 13);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(captainMapInstance);
    }

    if (customerPinMarker) captainMapInstance.removeLayer(customerPinMarker);
    if (dropoffPinMarker) captainMapInstance.removeLayer(dropoffPinMarker);
    if (captainRouteLayer) captainMapInstance.removeLayer(captainRouteLayer);

    const customerIcon = L.divIcon({
      className: "",
      html: `<div style="background:#FF7A1A;color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">من أين • الزبون</div>`,
      iconSize: [110, 26],
      iconAnchor: [55, 13]
    });

    const dropoffIcon = L.divIcon({
      className: "",
      html: `<div style="background:#1D4ED8;color:#fff;font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">إلى أين • الوجهة</div>`,
      iconSize: [110, 26],
      iconAnchor: [55, 13]
    });

    customerPinMarker = L.marker(custPos, { icon: customerIcon }).addTo(captainMapInstance);
    dropoffPinMarker = L.marker(dropPos, { icon: dropoffIcon }).addTo(captainMapInstance);

    const routePoly = await drawRouteOnMap(captainMapInstance, (layer) => { captainRouteLayer = layer; }, custPos, dropPos, "#FF7A1A");
    if (routePoly) {
      captainMapInstance.fitBounds(routePoly.getBounds(), { padding: [30, 30] });
    }
    setTimeout(() => captainMapInstance.invalidateSize(), 200);
  }

  function showAcceptedTripInCaptain(trip) {
    const box = document.getElementById("captainAcceptedTripBox");
    const reqCard = document.getElementById("captainLiveRequestCard");
    if (!box) return;
    if (reqCard) reqCard.style.display = "none";

    document.getElementById("acceptedFromText").textContent = trip.from;
    document.getElementById("acceptedToText").textContent = trip.to;
    document.getElementById("acceptedTripFare").textContent = trip.fareText;
    box.style.display = "block";
    renderCaptainMap(trip);
  }

  const acceptLiveBtn = document.getElementById("captainAcceptLiveBtn");
  if (acceptLiveBtn) {
    acceptLiveBtn.addEventListener("click", function () {
      if (remainingAcceptSeconds <= 0) {
        notify("انتهت مهلة الـ 30 ثانية لهذا الطلب");
        return;
      }
      stopRequestCountdown();

      const item = getActiveRequestItem();
      const pickupInput = document.getElementById("pickupInput");
      const dropoffInput = document.getElementById("dropoffInput");
      const fareEl = document.getElementById("fareAmount");

      const fromVal = (pickupInput && pickupInput.value.trim()) ? pickupInput.value.trim() : (lastPaidTrip ? lastPaidTrip.from : item.from);
      const toVal = (dropoffInput && dropoffInput.value.trim()) ? dropoffInput.value.trim() : (lastPaidTrip ? lastPaidTrip.to : item.to);
      const fareTextVal = (fareEl && fareEl.textContent.trim()) ? fareEl.textContent.trim() : (lastPaidTrip ? lastPaidTrip.fareText : item.fareText);
      const fareNumVal = parseFareAmount(fareTextVal) || item.fareNumber;

      activeTripData = {
        from: fromVal,
        to: toVal,
        fareText: fareTextVal,
        fareNumber: fareNumVal,
        paidFromWallet: Boolean(lastPaidTrip && lastPaidTrip.paidFromWallet),
        customerCoords: item.customerCoords,
        dropoffCoords: item.dropoffCoords
      };

      showAcceptedTripInCaptain(activeTripData);
      notify("تم قبول الرحلة خلال المهلة المحددة • تم عرض المسار");
    });
  }

  const completeTripBtn = document.getElementById("completeCaptainTripBtn");
  if (completeTripBtn) {
    completeTripBtn.addEventListener("click", async function () {
      await creditCaptainOnTripComplete(activeTripData);
      if (lastPaidTrip) lastPaidTrip.paidFromWallet = false;
      document.getElementById("captainAcceptedTripBox").style.display = "none";
      currentQueueIndex = (currentQueueIndex + 1) % nearbyRequestsQueue.length;
      startRequestCountdownForCurrentItem();
      notify("تم إتمام الرحلة بنجاح");
    });
  }

  // =========================================================================
  // 6. شريط التنقل السفلي وربط جميع الشاشات
  // =========================================================================
  const bottomBar = document.createElement("nav");
  bottomBar.className = "saree-bottom-nav";
  bottomBar.id = "sareeBottomNav";
  bottomBar.innerHTML = `
    <button type="button" class="saree-nav-btn active" id="pNavHome"><span>🏠</span><span>الرئيسية</span></button>
    <button type="button" class="saree-nav-btn" id="pNavDiscounts"><span>🏷️</span><span>الخصومات</span></button>
    <button type="button" class="saree-nav-btn" id="pNavAccount"><span>👤</span><span>الحساب</span></button>
  `;
  shell.appendChild(bottomBar);

  function setBottomActive(id) {
    bottomBar.querySelectorAll(".saree-nav-btn").forEach(btn => btn.classList.remove("active"));
    const el = document.getElementById(id);
    if (el) el.classList.add("active");
  }

  function refreshAccountInfo() {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    const nameEl = document.getElementById("patchAccName");
    const roleEl = document.getElementById("patchAccRole");
    if (cap && nameEl && roleEl) {
      nameEl.textContent = cap.name;
      roleEl.textContent = `كابتن مسجل • ${cap.car}`;
    } else if (nameEl && roleEl) {
      nameEl.textContent = "مستخدم تكسي سريع";
      roleEl.textContent = "حساب زبون • بغداد";
    }
  }

  function openPatchView(viewId, bottomTabId) {
    shell.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
    const target = document.getElementById(viewId);
    if (target) target.classList.add("active");
    if (bottomTabId) setBottomActive(bottomTabId);

    if (viewId === "customerView") {
      refreshWalletDisplays();
      if (typeof window.map !== "undefined" && window.map) {
        setTimeout(() => window.map.invalidateSize(), 200);
      }
    }
    if (viewId === "driverView") {
      startRequestCountdownForCurrentItem();
      if (captainMapInstance) {
        setTimeout(() => captainMapInstance.invalidateSize(), 200);
      }
    } else {
      stopRequestCountdown();
    }
    if (viewId === "sareeCardsPatch") refreshWalletDisplays();
    if (viewId === "sareeAccountPatch") refreshAccountInfo();
  }

  function openCaptainFlow() {
    const cap = JSON.parse(localStorage.getItem("saree_cap_data") || "null");
    if (cap) {
      const roleLabel = document.getElementById("roleLabel");
      if (roleLabel) roleLabel.textContent = "وضع الكابتن (تبديل)";
      const drvTitle = document.querySelector("#driverView h3");
      if (drvTitle) drvTitle.textContent = `لوحة الكابتن - ${cap.name} (${cap.car})`;
      openPatchView("driverView", "pNavAccount");
    } else {
      openPatchView("sareeCaptainRegPatch", "pNavAccount");
    }
  }

  shell.querySelectorAll("[data-back-home]").forEach(btn => {
    btn.addEventListener("click", () => openPatchView("sareeHomePatch", "pNavHome"));
  });

  document.getElementById("patchTaxiBtn").addEventListener("click", () => openPatchView("customerView", "pNavHome"));
  document.getElementById("patchFoodBtn").addEventListener("click", () => notify("قسم الطعام قيد التفعيل في تطبيق تكسي سريع"));
  document.getElementById("patchLaterBtn").addEventListener("click", () => openPatchView("sareePayLaterPatch", "pNavHome"));
  document.getElementById("patchCaptainBtn").addEventListener("click", openCaptainFlow);
  document.getElementById("patchCardsBtn").addEventListener("click", () => openPatchView("sareeCardsPatch", "pNavHome"));

  document.getElementById("pNavHome").addEventListener("click", () => openPatchView("sareeHomePatch", "pNavHome"));
  document.getElementById("pNavDiscounts").addEventListener("click", () => openPatchView("sareeDiscountsPatch", "pNavDiscounts"));
  document.getElementById("pNavAccount").addEventListener("click", () => openPatchView("sareeAccountPatch", "pNavAccount"));

  document.getElementById("accGoTaxiRow").addEventListener("click", () => openPatchView("customerView", "pNavHome"));
  document.getElementById("accGoCardsRow").addEventListener("click", () => openPatchView("sareeCardsPatch", "pNavAccount"));
  document.getElementById("accGoCaptainRow").addEventListener("click", openCaptainFlow);

  document.getElementById("copyPromoBtn").addEventListener("click", () => {
    const currentCode = (window.remoteAppConfig && window.remoteAppConfig.active_promo_code) || "BAGHDAD20";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(currentCode).catch(() => {});
    }
    notify("تم نسخ رمز الخصم " + currentCode);
  });

  document.getElementById("activatePayLaterBtn").addEventListener("click", () => {
    notify("تم تفعيل خدمة ادفع بعدين بنجاح");
  });

  document.getElementById("saveCapBtn").addEventListener("click", () => {
    const name = document.getElementById("patchCapName").value.trim();
    const phone = document.getElementById("patchCapPhone").value.trim();
    const car = document.getElementById("patchCapCar").value.trim();
    if (!name || !phone || !car) {
      notify("يرجى إكمال حقول الكابتن");
      return;
    }
    localStorage.setItem("saree_cap_data", JSON.stringify({ name, phone, car }));
    notify("تم حفظ بيانات الكابتن بنجاح");
    openCaptainFlow();
  });

  refreshWalletDisplays();
});
