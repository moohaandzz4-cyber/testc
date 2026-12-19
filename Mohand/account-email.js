/* C Rancho — تسجيل الدخول بالإيميل + شاشة الحساب + جلسة الزائر (للشات)
   - بيشتغل فوق نظام الحسابات الحالي: بيستخدم نفس Firebase Auth ونفس كولكشن customers،
     والموقع بيتعرّف على حسابات الإيميل/الباسورد تلقائيًا (providerId = "password").
   - لازم يكون "Email/Password" مفعّل في Firebase Console > Authentication > Sign-in method.
   - جلسة الزائر المجهولة (Anonymous) بتخلّي شات الدعم يشتغل من غير تسجيل دخول،
     ولازم "Anonymous" يكون مفعّل + قواعد Firestore تسمح (شوف FIRESTORE-CHAT-RULES.txt). */
(function () {
  "use strict";
  if (window.__cranchoAccountEmail) return;
  window.__cranchoAccountEmail = true;

  // ---------- بوابة شات الدعم: الاسم والرقم إجباريين قبل بدء المحادثة ----------
  // (الفورم موجود في index.html — هنا بنمنع البدء لو الاسم/الرقم ناقصين، ونملّا بيانات المسجّل تلقائيًا)
  (function supportGate() {
    var en0 = (function () { try { return (localStorage.getItem("vitwar_lang") || "ar").slice(0, 2) === "en"; } catch (e) { return false; } })();
    var M = en0 ? { name: "Please enter your name", phone: "Enter your 11-digit phone number" } : { name: "اكتب اسمك قبل ما تبدأ المحادثة", phone: "اكتب رقم موبايلك (11 رقم) قبل ما تبدأ المحادثة" };
    function fill() {
      var n = document.getElementById("supportFieldName"), p = document.getElementById("supportFieldPhone");
      if (!n || !p) return;
      var u = null, c = null;
      try { u = window.firebase && firebase.apps && firebase.apps.length ? firebase.auth().currentUser : null; } catch (e) {}
      try { c = JSON.parse(localStorage.getItem("vitwar_cached_customer") || "null"); } catch (e) {}
      if (u && u.isAnonymous) u = null;
      if (!n.value) n.value = (u && u.displayName) || (c && c.name) || "";
      if (!p.value && c && c.phone) p.value = c.phone;
    }
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest && t.closest("#browseSupportBtn, #headerSupportChatBtn")) setTimeout(fill, 60);
      var start = t.closest && t.closest("#startSupportChatBtn");
      if (!start) return;
      var name = (document.getElementById("supportFieldName") || {}).value || "";
      var phone = (document.getElementById("supportFieldPhone") || {}).value || "";
      var err = document.getElementById("supportFormError");
      var msg = !name.trim() ? M.name : !/^[0-9]{11}$/.test(phone.trim()) ? M.phone : "";
      if (msg) { e.stopImmediatePropagation(); e.preventDefault(); if (err) err.textContent = msg; }
    }, true); // capture: بيشتغل قبل معالج الزرار الأصلي
  })();

  // ---------- استنى Firebase لحد ما الـ bundle يهيّئه ----------
  var tries = 0;
  (function waitFirebase() {
    var ok = false;
    try { ok = !!(window.firebase && firebase.apps && firebase.apps.length && firebase.auth && firebase.firestore); } catch (e) {}
    if (ok) return init(firebase.auth(), firebase.firestore());
    if (++tries < 150) setTimeout(waitFirebase, 100); // لحد 15 ثانية
  })();

  function init(auth, db) {

  var en = (function () { try { return (localStorage.getItem("vitwar_lang") || document.documentElement.lang || "ar").slice(0, 2) === "en"; } catch (e) { return false; } })();
  var T = en ? {
    emailBtn: "Email sign in / My account", signin: "Sign in", signup: "Create account", reset: "Reset password",
    name: "Name", email: "Email", pass: "Password", pass2: "Password (6+ characters)", haveNo: "No account? Create one", haveYes: "Have an account? Sign in", forgot: "Forgot password?",
    close: "Close", signout: "Sign out", hello: "Hello", account: "My account", sentReset: "Reset link sent — check your inbox.", welcome: "Signed in successfully", bye: "Signed out",
    needName: "Please enter your name", needEmail: "Enter a valid email", needPass: "Password must be at least 6 characters", google: "Google account", withEmail: "Email account",
    errUser: "No account with this email", errPass: "Wrong email or password", errInUse: "This email is already registered", errWeak: "Password is too weak", errNet: "Network error, try again",
    errOp: "Email sign-in is not enabled yet", errMany: "Too many attempts, wait a bit", errGen: "Something went wrong, try again"
  } : {
    emailBtn: "الدخول بالإيميل / حسابي", signin: "تسجيل الدخول", signup: "إنشاء حساب", reset: "استرجاع كلمة المرور",
    name: "الاسم", email: "الإيميل", pass: "كلمة المرور", pass2: "كلمة المرور (6 حروف على الأقل)", haveNo: "معندكش حساب؟ أنشئ حساب", haveYes: "عندك حساب؟ سجّل دخول", forgot: "نسيت كلمة المرور؟",
    close: "إغلاق", signout: "تسجيل الخروج", hello: "أهلاً", account: "حسابي", sentReset: "بعتنالك لينك تغيير كلمة المرور — راجع الإيميل.", welcome: "تم تسجيل الدخول", bye: "تم تسجيل الخروج",
    needName: "اكتب اسمك", needEmail: "اكتب إيميل صحيح", needPass: "كلمة المرور لازم تكون 6 حروف على الأقل", google: "حساب جوجل", withEmail: "حساب إيميل",
    errUser: "مفيش حساب بالإيميل ده", errPass: "الإيميل أو كلمة المرور غلط", errInUse: "الإيميل ده متسجل قبل كده", errWeak: "كلمة المرور ضعيفة", errNet: "مشكلة في الاتصال، جرب تاني",
    errOp: "الدخول بالإيميل لسه مش مفعّل", errMany: "محاولات كتير، استنى شوية", errGen: "حصل خطأ، جرب تاني"
  };
  function errText(e) {
    switch (e && e.code) {
      case "auth/user-not-found": return T.errUser;
      case "auth/wrong-password": case "auth/invalid-credential": case "auth/invalid-login-credentials": return T.errPass;
      case "auth/email-already-in-use": return T.errInUse;
      case "auth/weak-password": return T.errWeak;
      case "auth/network-request-failed": return T.errNet;
      case "auth/operation-not-allowed": return T.errOp;
      case "auth/too-many-requests": return T.errMany;
      case "auth/invalid-email": return T.needEmail;
      default: return T.errGen;
    }
  }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(msg) {
    var el = document.createElement("div");
    el.textContent = msg;
    el.setAttribute("role", "status");
    el.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#222;color:#fff;padding:10px 16px;border-radius:12px;z-index:100001;font-size:.9rem;max-width:90vw";
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2800);
  }

  // ---------- جلسة الزائر (للشات) ----------
  var anonFailed = false;
  auth.onAuthStateChanged(function (u) {
    if (!u && !anonFailed) auth.signInAnonymously().catch(function (e) { anonFailed = true; console.warn("anonymous sign-in unavailable:", e && e.code); });
    refreshButtons();
  });
  function realUser() { var u = auth.currentUser; return u && !u.isAnonymous ? u : null; }

  // ---------- المودال ----------
  var host = null, view = "signin";
  function ensureStyle() {
    if (document.getElementById("emailAuthStyle")) return;
    var st = document.createElement("style");
    st.id = "emailAuthStyle";
    st.textContent = "#emailAuthHost{position:fixed;inset:0;z-index:100000;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(0,0,0,.55)}" +
      "#emailAuthHost.open{display:flex}#emailAuthHost .ea-box{background:var(--card,#fff);color:var(--text,#111);width:100%;max-width:380px;max-height:92vh;overflow:auto;border-radius:18px;padding:18px}" +
      "#emailAuthHost h3{margin:0 0 12px}#emailAuthHost label{display:block;font-size:.85rem;margin:8px 0 4px}" +
      "#emailAuthHost input{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:10px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit}" +
      "#emailAuthHost .ea-btn{width:100%;margin-top:12px;padding:12px;border:0;border-radius:12px;background:#d62828;color:#fff;font:inherit;font-weight:700;cursor:pointer}" +
      "#emailAuthHost .ea-btn:disabled{opacity:.6}#emailAuthHost .ea-link{background:none;border:0;color:inherit;text-decoration:underline;margin-top:10px;cursor:pointer;font:inherit;font-size:.88rem;padding:4px 0;display:block}" +
      "#emailAuthHost .ea-btn.sec{background:rgba(128,128,128,.2);color:inherit}#emailAuthHost .ea-err{color:#d33;min-height:1.2em;margin:8px 0 0;font-size:.88rem}";
    document.head.appendChild(st);
  }
  function open(v) { ensureStyle(); if (!host) { host = document.createElement("div"); host.id = "emailAuthHost"; host.addEventListener("click", function (e) { if (e.target === host) close(); }); document.body.appendChild(host); } view = v || (realUser() ? "account" : "signin"); render(); host.classList.add("open"); }
  function close() { if (host) host.classList.remove("open"); }
  function render() {
    var u = realUser(), h = "";
    if (u) view = "account";
    else if (view === "account") view = "signin";
    if (view === "account") {
      var isGoogle = u.providerData.some(function (p) { return p.providerId === "google.com"; });
      var hasPass = u.providerData.some(function (p) { return p.providerId === "password"; });
      h = "<h3>" + T.account + "</h3><p>" + T.hello + " " + esc(u.displayName || "") + "</p><p style='opacity:.75;direction:ltr;text-align:start'>" + esc(u.email || "") + "</p><p style='opacity:.75;font-size:.85rem'>" + (isGoogle ? T.google : T.withEmail) + "</p>" +
        (hasPass && u.email ? "<button class='ea-btn sec' data-ea='sendreset'>" + T.reset + "</button>" : "") +
        "<button class='ea-btn' data-ea='signout'>" + T.signout + "</button><button class='ea-link' data-ea='close'>" + T.close + "</button>";
    } else if (view === "reset") {
      h = "<h3>" + T.reset + "</h3><label>" + T.email + "</label><input id='eaEmail' type='email' autocomplete='email' dir='ltr' /><p class='ea-err' id='eaErr'></p><button class='ea-btn' data-ea='doreset'>" + T.reset + "</button><button class='ea-link' data-ea='v:signin'>" + T.signin + "</button>";
    } else {
      var su = view === "signup";
      h = "<h3>" + (su ? T.signup : T.signin) + "</h3>" + (su ? "<label>" + T.name + "</label><input id='eaName' type='text' maxlength='60' autocomplete='name' />" : "") +
        "<label>" + T.email + "</label><input id='eaEmail' type='email' autocomplete='email' dir='ltr' /><label>" + (su ? T.pass2 : T.pass) + "</label><input id='eaPass' type='password' autocomplete='" + (su ? "new-password" : "current-password") + "' dir='ltr' />" +
        "<p class='ea-err' id='eaErr'></p><button class='ea-btn' data-ea='" + (su ? "dosignup" : "dosignin") + "'>" + (su ? T.signup : T.signin) + "</button>" +
        "<button class='ea-link' data-ea='v:" + (su ? "signin" : "signup") + "'>" + (su ? T.haveYes : T.haveNo) + "</button>" + (su ? "" : "<button class='ea-link' data-ea='v:reset'>" + T.forgot + "</button>") + "<button class='ea-link' data-ea='close'>" + T.close + "</button>";
    }
    host.innerHTML = "<div class='ea-box' role='dialog' aria-modal='true'>" + h + "</div>";
    host.querySelectorAll("[data-ea]").forEach(function (b) { b.addEventListener("click", function () { act(b.getAttribute("data-ea"), b); }); });
    host.querySelectorAll("input").forEach(function (i) { i.addEventListener("keydown", function (e) { if (e.key === "Enter") { var p = host.querySelector(".ea-btn:not(.sec)"); if (p) p.click(); } }); });
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; }
  function setErr(m) { var el = document.getElementById("eaErr"); if (el) el.textContent = m || ""; }
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  async function act(a, btn) {
    if (a === "close") return close();
    if (a.indexOf("v:") === 0) { view = a.slice(2); return render(); }
    if (a === "signout") { try { await auth.signOut(); toast(T.bye); } catch (e) {} close(); return refreshButtons(); }
    btn.disabled = true; setErr("");
    try {
      if (a === "dosignin") {
        var em = val("eaEmail"), pw = document.getElementById("eaPass").value;
        if (!emailRe.test(em)) return setErr(T.needEmail);
        if (!pw) return setErr(T.needPass);
        await auth.signInWithEmailAndPassword(em, pw);
        toast(T.welcome); close();
      } else if (a === "dosignup") {
        var nm = val("eaName"), em2 = val("eaEmail"), pw2 = document.getElementById("eaPass").value;
        if (!nm) return setErr(T.needName);
        if (!emailRe.test(em2)) return setErr(T.needEmail);
        if (pw2.length < 6) return setErr(T.needPass);
        var cred = await auth.createUserWithEmailAndPassword(em2, pw2);
        await cred.user.updateProfile({ displayName: nm });
        try { await db.collection("customers").doc(cred.user.uid).set({ name: nm, email: em2, provider: "password", createdAt: Date.now() }, { merge: true }); } catch (e) { console.error(e); }
        toast(T.welcome); close();
      } else if (a === "doreset" || a === "sendreset") {
        var target = a === "sendreset" ? (realUser() && realUser().email) : val("eaEmail");
        if (!emailRe.test(target || "")) return setErr(T.needEmail);
        await auth.sendPasswordResetEmail(target);
        toast(T.sentReset); if (a === "doreset") { view = "signin"; render(); }
      }
    } catch (e) { console.error(e); setErr(errText(e)); }
    finally { btn.disabled = false; refreshButtons(); }
  }

  // ---------- أزرار الدخول ----------
  function refreshButtons() { document.querySelectorAll("[data-ea-entry]").forEach(function (b) { b.textContent = (realUser() ? "👤 " : "📧 ") + T.emailBtn; }); }
  function addEntryButtons() {
    var group = document.querySelector(".browse-account-group");
    if (group && !group.querySelector("#browseEmailAuthBtn")) {
      var b = document.createElement("button");
      b.id = "browseEmailAuthBtn"; b.type = "button"; b.className = "browse-menu-item tap-fx"; b.setAttribute("data-ea-entry", "1");
      b.addEventListener("click", function () { open(); });
      var g = group.querySelector("#browseGoogleAuthBtn");
      if (g && g.nextSibling) group.insertBefore(b, g.nextSibling); else group.appendChild(b);
    }
    var acts = document.getElementById("branchLoginBoxActions");
    if (acts && acts.querySelector("#branchLoginBoxSignInBtn") && !acts.querySelector("#branchLoginBoxEmailBtn")) {
      var b2 = document.createElement("button");
      b2.id = "branchLoginBoxEmailBtn"; b2.type = "button"; b2.className = "glass-btn-secondary glass-btn tap-fx branch-login-box-btn"; b2.setAttribute("data-ea-entry", "1");
      b2.addEventListener("click", function () { open("signin"); });
      acts.appendChild(b2);
    }
    refreshButtons();
  }
  addEntryButtons();
  var acts0 = document.getElementById("branchLoginBoxActions");
  if (acts0 && window.MutationObserver) new MutationObserver(function () { addEntryButtons(); }).observe(acts0, { childList: true });
  var grp0 = document.querySelector(".browse-account-group");
  if (grp0 && window.MutationObserver) new MutationObserver(function () { if (!grp0.querySelector("#browseEmailAuthBtn")) addEntryButtons(); }).observe(grp0, { childList: true });
  window.CRanchoEmailAuth = { open: open };
  }
})();
