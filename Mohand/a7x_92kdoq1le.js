// ============================================================
// إعدادات Firebase — لازم تعبيها انت عشان الموقع يشتغل
// ============================================================
// من غير الإعدادات دي، مفيش طريقة إن تحديث المنيو أو الطلبات
// يوصل لكل الناس (مش بس اللي فاتح نفس الجهاز). ده شرح الخطوات
// بالتفصيل موجود في ملف SETUP.md اللي جنب الملف ده.
//
// اختصار الخطوات:
// 1) روح https://console.firebase.google.com وسجل دخول بجيميل
// 2) Add project -> اديله اي اسم -> كمل الخطوات (من غير Google Analytics أسهل)
// 3) من صفحة المشروع دوس على أيقونة </> (Web app) وسجل اسم للتطبيق
// 4) هيديك كائن firebaseConfig زي اللي تحت بالظبط، انسخه هنا مكان القيم الوهمية
// 5) من القائمة الجانبية: Build -> Firestore Database -> Create database
//    اختار وضع "production" وأي location قريب (زي eur3)
// 6) من تبويب Rules في Firestore، الصق القواعد الموجودة في SETUP.md واعمل Publish
// 7) من القائمة الجانبية: Build -> Authentication -> Get started -> فعّل
//    "Email/Password" -> بعدين من تبويب Users ضيف اليوزرين دول بالظبط:
//      البريد: vitwar1@mohand.local   -- كلمة المرور: (اختار كلمة سر قوية وخاصة بيك)
//      البريد: user@mohand.local   -- كلمة المرور: (اختار كلمة سر قوية وخاصة بيك)
// 8) عشان الإشعارات (Push Notifications) تشتغل حتى لو التطبيق مقفول:
//    Project settings -> Cloud Messaging -> تبويب "Web configuration" ->
//    تحت "Web Push certificates" دوس Generate key pair، وانسخ الـ
//    "Key pair" (يبدأ بحروف وأرقام طويلة) وحطه هنا في VAPID_KEY تحت.
//    الشرح بالتفصيل في SETUP.md.
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyB3NB597qrc-dV4Em0-iJ0fsM--OHxs6wc",
  authDomain: "mohand-e526f.firebaseapp.com",
  projectId: "mohand-e526f",
  storageBucket: "mohand-e526f.firebasestorage.app",
  messagingSenderId: "282019448619",
  appId: "1:282019448619:web:0a7952d57632ab3e14e76e",
};

// مفتاح الـ Web Push (VAPID) بتاع Cloud Messaging — لازم تحطه عشان الإشعارات تشتغل
const VAPID_KEY = "BKJf1tC-zCk-AOvgdRSrxKTeRUITgwhSDb-iZMYDGZVsdKDsvRnT3kqAKM1dNdfPr5KD98ezWOcQrHgQAgOpl14";
