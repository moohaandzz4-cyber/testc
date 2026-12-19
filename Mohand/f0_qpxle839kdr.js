// ============================================================
// تشغيل Firebase (نسخة compat عشان تشتغل بملف HTML عادي من غير build tools)
// ============================================================
let db = null;
let auth = null;
let messaging = null;
let firebaseReady = false;

try {
  if (
    typeof firebase !== "undefined" &&
    firebaseConfig.apiKey &&
    firebaseConfig.apiKey.indexOf("PASTE_") === -1
  ) {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    auth = firebase.auth();
    // تسجيل الدخول يفضل محفوظ على الجهاز حتى بعد تحديث الموقع أو قفل المتصفح
    try {
      auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(function () {
        return auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(function () {});
      });
    } catch (e) {}
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    firebaseReady = true;
    if (firebase.messaging && firebase.messaging.isSupported && firebase.messaging.isSupported()) {
      messaging = firebase.messaging();
    }
  } else {
    console.warn(
      "Firebase مش متظبط لسه — عدّل js/firebase-config.js. الموقع هيشتغل محليًا (المتصفح ده بس) لحد ما تعمل الإعداد."
    );
  }
} catch (e) {
  console.error("Firebase init error:", e);
}

// ============================================================
// Push Notifications (FCM) — تشتغل حتى لو التطبيق/الموقع مقفول
// ============================================================
// بتطلب إذن الإشعارات، تاخد توكن الجهاز، وتخزنه في:
// branches/{branchId}/fcmTokens/{token}
// عشان الـ Cloud Function تعرف تبعتله لما الأدمن يبعت رسالة.
async function registerFcmToken(branchId) {
  try {
    if (!messaging || !firebaseReady || !branchId) return null;
    if (!("serviceWorker" in navigator)) return null;
    if (typeof VAPID_KEY !== "string" || !VAPID_KEY || VAPID_KEY.indexOf("PASTE_") === 0) {
      console.warn("VAPID_KEY مش متظبط لسه في js/firebase-config.js — الإشعارات مش هتشتغل.");
      return null;
    }
    const reg = await navigator.serviceWorker.ready;
    const token = await messaging.getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    if (!token) return null;
    await db.collection("branches").doc(branchId).collection("fcmTokens").doc(token).set({
      token,
      updatedAt: Date.now(),
      ua: navigator.userAgent || "",
    });
    // لو المستخدم بدّل الفرع أو الجهاز جدد التوكن، امسح توكنات فروع تانية مش لازمة (اختياري بسيط: نتجاهل)
    return token;
  } catch (e) {
    console.error("FCM token error:", e);
    return null;
  }
}

// يستقبل رسايل الفورجراوند (التطبيق مفتوح فعليًا) عشان نعرض بانر بالشكل بتاعنا
// بدل ما يعرض إشعار نظام افتراضي فوق الموقع المفتوح
function onFcmForegroundMessage(callback) {
  if (!messaging) return;
  try {
    messaging.onMessage((payload) => {
      const n = payload && payload.notification ? payload.notification : {};
      callback({ title: n.title || "", body: n.body || "" });
    });
  } catch (e) {}
}

// الفروع (فرع واحد: التجمع الخامس)
// locationMapUrl: لينك الـ "Embed a map" من Google Maps لكل فرع (بيتحط جوا iframe في مودال "العنوان")
// — سيبته فاضي دلوقتي وهتحطه بعدين لما يبقى عندك لينك الخريطة بتاع كل فرع (شوف SETUP.md).
const BRANCHES = {
  "5": {
    id: "5",
    name: "تجمع خامس",
    nameEn: "Fifth Settlement",
    location: "C Rancho, New Cairo 1, Cairo Governorate 4723331",
    locationEn: "C Rancho, New Cairo 1, Cairo Governorate 4723331",
    // ملحوظة: لينك maps.app.goo.gl القصير ده لينك تحويل (redirect) بس، ومينفعش يتحط جوا iframe مباشرة.
    // اللينك تحت شغال فورًا وبيوري نفس المكان (مبني من عنوان الفرع). لو عايز البن يظبط بالظبط 100%
    // على نقطة الفرع نفسه: من Google Maps دوس على الفرع -> Share -> Embed a map -> انسخ اللي جوا src="..." وحطه هنا.
    locationMapUrl:
      "https://www.google.com/maps?q=" +
      encodeURIComponent("C Rancho, New Cairo 1, Cairo Governorate 4723331") +
      "&output=embed",
    // لينك الموقع (بيتفتح في زر "فتح في خرائط جوجل")
    mapLink: "https://maps.app.goo.gl/LPhPY5V5XiBvUH3g9",
    adminUser: "user",
    authEmail: "user@mohand.local",
    whatsapp: "201061060662",
  },
};

// اسم/موقع الفرع باللغة الحالية للموقع
function branchName(branch) {
  if (!branch) return "";
  const lang = typeof getSiteLang === "function" ? getSiteLang() : "ar";
  return (lang === "en" && branch.nameEn) ? branch.nameEn : branch.name;
}
function branchLocation(branch) {
  if (!branch) return "";
  const lang = typeof getSiteLang === "function" ? getSiteLang() : "ar";
  return (lang === "en" && branch.locationEn) ? branch.locationEn : branch.location;
}

// أول رقم أوردر
const ORDER_CODE_START = 843;
