import {
  doc,
  collection,
  getDoc,
  setDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  query,
  orderBy,
  limit,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const WALLET_PATHS = Object.freeze({
  CUSTOMER: "wallets",
  CAPTAIN: "captain_wallets",
  CARDS: "cards",
  RIDES: "طلبات_الركوب",
});

export const TX_TYPES = Object.freeze({
  REDEEM_CARD: "redeem_card",
  BUY_CARD: "buy_card",
  RIDE_PAYMENT: "ride_payment",
  RIDE_EARNING: "ride_earning",
  ADJUSTMENT: "adjustment",
});

function resolveWalletRef(db, role, uid) {
  if (!uid) throw new Error("معرّف المستخدم غير متوفر.");
  const colName = role === "captain" ? WALLET_PATHS.CAPTAIN : WALLET_PATHS.CUSTOMER;
  return doc(db, colName, uid);
}

function normalizeCardCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

function generateCardCode(prefix = "SAREE") {
  const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map((b) => (b % 36).toString(36).toUpperCase())
    .join("");
  return `${prefix}-${randomPart}`;
}

/**
 * تهيئة المحفظة في حال عدم وجودها مسبقاً
 */
export async function ensureWalletExists(db, { uid, role = "customer", initialBalance = 0 }) {
  const walletRef = resolveWalletRef(db, role, uid);
  const snap = await getDoc(walletRef);
  if (!snap.exists()) {
    await setDoc(walletRef, {
      uid,
      role,
      balance: Math.max(0, Number(initialBalance) || 0),
      currency: "IQD",
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
  }
  return walletRef;
}

/**
 * اشتراك لحظي على رصيد المحفظة
 */
export function subscribeToWallet(db, { uid, role = "customer", onUpdate, onError }) {
  const walletRef = resolveWalletRef(db, role, uid);
  return onSnapshot(
    walletRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate?.({ balance: 0, currency: "IQD", exists: false });
        return;
      }
      const data = snap.data();
      onUpdate?.({
        exists: true,
        balance: Number(data.balance) || 0,
        currency: data.currency || "IQD",
        raw: data,
      });
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * اشتراك لحظي على آخر حركات المحفظة
 */
export function subscribeToWalletTransactions(db, { uid, role = "customer", maxItems = 25, onUpdate, onError }) {
  const walletRef = resolveWalletRef(db, role, uid);
  const txQuery = query(
    collection(walletRef, "transactions"),
    orderBy("createdAt", "desc"),
    limit(maxItems)
  );

  return onSnapshot(
    txQuery,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      onUpdate?.(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * تفعيل كرت شحن وإضافة رصيده إلى المحفظة ضمن معاملة ذرية
 */
export async function redeemRechargeCard(db, { uid, role = "customer", rawCode }) {
  const code = normalizeCardCode(rawCode);
  if (!code) {
    throw new Error("يرجى إدخال رمز الكرت.");
  }

  const walletRef = resolveWalletRef(db, role, uid);
  const cardRef = doc(db, WALLET_PATHS.CARDS, code);

  return runTransaction(db, async (tx) => {
    const [cardSnap, walletSnap] = await Promise.all([tx.get(cardRef), tx.get(walletRef)]);

    if (!cardSnap.exists()) {
      throw new Error("رمز الكرت غير صحيح أو غير موجود.");
    }

    const cardData = cardSnap.data();
    const isUsed = Boolean(cardData.used) || cardData.status !== "unused";
    if (isUsed) {
      throw new Error("هذا الكرت مستخدم مسبقاً.");
    }

    const amount = Number(cardData.amount ?? cardData.value ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("قيمة الكرت غير صالحة.");
    }

    const currentBalance = walletSnap.exists() ? Number(walletSnap.data().balance) || 0 : 0;
    const nextBalance = currentBalance + amount;

    tx.set(
      walletRef,
      {
        uid,
        role,
        balance: nextBalance,
        currency: walletSnap.exists() ? walletSnap.data().currency || "IQD" : "IQD",
        updatedAt: serverTimestamp(),
        ...(walletSnap.exists() ? {} : { createdAt: serverTimestamp() }),
      },
      { merge: true }
    );

    tx.update(cardRef, {
      used: true,
      status: "used",
      redeemedBy: uid,
      redeemedRole: role,
      redeemedAt: serverTimestamp(),
    });

    const txRef = doc(collection(walletRef, "transactions"));
    tx.set(txRef, {
      type: TX_TYPES.REDEEM_CARD,
      amount,
      direction: "credit",
      cardCode: code,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      createdAt: serverTimestamp(),
    });

    return {
      code,
      amount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
    };
  });
}

/**
 * شراء كرت جديد من رصيد المحفظة وإصدار رمز الكرت
 */
export async function purchaseCardFromWallet(db, { uid, role = "customer", cardValue }) {
  const value = Math.floor(Number(cardValue) || 0);
  if (value <= 0) {
    throw new Error("قيمة الكرت المطلوب شراؤه غير صالحة.");
  }

  const walletRef = resolveWalletRef(db, role, uid);
  const newCode = generateCardCode();
  const cardRef = doc(db, WALLET_PATHS.CARDS, newCode);

  return runTransaction(db, async (tx) => {
    const [walletSnap, existingCardSnap] = await Promise.all([tx.get(walletRef), tx.get(cardRef)]);

    if (existingCardSnap.exists()) {
      throw new Error("حدث تعارض في توليد رمز الكرت، يرجى المحاولة مرة أخرى.");
    }

    const currentBalance = walletSnap.exists() ? Number(walletSnap.data().balance) || 0 : 0;
    if (currentBalance < value) {
      throw new Error("الرصيد الحالي غير كافٍ لشراء هذا الكرت.");
    }

    const nextBalance = currentBalance - value;

    tx.set(
      walletRef,
      {
        uid,
        role,
        balance: nextBalance,
        currency: walletSnap.exists() ? walletSnap.data().currency || "IQD" : "IQD",
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    tx.set(cardRef, {
      code: newCode,
      amount: value,
      status: "unused",
      used: false,
      purchasedBy: uid,
      purchasedRole: role,
      createdAt: serverTimestamp(),
    });

    const txRef = doc(collection(walletRef, "transactions"));
    tx.set(txRef, {
      type: TX_TYPES.BUY_CARD,
      amount: value,
      direction: "debit",
      cardCode: newCode,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      createdAt: serverTimestamp(),
    });

    return {
      code: newCode,
      amount: value,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
    };
  });
}

/**
 * تسوية أجرة الرحلة عند إتمامها مرة واحدة فقط
 * يدعم الدفع من المحفظة (wallet) أو النقدي (cash)
 */
export async function settleCompletedRideWallet(db, { rideId, paymentMethod = "wallet" }) {
  if (!rideId) throw new Error("معرّف الرحلة مطلوب.");

  const rideRef = doc(db, WALLET_PATHS.RIDES, rideId);

  return runTransaction(db, async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists()) {
      throw new Error("الرحلة غير موجودة.");
    }

    const ride = rideSnap.data();
    if (ride.status !== "completed") {
      throw new Error("لا يمكن تسوية الأجرة قبل اكتمال الرحلة.");
    }

    if (ride.walletSettled === true) {
      return { alreadySettled: true, fare: Number(ride.fare) || 0 };
    }

    const fare = Math.max(0, Number(ride.fare ?? ride.price ?? 0));
    const customerId = ride.customerId || ride.userId;
    const captainId = ride.captainId || ride.driverId;

    const customerWalletRef = customerId ? resolveWalletRef(db, "customer", customerId) : null;
    const captainWalletRef = captainId ? resolveWalletRef(db, "captain", captainId) : null;

    const [customerSnap, captainSnap] = await Promise.all([
      customerWalletRef ? tx.get(customerWalletRef) : Promise.resolve(null),
      captainWalletRef ? tx.get(captainWalletRef) : Promise.resolve(null),
    ]);

    let customerBalanceBefore = 0;
    let customerBalanceAfter = 0;

    if (paymentMethod === "wallet" && customerWalletRef && fare > 0) {
      customerBalanceBefore = customerSnap?.exists() ? Number(customerSnap.data().balance) || 0 : 0;
      if (customerBalanceBefore < fare) {
        throw new Error("رصيد محفظة الزبون غير كافٍ لإتمام الدفع الإلكتروني.");
      }
      customerBalanceAfter = customerBalanceBefore - fare;

      tx.set(
        customerWalletRef,
        {
          uid: customerId,
          role: "customer",
          balance: customerBalanceAfter,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const custTxRef = doc(collection(customerWalletRef, "transactions"));
      tx.set(custTxRef, {
        type: TX_TYPES.RIDE_PAYMENT,
        amount: fare,
        direction: "debit",
        rideId,
        balanceBefore: customerBalanceBefore,
        balanceAfter: customerBalanceAfter,
        createdAt: serverTimestamp(),
      });
    }

    if (captainWalletRef && fare > 0) {
      const capBalanceBefore = captainSnap?.exists() ? Number(captainSnap.data().balance) || 0 : 0;
      const capBalanceAfter = capBalanceBefore + fare;

      tx.set(
        captainWalletRef,
        {
          uid: captainId,
          role: "captain",
          balance: capBalanceAfter,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const capTxRef = doc(collection(captainWalletRef, "transactions"));
      tx.set(capTxRef, {
        type: TX_TYPES.RIDE_EARNING,
        amount: fare,
        direction: "credit",
        rideId,
        paymentMethod,
        balanceBefore: capBalanceBefore,
        balanceAfter: capBalanceAfter,
        createdAt: serverTimestamp(),
      });
    }

    tx.update(rideRef, {
      walletSettled: true,
      settledAt: serverTimestamp(),
    });

    return {
      alreadySettled: false,
      fare,
      customerBalanceAfter,
    };
  });
}
