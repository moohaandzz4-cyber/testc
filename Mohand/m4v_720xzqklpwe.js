// ============================================================
// منطق صفحة العميل
// ============================================================

// ---------- قفل سكرول الصفحة اللي وراء أي نافذة/بانل مفتوح ----------
// (عدّاد عشان لو أكتر من نافذة مفتوحة فوق بعض، السكرول يفضل مقفول لحد ما كلهم يتقفلوا)
let openOverlaysCount = 0;
let savedScrollY = 0;
function lockBodyScroll() {
  openOverlaysCount++;
  if (openOverlaysCount === 1) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.body.style.position = "fixed";
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.documentElement.classList.add("no-scroll");
  }
}
function unlockBodyScroll() {
  openOverlaysCount = Math.max(0, openOverlaysCount - 1);
  if (openOverlaysCount === 0) {
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    document.documentElement.classList.remove("no-scroll");
    window.scrollTo(0, savedScrollY);
  }
}

// ---------- التنقل بين الصفحات (زرار الرجوع في الموبايل بيقفل آخر صفحة مفتوحة) ----------
const vtNav = { stack: [], ignore: 0, pendingPush: 0 };
function vtNavPush(id) {
  vtNav.stack.push(id);
  try {
    if (vtNav.ignore > 0) vtNav.pendingPush++; // استنى لحد ما رجوع سابق يخلص
    else history.pushState({ vtPage: id }, "");
  } catch (e) {}
}
function vtNavRemove(id, fromPop) {
  const i = vtNav.stack.lastIndexOf(id);
  if (i < 0) return;
  vtNav.stack.splice(i, 1);
  if (fromPop) return;
  try {
    if (vtNav.pendingPush > 0) { vtNav.pendingPush--; return; }
    vtNav.ignore++;
    history.back();
  } catch (e) {}
}
function vtNavCloseById(id) {
  if (id === "cartDrawer") { closeCartDrawer(true); return; }
  const el = document.getElementById(id);
  if (el) closeModalPop(el, true);
}
window.addEventListener("popstate", () => {
  if (vtNav.ignore > 0) {
    vtNav.ignore--;
    if (vtNav.ignore === 0) {
      while (vtNav.pendingPush > 0) {
        vtNav.pendingPush--;
        try { history.pushState({ vtPage: "pending" }, ""); } catch (e) {}
      }
    }
    return;
  }
  const id = vtNav.stack[vtNav.stack.length - 1];
  if (id) vtNavCloseById(id);
});

// ---------- فتح أي صفحة (مودال): حركة انزلاق ناعمة زي الآيفون ----------
function openModalPop(modalEl, triggerEl) {
  if (!modalEl) return;
  if (modalEl.classList.contains("open") && !modalEl.classList.contains("closing")) return; // متفتحش مرتين وتقفل السكرول مرتين
  const panel = modalEl.querySelector(".product-modal-panel");
  if (panel) {
    if (triggerEl && triggerEl.getBoundingClientRect) {
      const r = triggerEl.getBoundingClientRect();
      const originX = r.left + r.width / 2 - window.innerWidth / 2;
      const originY = r.top + r.height / 2 - window.innerHeight / 2;
      panel.style.setProperty("--origin-x", originX + "px");
      panel.style.setProperty("--origin-y", originY + "px");
    } else {
      panel.style.setProperty("--origin-x", "0px");
      panel.style.setProperty("--origin-y", "0px");
    }
    panel.scrollTop = 0;
    const scroller = modalEl.querySelector(".page-scroll");
    if (scroller) scroller.scrollTop = 0;
  }
  const wasClosing = modalEl.classList.contains("closing");
  modalEl.classList.remove("closing");
  modalEl.classList.add("open", "vt-anim");
  clearTimeout(modalEl._vtAnimT);
  modalEl._vtAnimT = setTimeout(() => modalEl.classList.remove("vt-anim"), 520);
  if (!wasClosing) {
    lockBodyScroll();
    vtNavPush(modalEl.id);
  }
}

function closeModalPop(modalEl, fromPop) {
  if (!modalEl || !modalEl.classList.contains("open") || modalEl.classList.contains("closing")) return;
  const panel = modalEl.querySelector(".product-modal-panel");
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    modalEl.classList.remove("open", "closing", "vt-anim");
    panel?.removeEventListener("animationend", finish);
  };
  modalEl.classList.remove("vt-anim");
  modalEl.classList.add("closing");
  unlockBodyScroll();
  vtNavRemove(modalEl.id, fromPop);
  if (modalEl.id === "reviewsModal" && typeof closeReviewSheet === "function") closeReviewSheet();
  if (panel) {
    panel.addEventListener("animationend", finish, { once: true });
  }
  setTimeout(finish, 460);
}

const state = {
  branchId: sessionStorage.getItem("vitwar_branch") || null,
  branchStatus: "open",
  deliveryEnabled: true,
  cafeEnabled: true,
  pickupEnabled: true,
  selectedCafe: null,
  selectedPickup: null,
  categories: [],
  products: [],
  offers: [],
  addons: [],
  activeCategory: "all",
  cart: JSON.parse(localStorage.getItem("vitwar_cart") || "[]"),
  modalProduct: null,
  modalIsOffer: false,
  modalSelection: { variants: {}, noPriceVariants: {}, addons: {}, qty: 1 },
  googleUser: null,
  customerProfile: null, // { uid, name, phone } - لما العميل يعمل تسجيل دخول بالرقم والباسورد
  checkoutType: null,
  paymentMethod: null,
  branchSyncUnsub: null,
  pendingAddonId: null,
  favorites: [],
  customerOrders: [],
  customerFavoritesUnsub: null,
  customerOrdersUnsub: null,
  orderTrackingUnsub: null,
};

// ---------- توفر الصنف: بياخد في الاعتبار الفلاج اليدوي وكمية المخزون ----------
function isProductAvailable(p) {
  if (!p) return false;
  if (p.available === false) return false;
  if (typeof p.stock === "number" && p.stock <= 0) return false;
  return true;
}

function sanitizeCart() {
  const valid = state.cart.filter(
    (i) => i && i.cartItemId && typeof i.unitPrice === "number" && i.name && i.image
  );
  valid.forEach((i) => {
    if (!Array.isArray(i.variantLabels)) i.variantLabels = [];
    if (!Array.isArray(i.noPriceLabels)) i.noPriceLabels = [];
    if (!Array.isArray(i.addonLabels)) i.addonLabels = [];
  });
  if (valid.length !== state.cart.length) {
    state.cart = valid;
    localStorage.setItem("vitwar_cart", JSON.stringify(state.cart));
  }
}
sanitizeCart();

// ---------- اختيار الفرع ----------
function renderBranchOptions() {
  const box = document.getElementById("branchOptions");
  box.innerHTML = (typeof visibleBranches === "function" ? visibleBranches() : Object.values(BRANCHES))
    .map(
      (b) => `
      <button class="branch-option-btn tap-fx" data-branch="${b.id}">
        <span class="branch-option-name">${branchName(b)}</span>
        <span class="branch-option-loc">${branchLocation(b)}</span>
      </button>`
    )
    .join("");
  box.querySelectorAll("[data-branch]").forEach((btn) => {
    btn.addEventListener("click", () => selectBranch(btn.dataset.branch));
  });
}

function updateBranchBadge() {
  const badge = document.getElementById("branchBadge");
  if (badge && state.branchId && BRANCHES[state.branchId]) {
    badge.textContent = branchShortLabel(BRANCHES[state.branchId]);
  }
  if (typeof renderHomeFooter === "function") renderHomeFooter();
}

function branchShortLabel(b) {
  if (!b) return "";
  if (b.shortLabel) return b.shortLabel;
  return String(b.id) === "5" ? "5th" : branchName(b);
}

function selectBranch(branchId) {
  state.branchId = branchId;
  sessionStorage.setItem("vitwar_branch", branchId);
  document.getElementById("branchSelectScreen").style.display = "none";
  document.getElementById("siteWrap").style.display = "block";
  updateBranchBadge();
  startBranchSync();
  startBroadcastListener(branchId);
  setupPushForBranch(branchId);
  if (typeof startPresenceHeartbeat === "function") startPresenceHeartbeat(branchId);
}

// ============================================================
// التقييمات (Reviews) — شاشة اختيار الفرع
// ============================================================
const RATING_COUNT_BASE = 0; // مفيش رقم تقييمات ثابت — بيتحسب من التقييمات الحقيقية بس
function getExtraReviewsCount() {
  return parseInt(localStorage.getItem("vitwar_extra_reviews_count") || "0", 10) || 0;
}
function bumpExtraReviewsCount() {
  const next = getExtraReviewsCount() + 1;
  localStorage.setItem("vitwar_extra_reviews_count", String(next));
  return next;
}
function getRatingCount() {
  if (firebaseReady) return RATING_COUNT_BASE + sharedReviewsCache.length;
  return RATING_COUNT_BASE + getExtraReviewsCount();
}

// ---------- تاريخ التقييمات الديناميكي ----------
// كل تقييم تجريبي عنده "daysAgo" (عمره بالأيام وقت الإطلاق)، وبنحسب من نقطة مرجعية ثابتة
// عشان التاريخ يزيد لوحده مع الوقت الحقيقي (مثلاً "من 3 أيام" تبقى "من 4 أيام" بعد 24 ساعة تلقائياً)
const REVIEWS_EPOCH = new Date("2026-12-19T00:00:00Z").getTime();

function formatRelativeTime(daysAgo, lang) {
  const elapsedDays = Math.floor((Date.now() - REVIEWS_EPOCH) / 86400000);
  const days = Math.max(0, (daysAgo || 0) + elapsedDays);
  const isEn = lang === "en";
  if (days <= 0) return isEn ? "Just now" : "الآن";
  if (days === 1) return isEn ? "1 day ago" : "من يوم";
  if (days === 2) return isEn ? "2 days ago" : "من يومين";
  if (days < 7) return isEn ? `${days} days ago` : `من ${days} أيام`;
  const weeks = Math.round(days / 7);
  if (days < 30) {
    if (weeks === 1) return isEn ? "1 week ago" : "من أسبوع";
    if (weeks === 2) return isEn ? "2 weeks ago" : "من أسبوعين";
    return isEn ? `${weeks} weeks ago` : `من ${weeks} أسابيع`;
  }
  const months = Math.round(days / 30);
  if (days < 365) {
    if (months === 1) return isEn ? "1 month ago" : "من شهر";
    if (months === 2) return isEn ? "2 months ago" : "من شهرين";
    return isEn ? `${months} months ago` : `من ${months} شهور`;
  }
  const years = Math.round(days / 365);
  if (years === 1) return isEn ? "1 year ago" : "من سنة";
  return isEn ? `${years} years ago` : `من ${years} سنين`;
}

// نفس الحساب لكن بناءً على وقت إرسال تقييم حقيقي من عميل (createdAt) بدل daysAgo ثابت
function formatReviewTimeFromCreatedAt(createdAt, lang) {
  const days = Math.floor((Date.now() - (createdAt || Date.now())) / 86400000);
  return formatRelativeTime(days, lang);
}

// ---------- متوسط التقييم ونسب النجوم — بيتحسبوا ديناميك من التقييمات الفعلية بدل رقم ثابت ----------
function computeRatingStats() {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  SEED_REVIEWS.forEach((r) => { counts[r.stars] = (counts[r.stars] || 0) + 1; });
  const extra = getExtraReviews();
  extra.forEach((r) => { counts[r.stars] = (counts[r.stars] || 0) + 1; });
  const total = SEED_REVIEWS.length + extra.length;
  let sum = 0;
  for (let s = 1; s <= 5; s++) sum += s * counts[s];
  const avg = total ? sum / total : 0;
  const breakdown = [5, 4, 3, 2, 1].map((s) => ({
    stars: s,
    pct: total ? Math.round((counts[s] / total) * 100) : 0,
  }));
  return { avg, breakdown, total };
}

// تقييمات تجريبية (Seed) — نصوص عربي/إنجليزي عشان تتحدث مع اللغة
// تقييمات مخزنة (Seed) — نصوص عربي/إنجليزي عشان تتحدث مع اللغة
const SEED_REVIEWS = [
  { name: "منى عادل", stars: 5, textAr: "المكان تحفة والطلبات بتوصل بسرعة، البرجر والكريب تحفة 😍", textEn: "Lovely place and fast delivery, the burgers and crepes are amazing 😍", daysAgo: 3 },
  { name: "Ahmed Nabil", stars: 5, textAr: "أحسن مطعم برجر وكريب في المنطقة من ناحية الطعم والخدمة", textEn: "Best burger & crepe restaurant in the area, great taste and service", daysAgo: 7 },
  { name: "سارة يوسف", stars: 4, textAr: "طعم جميل بس التغليف ممكن يتحسن شوية", textEn: "Great taste, packaging could be a bit better", daysAgo: 14 },
  { name: "Karim Hossam", stars: 5, textAr: "بجد بحب الكريب بتاعهم، طلبت أكتر من مرة", textEn: "I really love their crepes, ordered more than once", daysAgo: 21 },
  { name: "نورهان طارق", stars: 5, textAr: "خدمة سريعة واهتمام بالتفاصيل، شكراً سي رانشو", textEn: "Fast service and attention to detail, thank you C Rancho", daysAgo: 30 },
  { name: "Mostafa Adel", stars: 4, textAr: "جودة كويسة والأسعار مناسبة", textEn: "Good quality and fair prices", daysAgo: 30 },
  { name: "ياسمين عمرو", stars: 5, textAr: "من أفضل تجارب التوصيل اللي جربتها، هطلب تاني أكيد", textEn: "One of the best delivery experiences I've had, will order again", daysAgo: 60 },
  { name: "Hassan Ali", stars: 3, textAr: "الطلب اتأخر شوية بس الطعم عوّض", textEn: "Order was a bit late but the taste made up for it", daysAgo: 60 },
  { name: "دينا محمود", stars: 5, textAr: "المكان نضيف والطاقم لطيف جداً", textEn: "The place is clean and the staff are very friendly", daysAgo: 90 },
  { name: "Omar Khaled", stars: 4, textAr: "تجربة حلوة عموماً، هكرر تاني", textEn: "Overall a nice experience, will come back", daysAgo: 90 },
  { name: "Mostafa Adel", stars: 5, textAr: "المكان تحفة والطلبات بتوصل بسرعة، تجربة رهيبة 😍", textEn: "Lovely place, orders arrive fast — amazing experience 😍", daysAgo: 21 },
  { name: "Rana Magdy", stars: 5, textAr: "أحسن مطعم برجر وكريب جربته من ناحية الطعم والخدمة", textEn: "Best burger & crepe restaurant I've tried in terms of taste and service", daysAgo: 90 },
  { name: "Sherif Adham", stars: 5, textAr: "بجد بحب البرجر بتاعهم، طلبت أكتر من مرة ومحصلش خيبة أمل", textEn: "I really love their burgers, ordered many times and never disappointed", daysAgo: 180 },
  { name: "Farida Mohamed", stars: 5, textAr: "خدمة سريعة واهتمام بالتفاصيل، شكراً سي رانشو ❤", textEn: "Fast service and attention to detail, thank you C Rancho ❤", daysAgo: 4 },
  { name: "Dalia Fouad", stars: 5, textAr: "من أفضل تجارب التوصيل اللي جربتها، هطلب تاني أكيد", textEn: "One of the best delivery experiences I've had, will order again for sure", daysAgo: 21 },
  { name: "Hedeer Mostafa", stars: 5, textAr: "المكان نضيف والطاقم لطيف جداً ومحترم", textEn: "The place is clean and the staff are very kind and respectful", daysAgo: 90 },
  { name: "Peter Nabil", stars: 5, textAr: "الطعم فوق الوصف، والتغليف أنيق جداً", textEn: "The taste is beyond words, and the packaging is very elegant", daysAgo: 180 },
  { name: "Jihad Adel", stars: 5, textAr: "جربت البرجر والكريب وكانوا رائعين", textEn: "Tried the burger and the crepe, both were fantastic", daysAgo: 4 },
  { name: "Verina Nabil", stars: 5, textAr: "سعر مناسب مقابل الجودة العالية اللي بتقدمها", textEn: "Fair price for the high quality they offer", daysAgo: 21 },
  { name: "Mostafa Adel", stars: 5, textAr: "فريق العمل بشوش ومتعاون جداً، تجربة ممتعة", textEn: "The staff are friendly and cooperative, a delightful experience", daysAgo: 90 },
  { name: "رنا مجدي", stars: 5, textAr: "الطلب وصل ساخن ومظبوط في معاده بالظبط", textEn: "The order arrived hot and right on time", daysAgo: 180 },
  { name: "Sherif Adham", stars: 5, textAr: "مكاني المفضل للقعدة مع صحابي، الجو حلو أوي", textEn: "My favorite spot to hang out with friends, the vibe is amazing", daysAgo: 4 },
  { name: "فريدة محمد", stars: 5, textAr: "لسه بجرب حاجات جديدة من المنيو وكل حاجة بتعجبني", textEn: "Still trying new items from the menu and loving everything", daysAgo: 21 },
  { name: "Dalia Fouad", stars: 5, textAr: "تصميم المكان جميل والإضاءة مريحة جداً للعين", textEn: "The place design is beautiful and the lighting is very comfortable", daysAgo: 90 },
  { name: "هدير مصطفى", stars: 5, textAr: "خدمة العملاء ردت عليا بسرعة وحلت مشكلتي فوراً", textEn: "Customer service replied quickly and solved my issue instantly", daysAgo: 180 },
  { name: "Peter Nabil", stars: 5, textAr: "البرجر هنا مالوش حل، خصوصاً الكلاسيك", textEn: "The burgers here are unbeatable, especially the classic", daysAgo: 4 },
  { name: "جهاد عادل", stars: 5, textAr: "بطلب منهم كل أسبوع، جودة ثابتة من غير ما تقل", textEn: "I order from them every week, consistent quality that never drops", daysAgo: 21 },
  { name: "Verina Nabil", stars: 5, textAr: "الكريب بتاعهم من أحلى كريب اكلته في حياتي", textEn: "Their crepes are some of the best I've ever had", daysAgo: 90 },
  { name: "Mostafa Adel", stars: 5, textAr: "التطبيق سهل الاستخدام والطلب بياخد ثواني بس", textEn: "The app is easy to use and ordering takes just seconds", daysAgo: 180 },
  { name: "Rana Magdy", stars: 5, textAr: "عندهم عروض حلوة ومتجددة باستمرار", textEn: "They have great and constantly updated offers", daysAgo: 4 },
  { name: "Sherif Adham", stars: 5, textAr: "التوصيل كان أسرع من المتوقع بكتير", textEn: "Delivery was much faster than expected", daysAgo: 21 },
  { name: "Farida Mohamed", stars: 5, textAr: "جو المكان يخلي أي زيارة تبقى مميزة", textEn: "The atmosphere makes every visit feel special", daysAgo: 90 },
  { name: "Dalia Fouad", stars: 5, textAr: "أول مرة أزور وحبيت التجربة من كل النواحي", textEn: "First visit and I loved the experience in every way", daysAgo: 180 },
  { name: "Hedeer Mostafa", stars: 5, textAr: "النكهات مبتكرة وفيها لمسة مختلفة عن أي مكان تاني", textEn: "The flavors are creative with a unique twist you won't find elsewhere", daysAgo: 4 },
  { name: "Peter Nabil", stars: 5, textAr: "عيلتي كلها بقت بتطلب من هنا بقالها شهور", textEn: "My whole family has been ordering from here for months", daysAgo: 21 },
  { name: "Jihad Adel", stars: 5, textAr: "الأسعار معقولة جداً بالنسبة لجودة المنتج", textEn: "Very reasonable prices for the product quality", daysAgo: 90 },
  { name: "Verina Nabil", stars: 5, textAr: "حبيت إنهم بيردوا بسرعة على أي استفسار", textEn: "I loved how quickly they respond to any inquiry", daysAgo: 180 },
  { name: "Mostafa Adel", stars: 5, textAr: "البطاطس بتاعتهم لذيذة جداً في أي وقت", textEn: "Their fries are amazing any time", daysAgo: 4 },
  { name: "رنا مجدي", stars: 5, textAr: "تجربة تستاهل كل نجومها، هرجع تاني أكيد", textEn: "An experience that deserves every star, I'll definitely be back", daysAgo: 21 },
  { name: "Sherif Adham", stars: 5, textAr: "بصراحة فاق توقعاتي، وربنا يوفقهم دايماً", textEn: "Honestly exceeded my expectations, wishing them continued success", daysAgo: 90 },
  { name: "Hazem Nasser", stars: 4, textAr: "المكان كويس بس مواعيد التوصيل ممكن تتظبط أكتر", textEn: "The place is good but delivery times could be more consistent", daysAgo: 3 },
  { name: "أحمد سامي", stars: 4, textAr: "الطعم حلو بس كنت متوقع كمية أكبر شوية", textEn: "Nice taste, though I expected a slightly bigger portion", daysAgo: 14 },
  { name: "Adham Fekry", stars: 4, textAr: "خدمة لطيفة لكن الزحمة بتأخر الطلب أحياناً", textEn: "Nice service but the crowd sometimes delays the order", daysAgo: 60 },
  { name: "نور الهدى خالد", stars: 4, textAr: "الأوردر وصل سخن ولذيذ، بس ياريت التوصيل يكون أسرع شوية", textEn: "The order arrived hot and delicious, just wish delivery was a bit faster", daysAgo: 150 },
  { name: "Hany Fawzy", stars: 4, textAr: "عموماً تجربة كويسة وهعاود اطلب تاني", textEn: "Overall a good experience and I'll order again", daysAgo: 3 },
  { name: "سيف الدين", stars: 4, textAr: "الأسعار حلوة بس ممكن يزودوا خيارات المنيو", textEn: "Good prices but menu options could be expanded", daysAgo: 14 },
  { name: "Nourhan Tarek", stars: 4, textAr: "حبيت المكان لكن مفيش أماكن جلوس كتير", textEn: "Liked the place but there isn't a lot of seating", daysAgo: 60 },
  { name: "Youssef Tarek", stars: 4, textAr: "التطبيق شغال كويس عدا شوية بطء أحياناً", textEn: "The app works well aside from occasional slowness", daysAgo: 150 },
  { name: "Aya Gamal", stars: 4, textAr: "الطلب كان مظبوط بس اتأخر شوية عن الميعاد", textEn: "The order was correct but arrived a bit late", daysAgo: 3 },
  { name: "Hazem Nasser", stars: 4, textAr: "الطعم جيد جداً، بس محتاجين يزودوا تنوع النكهات", textEn: "Taste is very good, just needs more flavor variety", daysAgo: 14 },
  { name: "Ahmed Samy", stars: 4, textAr: "خدمة جيدة وسعر مناسب، تجربة تستاهل التكرار", textEn: "Good service and fair price, worth repeating", daysAgo: 60 },
  { name: "Adham Fekry", stars: 4, textAr: "عجبني الاهتمام بالتفاصيل رغم بعض التأخير البسيط", textEn: "I liked the attention to detail despite a minor delay", daysAgo: 150 },
  { name: "Nour Elhoda Khaled", stars: 4, textAr: "النظافة كويسة والطاقم متعاون بشكل عام", textEn: "Cleanliness is good and staff are generally cooperative", daysAgo: 3 },
  { name: "Hany Fawzy", stars: 4, textAr: "تجربة مرضية، وفي مجال بسيط للتحسين في التغليف", textEn: "Satisfying experience, with slight room to improve packaging", daysAgo: 14 },
  { name: "Seif Eldin", stars: 4, textAr: "الطعم قريب من الممتاز، محتاج بس لمسة نهائية", textEn: "Taste is close to excellent, just needs a final touch", daysAgo: 60 },
  { name: "نورهان طارق", stars: 4, textAr: "سعر معقول وجودة كويسة، هجربه تاني قريب", textEn: "Reasonable price and good quality, I'll try it again soon", daysAgo: 150 },
  { name: "Youssef Tarek", stars: 4, textAr: "المكان مريح والخدمة سريعة في أغلب الأوقات", textEn: "The place is comfortable and service is fast most of the time", daysAgo: 3 },
  { name: "Menna Allah Sami", stars: 3, textAr: "متوسط بشكل عام، ممكن يتحسن في سرعة التوصيل", textEn: "Average overall, delivery speed could improve", daysAgo: 30 },
  { name: "Mahmoud Yasser", stars: 3, textAr: "الطعم كويس بس التغليف اتفتح وقت التوصيل", textEn: "Taste was fine but the packaging opened during delivery", daysAgo: 120 },
  { name: "Salma Ibrahim", stars: 3, textAr: "الخدمة عادية والانتظار كان أطول من المتوقع", textEn: "Service was average and the wait was longer than expected", daysAgo: 2 },
  { name: "Lina Sameh", stars: 3, textAr: "تجربة مقبولة، لكن محتاجة تحسينات في التنظيم", textEn: "An acceptable experience, but needs improvements in organization", daysAgo: 7 },
];

function getLocalReviews() {
  try { return JSON.parse(localStorage.getItem("vitwar_local_reviews") || "[]"); }
  catch (e) { return []; }
}
function saveLocalReview(review) {
  const list = getLocalReviews();
  list.unshift(review);
  try { localStorage.setItem("vitwar_local_reviews", JSON.stringify(list.slice(0, 50))); } catch (e) {}
}

// لو فايربيز شغال، بنبعت التقييم لكولكشن عامة (reviews) عشان يبقى مشترك بين كل العملاء
async function pushReviewToFirestore(review) {
  try {
    if (!firebaseReady || !db) return false;
    await db.collection("reviews").add({
      name: review.name,
      stars: review.stars,
      comment: review.text,
      createdAt: Date.now(),
    });
    return true;
  } catch (e) {
    // بيفشل غالبًا لو قواعد Firestore (Rules) متظبطتش صح لكولكشن reviews - شوف SETUP.md
    console.error("Review save error:", e);
    return false;
  }
}

// ---------- كاش التقييمات المشتركة (بتتحدث لحظيًا من subscribeAllReviews) ----------
// ده اللي بيخلي أي تقييم جديد يتخزن ويبان لكل العملاء على أي جهاز، مش بس اللي كتبه
// (بدل ما كان بيتخزن في localStorage بس وميبانش غير عند اللي كتبه هو).
let sharedReviewsCache = [];
const REVIEWS_VISIBLE_FROM = new Date("2026-12-18T00:00:00+02:00").getTime();
// تقييمات الاختبار (اللي فيها كلمة اختبار/تست/test) مابتظهرش للعملاء
function isTestReview(r) {
  const txt = String((r && (r.comment || r.text)) || "") + " " + String((r && r.name) || "");
  return /اختبار|إختبار|تست|\btest(ing)?\b/i.test(txt);
}
function getExtraReviews() {
  if (firebaseReady) {
    return sharedReviewsCache.filter((r) => (r.createdAt || 0) >= REVIEWS_VISIBLE_FROM && !isTestReview(r)).map((r) => ({
      name: r.name,
      stars: r.stars,
      text: r.comment,
      createdAt: r.createdAt,
    }));
  }
  return getLocalReviews().filter((r) => !isTestReview(r));
}
function startReviewsSubscription() {
  if (!firebaseReady) return;
  subscribeAllReviews((reviews) => {
    sharedReviewsCache = reviews;
    renderRatingBadge();
    renderReviewsBars();
    renderReviewsList();
    if (typeof renderHomeSections === "function") renderHomeSections();
  });
}

function renderRatingBadge() {
  const avg = document.getElementById("ratingAvgText");
  const count = document.getElementById("ratingCountText");
  const modalCount = document.getElementById("reviewsModalCount");
  const modalScore = document.getElementById("reviewsSummaryScore");
  const stats = computeRatingStats();
  const ratingCount = stats.total;
  const hasReviews = ratingCount > 0;
  const badge = document.getElementById("ratingBadge");
  if (badge) badge.style.display = hasReviews ? "" : "none";
  if (avg) avg.textContent = hasReviews ? stats.avg.toFixed(1) : "0";
  if (count) count.textContent = String(ratingCount);
  if (modalCount) modalCount.textContent = String(ratingCount);
  if (modalScore) modalScore.textContent = hasReviews ? stats.avg.toFixed(1) : "—";
  // نجوم فاضية لحد ما أول تقييم يتكتب
  const starsEl = document.querySelector(".reviews-summary-stars");
  if (starsEl) {
    starsEl.textContent = hasReviews ? "★★★★★" : "☆☆☆☆☆";
    starsEl.style.color = hasReviews ? "" : "var(--muted)";
  }
}

function renderReviewsBars() {
  const box = document.getElementById("reviewsBars");
  if (!box) return;
  const stats = computeRatingStats();
  box.innerHTML = stats.breakdown.map(
    (r) => `
      <div class="reviews-bar-row">
        <span class="bar-label">${r.stars}★</span>
        <span class="reviews-bar-track"><span class="reviews-bar-fill" style="width:${r.pct}%"></span></span>
        <span class="bar-pct">${r.pct}%</span>
      </div>`
  ).join("");
}

function renderReviewsList() {
  const box = document.getElementById("reviewsList");
  if (!box) return;
  const lang = getSiteLang();
  const local = getExtraReviews().map((r) => ({
    name: r.name,
    stars: r.stars,
    text: r.text,
    time: formatReviewTimeFromCreatedAt(r.createdAt, lang),
  }));
  const seeded = SEED_REVIEWS.map((r) => ({
    name: r.name,
    stars: r.stars,
    text: lang === "en" ? r.textEn : r.textAr,
    time: formatRelativeTime(r.daysAgo, lang),
  }));
  const all = [...local, ...seeded];
  if (!all.length) { box.innerHTML = `<p class="reviews-empty" style="text-align:center;color:var(--muted);padding:18px 8px">${escapeHtml(t("reviewsEmpty"))}</p>`; return; }
  box.innerHTML = all
    .map(
      (r) => `
      <div class="review-item">
        <span class="review-item-avatar">${escapeHtml((r.name || "?").trim().charAt(0).toUpperCase())}</span>
        <div class="review-item-content">
          <div class="review-item-top">
            <span class="review-item-name">${escapeHtml(r.name)}</span>
            <span class="review-item-stars">${"★".repeat(r.stars)}${"✩".repeat(5 - r.stars)}</span>
          </div>
          <div class="review-item-text">${escapeHtml(r.text)}</div>
          <div class="review-item-time">${escapeHtml(r.time)}</div>
        </div>
      </div>`
    )
    .join("");
}

// ---------- اختيار النجوم في "قيّمنا" ----------
let selectedReviewStars = 0;
function renderRateUsStars() {
  document.querySelectorAll("#reviewsModal .rate-star").forEach((el) => {
    const val = Number(el.dataset.val);
    el.textContent = val <= selectedReviewStars ? "★" : "✩";
    el.classList.toggle("filled", val <= selectedReviewStars);
  });
}
function openReviewSheet() {
  const sheet = document.getElementById("reviewSheet");
  const modal = document.getElementById("reviewsModal");
  if (!sheet || !modal) return;
  const nameInput = document.getElementById("reviewNameInput");
  if (nameInput && !nameInput.value && state.customerProfile) nameInput.value = state.customerProfile.name || "";
  const errEl = document.getElementById("reviewFormError");
  if (errEl) errEl.textContent = "";
  modal.classList.add("sheet-open");
  sheet.setAttribute("aria-hidden", "false");
  const c = document.getElementById("reviewCommentInput");
  setTimeout(() => { try { c && c.focus({ preventScroll: true }); } catch (e) {} }, 380);
}
function closeReviewSheet() {
  const sheet = document.getElementById("reviewSheet");
  const modal = document.getElementById("reviewsModal");
  if (!sheet || !modal) return;
  modal.classList.remove("sheet-open");
  sheet.setAttribute("aria-hidden", "true");
  try { document.activeElement && document.activeElement.blur(); } catch (e) {}
}
document.querySelectorAll("#reviewsModal .rate-star").forEach((el) => {
  el.addEventListener("click", async () => {
    const fromTop = !!el.closest("#rateUsStars");
    selectedReviewStars = Number(el.dataset.val);
    renderRateUsStars();
    if (!fromTop) return;
    if (!isCustomerAuthed()) {
      closeModalPop(document.getElementById("reviewsModal"));
      await siteAlert(t("loginRequiredReview"));
      await googleSignIn();
      return;
    }
    openReviewSheet();
  });
});
document.getElementById("reviewSheetBackdrop")?.addEventListener("click", closeReviewSheet);
document.getElementById("reviewCommentInput")?.addEventListener("input", (e) => {
  const c = document.getElementById("reviewCommentCounter");
  if (c) c.textContent = e.target.value.length + " / 300";
});

document.getElementById("submitReviewBtn")?.addEventListener("click", async () => {
  const errEl = document.getElementById("reviewFormError");
  const nameInput = document.getElementById("reviewNameInput");
  const commentInput = document.getElementById("reviewCommentInput");
  if (errEl) errEl.textContent = "";

  if (!isCustomerAuthed()) {
    closeModalPop(document.getElementById("reviewsModal"));
    await siteAlert(t("loginRequiredReview"));
    await googleSignIn();
    return;
  }

  if (!selectedReviewStars) {
    if (errEl) errEl.textContent = t("reviewErrStars");
    return;
  }
  const name = (nameInput?.value || "").trim();
  if (!name) {
    if (errEl) errEl.textContent = t("reviewErrName");
    return;
  }
  const comment = (commentInput?.value || "").trim();
  if (!comment) {
    if (errEl) errEl.textContent = t("reviewErrComment");
    return;
  }
  // الفلترة: مفيش مشروبات ولا حلويات/أصناف قديمة في المنيو — بنمنع أي كومنت بيتكلم عنها
  const DRINK_KEYWORDS = [
    "مشروب", "مشروبات", "قهوة", "كابتشينو", "لاتيه", "اسبريسو", "نسكافيه",
    "شاي", "عصير", "عصائر", "سموذي", "ميلك شيك", "ميلكشيك", "كولا", "بيبسي",
    "drink", "drinks", "coffee", "cappuccino", "latte", "espresso", "tea", "juice", "smoothie", "milkshake", "soda",
  ];
  const OFFMENU_KEYWORDS = [
    "وافل", "وفل", "بان كيك", "بانكيك", "براونيز", "براوني", "كنافة", "كنافه", "تشيز كيك", "ايس كريم", "آيس كريم",
    "حلويات", "حلوى", "\u0641\u064a\u062a\u0648\u0627\u0631", "\u06a4\u064a\u062a\u0648\u0627\u0631", "vitwar",
    "waffle", "waffles", "pancake", "pancakes", "brownie", "brownies", "kunafa", "konafa", "cheesecake", "ice cream", "dessert", "desserts",
  ];
  const reviewMentions = (text, list) => {
    const clean = (x) => String(x).toLowerCase().replace(/[\u064B-\u065F\u0640]/g, "").replace(/[أإآ]/g, "ا");
    const tokens = clean(text).split(/[^\u0600-\u06FFa-z0-9]+/).filter(Boolean);
    const joined = " " + tokens.join(" ") + " ";
    return list.some((kw0) => {
      const kw = clean(kw0);
      if (kw.indexOf(" ") !== -1) return joined.indexOf(kw) !== -1;
      return tokens.some((tk) => tk === kw || tk.replace(/^(وال|بال|لل|ال|و|ب|ل)/, "") === kw);
    });
  };
  if (reviewMentions(comment, DRINK_KEYWORDS)) {
    if (errEl) errEl.textContent = t("reviewErrDrinks");
    return;
  }
  if (reviewMentions(comment, OFFMENU_KEYWORDS)) {
    if (errEl) errEl.textContent = t("reviewErrOffMenu");
    return;
  }

  const review = {
    name,
    stars: selectedReviewStars,
    text: comment,
    createdAt: Date.now(),
  };
  let saved = true;
  if (firebaseReady) {
    saved = await pushReviewToFirestore(review);
    if (!saved) {
      // فشل الحفظ المشترك (على الأغلب قواعد Firestore) - نحفظه محلي على الأقل عشان مايضيعش
      saveLocalReview(review);
      bumpExtraReviewsCount();
    }
  } else {
    saveLocalReview(review);
    bumpExtraReviewsCount();
  }
  renderRatingBadge();
  renderReviewsList();

  // تصفير الفورم
  selectedReviewStars = 0;
  renderRateUsStars();
  if (nameInput) nameInput.value = "";
  if (commentInput) commentInput.value = "";
  const cnt = document.getElementById("reviewCommentCounter");
  if (cnt) cnt.textContent = "0 / 300";
  closeReviewSheet();
  if (saved) {
    showToast(t("reviewSubmitSuccess"), "success");
  } else {
    showToast(t("reviewSubmitLocalOnly"), "info");
  }
});

// ---------- فتح/قفل مودال التقييمات ----------
document.getElementById("branchRatingBtn")?.addEventListener("click", (e) => {
  renderReviewsBars();
  renderReviewsList();
  const nameInput = document.getElementById("reviewNameInput");
  if (nameInput && !nameInput.value && state.customerProfile) nameInput.value = state.customerProfile.name || "";
  openModalPop(document.getElementById("reviewsModal"), e.currentTarget);
});
document.getElementById("closeReviewsModal")?.addEventListener("click", () => {
  closeReviewSheet();
  closeModalPop(document.getElementById("reviewsModal"));
});
document.getElementById("reviewsModalOverlay")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("reviewsModal"));
});

// ---------- نصوص "About us" (شاشة اختيار الفرع + مودال عننا) حسب اللغة ----------
function setAboutUsTexts(lang) {
  const dict = I18N[lang] || I18N.ar;
  const paragraphs = Array.isArray(dict.aboutParagraphs) ? dict.aboutParagraphs : [];
  const html = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
  const heroAbout = document.getElementById("branchAboutBody");
  const modalAbout = document.getElementById("aboutUsBody");
  if (heroAbout && html) heroAbout.innerHTML = html;
  if (modalAbout && html) modalAbout.innerHTML = html;
}

// ---------- مودال "العنوان" — iframe الخريطة + عنوان الفرع حسب اللغة، مختلف لكل فرع ----------
function renderLocationModal() {
  const branch = typeof BRANCHES !== "undefined" ? BRANCHES[state.branchId] : null;
  const iframe = document.getElementById("locationMapIframe");
  const addressEl = document.getElementById("locationAddressText");
  const openMapsLink = document.getElementById("locationOpenMapsLink");
  // ملحوظة مهمة: متسيبش iframe.src يبقى "" فاضي — المتصفح بيتعامل معاها كإعادة تحميل
  // نفس صفحة الموقع جوه الـ iframe نفسه (جلتش "نافذة جوه نافذة" متداخلة). لو مفيش
  // لينك خريطة لسه، خليها "about:blank" بدل الفاضي.
  if (iframe) iframe.src = (branch && branch.locationMapUrl) ? branch.locationMapUrl : "about:blank";
  if (addressEl) addressEl.textContent = branch ? branchLocation(branch) : "";
  // زرار احتياطي دايمًا شغال يفتح خرائط جوجل مباشرة في تاب جديد، بغض النظر عن أي
  // مشكلة في تحميل الـ iframe بتاع الخريطة المصغّرة (بعض المتصفحات بترفض تحميل
  // خرائط جوجل جوه iframe حسب سياسات الخصوصية بتاعتها).
  if (openMapsLink) syncOpenMapsLink();
}
// لينك "فتح في خرائط جوجل": بيتحدث كل مرة (حتى وقت الضغط) من لينك الفرع المحفوظ
function syncOpenMapsLink() {
  const link = document.getElementById("locationOpenMapsLink");
  if (!link) return;
  const branch = typeof BRANCHES !== "undefined" ? BRANCHES[state.branchId] : null;
  const query = branch ? branchLocation(branch) : "";
  link.href = branch && branch.mapLink
    ? branch.mapLink
    : query
    ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query)
    : "https://www.google.com/maps";
}
(function () {
  const a = document.getElementById("locationOpenMapsLink");
  if (!a) return;
  ["pointerdown", "touchstart", "click"].forEach((ev) => a.addEventListener(ev, syncOpenMapsLink, true));
})();

// ---------- تفعيل Push Notifications (FCM) للفرع الحالي ----------
async function setupPushForBranch(branchId) {
  if (!("Notification" in window) || typeof registerFcmToken !== "function") return;
  if (Notification.permission === "granted") {
    registerFcmToken(branchId);
  } else if (Notification.permission === "default") {
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") registerFcmToken(branchId);
    } catch (e) {}
  }
}

function goToBranchSelect() {
  if (state.branchId && typeof clearSupportSession === "function") {
    clearSupportSession(state.branchId);
  }
  if (state.branchSyncUnsub) {
    try { state.branchSyncUnsub(); } catch (e) {}
    state.branchSyncUnsub = null;
  }
  if (broadcastUnsub) {
    try { broadcastUnsub(); } catch (e) {}
    broadcastUnsub = null;
  }
  sessionStorage.removeItem("vitwar_branch");
  localStorage.removeItem("vitwar_cart");
  state.cart = [];
  state.branchId = null;
  state.branchStatus = "open";
  state.deliveryEnabled = true;
  state.cafeEnabled = true;
  state.pickupEnabled = true;
  if (typeof renderCartCount === "function") renderCartCount();
  showClosedBanner(false);
  document.getElementById("siteWrap").style.display = "none";
  document.getElementById("branchSelectScreen").style.display = "block";
}
document.getElementById("browseChangeBranchBtn")?.addEventListener("click", () => {
  closeBrowseMenu();
  goToBranchSelect();
});

// ---------- الثيم ----------
function applyTheme(theme, animate) {
  if (typeof forcedSiteTheme === "function" && forcedSiteTheme()) theme = forcedSiteTheme();
  document.documentElement.setAttribute("data-theme", theme);
  document.body.setAttribute("data-theme", theme);
  localStorage.setItem("vitwar_theme", theme);
  const icon = document.getElementById("browseThemeIcon");
  const iconImg = document.getElementById("browseThemeIconImg");
  const text = document.getElementById("browseThemeText");
  const pill = document.getElementById("browseThemeToggle");
  if (iconImg) {
    iconImg.src = theme === "dark" ? "images/icons/emoji-sun.gif" : "images/icons/emoji-moon.gif";
    iconImg.alt = theme === "dark" ? "☀️" : "🌙";
  } else if (icon) {
    icon.textContent = theme === "dark" ? "☀️" : "🌙";
  }
  if (text) text.textContent = theme === "dark" ? "Dark Mode" : "Light Mode";
  if (pill && animate) {
    pill.classList.remove("flip");
    void pill.offsetWidth;
    pill.classList.add("flip");
  }
}
function initTheme() {
  const saved = localStorage.getItem("vitwar_theme");
  const preferred = saved || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(preferred, false);
}
document.getElementById("browseThemeToggle")?.addEventListener("click", () => {
  const current = document.body.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(current, true);
});

// ---------- قائمة Browse (⋮) ----------
function openBrowseMenu() {
  document.getElementById("browseMenuOverlay").classList.add("open");
  document.getElementById("browseMenuPanel").classList.remove("closing");
  document.getElementById("browseMenuPanel").classList.add("open");
  lockBodyScroll();
}
function closeBrowseMenu() {
  const panel = document.getElementById("browseMenuPanel");
  const overlay = document.getElementById("browseMenuOverlay");
  if (!panel.classList.contains("open")) return;
  panel.classList.add("closing");
  panel.classList.remove("open");
  overlay.classList.remove("open");
  unlockBodyScroll();
  setTimeout(() => panel.classList.remove("closing"), 250);
}
document.getElementById("browseMenuBtn")?.addEventListener("click", openBrowseMenu);
document.getElementById("closeBrowseMenu")?.addEventListener("click", closeBrowseMenu);
document.getElementById("browseMenuOverlay")?.addEventListener("click", closeBrowseMenu);
document.getElementById("browseLangBtn")?.addEventListener("click", () => {
  document.getElementById("langSwitch")?.click();
});

// ---------- تسجيل الدخول بـ Google (للعميل) ----------
function updateGoogleAuthUI() {
  const label = document.getElementById("browseGoogleAuthLabel");
  if (!label) return;
  if (state.googleUser) {
    label.textContent = state.googleUser.name || state.googleUser.email || t("browseGoogleSignOut");
    label.removeAttribute("data-i18n");
  } else {
    label.setAttribute("data-i18n", "browseGoogleSignIn");
    label.textContent = t("browseGoogleSignIn");
  }
  updateBranchLoginBox();
}

// تحديث واجهة حساب العميل (كانت ناقصة وبتسبب ReferenceError)
function updateCustomerAuthUI() {
  updateGoogleAuthUI();
}

// ---------- خانة تسجيل الدخول في شاشة اختيار الفرع ----------
function isCustomerAuthed() {
  return !!(state.googleUser || state.customerProfile);
}

function updateBranchLoginBox() {
  const titleEl = document.getElementById("branchLoginBoxTitle");
  const subEl = document.getElementById("branchLoginBoxSub");
  const actionsEl = document.getElementById("branchLoginBoxActions");
  if (!titleEl || !subEl || !actionsEl) return;
  const name = (state.customerProfile && state.customerProfile.name) || (state.googleUser && state.googleUser.name) || "";
  if (isCustomerAuthed()) {
    titleEl.removeAttribute("data-i18n");
    titleEl.textContent = name ? `${t("branchLoginBoxWelcome")} ${name} 👋` : t("branchLoginBoxWelcomeNoName");
    subEl.removeAttribute("data-i18n");
    subEl.textContent = t("branchLoginBoxSubIn");
    actionsEl.innerHTML = `<button class="glass-btn-secondary glass-btn tap-fx branch-login-box-btn" id="branchLoginBoxLogoutBtn">${t("browseGoogleSignOut")}</button>`;
    document.getElementById("branchLoginBoxLogoutBtn")?.addEventListener("click", async () => {
      if (state.googleUser) await googleSignOut();
      else if (state.customerProfile) {
        const ok = await siteConfirm(t("browseCustomerLogout") + "؟");
        if (!ok) return;
        try {
          await logoutCustomerAccount();
          showToast(t("customerLogoutSuccess"), "info");
        } catch (err) { console.error(err); }
      }
    });
  } else {
    titleEl.setAttribute("data-i18n", "branchLoginBoxTitle");
    titleEl.textContent = t("branchLoginBoxTitle");
    subEl.setAttribute("data-i18n", "branchLoginBoxSub");
    subEl.textContent = t("branchLoginBoxSub");
    actionsEl.innerHTML = `
      <button class="glass-btn tap-fx branch-login-box-btn" id="branchLoginBoxSignInBtn">${t("signInLoginLabel")}</button>
    `;
    document.getElementById("branchLoginBoxSignInBtn")?.addEventListener("click", () => googleSignIn());
  }
}
updateBranchLoginBox();

async function googleSignIn() {
  if (!firebaseReady || !auth || typeof firebase === "undefined") {
    showToast(t("googleSignInUnavailable"), "error");
    return;
  }
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    const result = await auth.signInWithPopup(provider);
    const user = result.user;
    state.googleUser = { uid: user.uid, name: user.displayName || "", email: user.email || "", photo: user.photoURL || "" };
    saveGoogleCustomerAccount(user);
    updateGoogleAuthUI();
    startCustomerOrdersAndFavoritesSync();
    showToast(t("googleSignInSuccess"), "success");
  } catch (err) {
    console.error("Google sign-in error:", err);
    showToast(t("googleSignInError"), "error");
  }
}

async function googleSignOut() {
  const ok = await siteConfirm(t("browseGoogleSignOut") + "؟");
  if (!ok) return;
  try {
    if (auth) await auth.signOut();
  } catch (err) {}
  state.googleUser = null;
  updateGoogleAuthUI();
  stopCustomerOrdersAndFavoritesSync();
  showToast(t("googleSignOutSuccess"), "info");
}

document.getElementById("browseGoogleAuthBtn")?.addEventListener("click", () => {
  if (state.googleUser) {
    googleSignOut();
  } else {
    googleSignIn();
  }
});

// ---------- تذكّر العميل بعد تحديث الموقع ----------
// بنحفظ نسخة صغيرة من بيانات العميل المسجّل، وبنرجّعه فورًا (من غير ما يشوف شاشة تسجيل الدخول)
// لحد ما Firebase يخلّص يرجّع الجلسة الحقيقية من الجهاز.
const VT_CACHED_USER_KEY = "vitwar_cached_customer";
function vtCacheCustomer(obj) {
  try { if (obj) localStorage.setItem(VT_CACHED_USER_KEY, JSON.stringify(obj)); else localStorage.removeItem(VT_CACHED_USER_KEY); } catch (e) {}
}
(function vtRestoreCachedCustomer() {
  try {
    if (state.googleUser || state.customerProfile) return;
    const c = JSON.parse(localStorage.getItem(VT_CACHED_USER_KEY) || "null");
    if (!c || !c.uid) return;
    if (c.provider === "google") state.googleUser = { uid: c.uid, name: c.name || "", email: c.email || "", photo: c.photo || "" };
    else state.customerProfile = { uid: c.uid, name: c.name || "", phone: c.phone || "" };
    if (typeof updateGoogleAuthUI === "function") updateGoogleAuthUI();
    if (typeof updateBranchLoginBox === "function") updateBranchLoginBox();
  } catch (e) {}
})();

if (typeof auth !== "undefined" && auth) {
  auth.onAuthStateChanged((user) => {
    if (user && user.providerData && user.providerData.some((p) => p.providerId === "google.com")) {
      state.googleUser = { uid: user.uid, name: user.displayName || "", email: user.email || "", photo: user.photoURL || "" };
      state.customerProfile = null;
      vtCacheCustomer({ provider: "google", uid: user.uid, name: user.displayName || "", email: user.email || "", photo: user.photoURL || "" });
      saveGoogleCustomerAccount(user);
      startCustomerOrdersAndFavoritesSync();
    } else if (user && user.providerData && user.providerData.some((p) => p.providerId === "password")) {
      // حساب عميل بالرقم/الباسورد (مش جوجل)
      state.googleUser = null;
      db.collection("customers").doc(user.uid).get().then((doc) => {
        const data = doc.exists ? doc.data() : {};
        state.customerProfile = { uid: user.uid, name: data.name || user.displayName || "", phone: data.phone || "" };
        vtCacheCustomer({ provider: "password", uid: user.uid, name: state.customerProfile.name, phone: state.customerProfile.phone });
        updateCustomerAuthUI();
        startCustomerOrdersAndFavoritesSync();
      }).catch(() => {
        state.customerProfile = { uid: user.uid, name: user.displayName || "", phone: "" };
        vtCacheCustomer({ provider: "password", uid: user.uid, name: state.customerProfile.name, phone: "" });
        updateCustomerAuthUI();
        startCustomerOrdersAndFavoritesSync();
      });
    } else if (!user) {
      vtCacheCustomer(null);
      state.googleUser = null;
      state.customerProfile = null;
      stopCustomerOrdersAndFavoritesSync();
    }
    updateGoogleAuthUI();
    updateCustomerAuthUI();
  });
}
// ============================================================
// حسابي: المفضلة + طلباتي + تتبع الأوردر
// ============================================================
function customerAccountUid() {
  return (state.googleUser && state.googleUser.uid) || (state.customerProfile && state.customerProfile.uid) || null;
}

// نسخة عميل من orderProgressLabel() بتحترم لغة الموقع (عربي/إنجليزي)
// orderProgressLabel() الأصلية في store.js عربي بس (مستخدمة في لوحة الأدمن)
function customerOrderProgressLabel(progress) {
  return t("orderStage" + (progress || 0));
}

function requireAuthOrPrompt() {
  if (isCustomerAuthed() && customerAccountUid()) return true;
  showToast(t("browseGoogleSignIn"), "info");
  googleSignIn();
  return false;
}

function startCustomerOrdersAndFavoritesSync() {
  stopCustomerOrdersAndFavoritesSync();
  const uid = customerAccountUid();
  if (!uid) return;
  state.customerFavoritesUnsub = subscribeFavorites(uid, (favs) => {
    state.favorites = favs;
    renderProducts();
    renderFavoritesList();
  });
  state.customerOrdersUnsub = subscribeCustomerOrders(uid, (orders) => {
    state.customerOrders = orders;
    renderMyOrdersList();
    updateMyOrdersBadge();
  });
}

function stopCustomerOrdersAndFavoritesSync() {
  if (state.customerFavoritesUnsub) { try { state.customerFavoritesUnsub(); } catch (e) {} state.customerFavoritesUnsub = null; }
  if (state.customerOrdersUnsub) { try { state.customerOrdersUnsub(); } catch (e) {} state.customerOrdersUnsub = null; }
  state.favorites = [];
  state.customerOrders = [];
  updateMyOrdersBadge();
}

function updateMyOrdersBadge() {
  const badge = document.getElementById("browseMyOrdersBadge");
  if (!badge) return;
  const active = (state.customerOrders || []).filter((o) => !o.receivedByCustomer).length;
  if (active > 0) { badge.style.display = "inline-flex"; badge.textContent = active; }
  else { badge.style.display = "none"; }
}

// ---------- المفضلة ----------
async function toggleFavoriteProduct(product) {
  if (!requireAuthOrPrompt()) return;
  const uid = customerAccountUid();
  try {
    const name = itemDisplayName(product);
    const image = product.image || "";
    const price = productBasePrice(product);
    const nowFav = await toggleFavorite(uid, { id: product.id, name, image, price });
    // تحديث فوري للحالة محليًا (مش لازم ننتظر الـ subscription يلحق يرجّع)
    if (nowFav) {
      if (!isProductFavorite(product.id)) {
        state.favorites = [{ productId: product.id, name, image, price, addedAt: Date.now() }, ...(state.favorites || [])];
      }
    } else {
      state.favorites = (state.favorites || []).filter((f) => String(f.productId) !== String(product.id));
    }
    renderProducts();
    renderFavoritesList();
    showToast(nowFav ? t("favAddedToast") : t("favRemovedToast"), "success");
  } catch (err) {
    console.error(err);
    showToast(t("errOrderGeneric"), "error");
  }
}

function isProductFavorite(productId) {
  return (state.favorites || []).some((f) => String(f.productId) === String(productId));
}

function renderFavoritesList() {
  const body = document.getElementById("favoritesBody");
  if (!body) return;
  const favs = state.favorites || [];
  if (favs.length === 0) {
    body.innerHTML = `<p style="text-align:center;color:var(--muted)" data-i18n="favEmpty">${t("favEmpty")}</p>`;
    return;
  }
  body.innerHTML = favs.map((f) => `
    <div class="fav-card" data-fav-open="${f.productId}">
      <img src="${f.image || "images/dialoglg.png"}" alt="${escapeHtml(f.name || "")}" onerror="this.src='images/dialoglg.png'"/>
      <div class="fav-card-info">
        <div class="fav-card-name">${escapeHtml(f.name || "")}</div>
        ${f.price != null ? `<div class="fav-card-price">${f.price} ${t("currency")}</div>` : ""}
      </div>
      <button class="fav-card-remove tap-fx" data-fav-remove="${f.productId}">✕</button>
    </div>
  `).join("");

  body.querySelectorAll("[data-fav-open]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-fav-remove]")) return;
      const p = (state.products || []).find((x) => String(x.id) === el.dataset.favOpen);
      if (!p) { showToast(t("productUnavailableToast"), "error"); return; }
      closeModalPop(document.getElementById("favoritesModal"));
      openProductModal(p.id, null, false);
    });
  });
  body.querySelectorAll("[data-fav-remove]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const uid = customerAccountUid();
      if (!uid) return;
      await toggleFavorite(uid, { id: btn.dataset.favRemove });
    });
  });
}

document.getElementById("browseFavoritesBtn")?.addEventListener("click", (e) => {
  closeBrowseMenu();
  if (!requireAuthOrPrompt()) return;
  renderFavoritesList();
  openModalPop(document.getElementById("favoritesModal"), e.currentTarget);
});
document.getElementById("closeFavoritesModal")?.addEventListener("click", () => closeModalPop(document.getElementById("favoritesModal")));
document.getElementById("favoritesModalOverlay")?.addEventListener("click", () => closeModalPop(document.getElementById("favoritesModal")));

// ---------- طلباتي + إعادة الطلب ----------
function reorderFromOrder(order) {
  if (!order.items || !order.items.length) return;
  let addedAny = false;
  order.items.forEach((it) => {
    const product = (state.products || []).find((p) => p.id === it.productId);
    if (!product) return; // الصنف مبقاش موجود دلوقتي
    addedAny = true;
    state.cart.push({
      cartItemId: "ci_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      productId: it.productId,
      name: it.name,
      image: product.image,
      qty: it.qty,
      unitPrice: it.unitPrice,
      variantLabels: it.variantLabels || [],
      noPriceLabels: it.noPriceLabels || [],
      addonLabels: it.addonLabels || [],
    });
  });
  saveCart();
  renderCartDrawer();
  renderCartCount();
  closeModalPop(document.getElementById("myOrdersModal"));
  if (addedAny) {
    showToast(t("reorderAddedToast"), "success");
    openCartDrawer();
  } else {
    showToast(t("reorderUnavailableToast"), "error");
  }
}

function renderMyOrdersList() {
  const body = document.getElementById("myOrdersBody");
  if (!body) return;
  const orders = state.customerOrders || [];
  if (orders.length === 0) {
    body.innerHTML = `<p style="text-align:center;color:var(--muted)">${t("myOrdersEmpty")}</p>`;
    return;
  }
  body.innerHTML = orders.map((o) => {
    const pct = o.receivedByCustomer ? 100 : (o.progress || 0);
    const stageLabel = o.receivedByCustomer ? t("orderReceivedDone") : customerOrderProgressLabel(o.progress);
    const time = new Date(o.createdAt).toLocaleString("ar-EG");
    return `
    <div class="my-order-card">
      <div class="my-order-card-top">
        <span class="my-order-code">#${o.code}</span>
        <span class="my-order-date">${time}</span>
      </div>
      <div class="my-order-card-top">
        <div class="my-order-stage" data-track-order="${o.id}" data-track-branch="${o.branchId}">
          <div class="my-order-mini-ring" style="--ring-pct:${pct}"></div>
        </div>
        <span class="my-order-stage" data-track-order="${o.id}" data-track-branch="${o.branchId}">${stageLabel}</span>
        <span class="my-order-total">${o.total} ${t("currency")}</span>
      </div>
      <div class="my-order-actions">
        <button class="glass-btn tap-fx" data-track-order="${o.id}" data-track-branch="${o.branchId}">${t("orderTrackingTitle")}</button>
        <button class="glass-btn-secondary glass-btn tap-fx" data-reorder="${o.id}">${t("reorderBtn")}</button>
      </div>
    </div>`;
  }).join("");

  body.querySelectorAll("[data-track-order]").forEach((el) => {
    el.addEventListener("click", (e) => {
      const order = orders.find((x) => x.id === el.dataset.trackOrder);
      if (order) openOrderTrackingModal(order.branchId, order.id, order.code, e.currentTarget);
    });
  });
  body.querySelectorAll("[data-reorder]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const order = orders.find((x) => x.id === btn.dataset.reorder);
      if (order) reorderFromOrder(order);
    });
  });
}

document.getElementById("browseMyOrdersBtn")?.addEventListener("click", (e) => {
  closeBrowseMenu();
  if (!requireAuthOrPrompt()) return;
  renderMyOrdersList();
  openModalPop(document.getElementById("myOrdersModal"), e.currentTarget);
});
document.getElementById("closeMyOrdersModal")?.addEventListener("click", () => closeModalPop(document.getElementById("myOrdersModal")));
document.getElementById("myOrdersModalOverlay")?.addEventListener("click", () => closeModalPop(document.getElementById("myOrdersModal")));

// ---------- تتبع أوردر واحد (دائرة النسبة) ----------
function openOrderTrackingModal(branchId, orderId, code, triggerEl) {
  if (state.orderTrackingUnsub) { try { state.orderTrackingUnsub(); } catch (e) {} state.orderTrackingUnsub = null; }
  document.getElementById("orderTrackingCode").textContent = "#" + code;
  openModalPop(document.getElementById("orderTrackingModal"), triggerEl || null);
  state.orderTrackingUnsub = subscribeSingleOrder(branchId, orderId, (order) => {
    renderOrderTrackingState(branchId, order);
  });
}

function renderOrderTrackingState(branchId, order) {
  const pct = order.receivedByCustomer ? 100 : (order.progress || 0);
  if (order.decision === "rejected") {
    const lbl = document.getElementById("orderTrackingStageLabel");
    if (lbl) lbl.textContent = t("orderWaitRejectedTitle") + (order.rejectReason ? " — " + t("orderWaitReasonLabel") + " " + order.rejectReason : "");
  }
  const ring = document.getElementById("orderTrackingRing");
  const percentEl = document.getElementById("orderTrackingPercent");
  const labelEl = document.getElementById("orderTrackingStageLabel");
  const receivedBtn = document.getElementById("orderReceivedBtn");
  if (ring) ring.style.setProperty("--ring-pct", pct);
  if (percentEl) percentEl.textContent = pct + "%";
  if (labelEl) labelEl.textContent = order.receivedByCustomer ? t("orderReceivedDone") : customerOrderProgressLabel(order.progress);
  if (receivedBtn) {
    if ((order.progress || 0) >= 100 && !order.receivedByCustomer) {
      receivedBtn.style.display = "block";
      receivedBtn.onclick = async () => {
        receivedBtn.disabled = true;
        try {
          await markOrderReceivedByCustomer(branchId, order.id, customerAccountUid());
          showToast(t("orderReceivedThanks"), "success");
        } catch (err) {
          console.error(err);
          receivedBtn.disabled = false;
        }
      };
    } else {
      receivedBtn.style.display = "none";
      receivedBtn.onclick = null;
    }
  }
}

document.getElementById("closeOrderTrackingModal")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("orderTrackingModal"));
  if (state.orderTrackingUnsub) { try { state.orderTrackingUnsub(); } catch (e) {} state.orderTrackingUnsub = null; }
});
document.getElementById("orderTrackingModalOverlay")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("orderTrackingModal"));
  if (state.orderTrackingUnsub) { try { state.orderTrackingUnsub(); } catch (e) {} state.orderTrackingUnsub = null; }
});

document.getElementById("browseAboutBtn")?.addEventListener("click", (e) => {
  closeBrowseMenu();
  openModalPop(document.getElementById("aboutUsModal"), e.currentTarget);
});


document.getElementById("browseReviewsBtn")?.addEventListener("click", (e) => {
  closeBrowseMenu();
  renderReviewsBars();
  renderReviewsList();
  const nameInput = document.getElementById("reviewNameInput");
  if (nameInput && !nameInput.value && state.customerProfile) nameInput.value = state.customerProfile.name || "";
  openModalPop(document.getElementById("reviewsModal"), e.currentTarget);
});
document.getElementById("browseLocationBtn")?.addEventListener("click", (e) => {
  closeBrowseMenu();
  renderLocationModal();
  openModalPop(document.getElementById("locationModal"), e.currentTarget);
});
document.getElementById("closeLocationModal")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("locationModal"));
});
document.getElementById("locationModalOverlay")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("locationModal"));
});
document.getElementById("closeAboutUs")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("aboutUsModal"));
});
document.getElementById("aboutUsOverlay")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("aboutUsModal"));
});
document.getElementById("browseMessagesBtn")?.addEventListener("click", (e) => {
  closeBrowseMenu();
  openModalPop(document.getElementById("customerMessagesModal"), e.currentTarget);
  markMessagesAsSeen();
});
document.getElementById("closeCustomerMessages")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("customerMessagesModal"));
});
document.getElementById("customerMessagesOverlay")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("customerMessagesModal"));
});

// ---------- حالة الفرع (مفتوح / مغلق / مشغول) ----------
function renderStatusStrip() {
  const strip = document.getElementById("statusStrip");
  if (state.branchStatus === "open") {
    strip.style.display = "none";
    showClosedBanner(false);
    return;
  }
  if (state.branchStatus === "busy") {
    showClosedBanner(false);
    strip.style.display = "block";
    strip.className = "status-strip busy";
    strip.textContent = t("statusBusyMsg");
  } else if (state.branchStatus === "closed") {
    strip.style.display = "none";
    showClosedBanner(true);
  }
}

// ---------- عرض التصنيفات والمنتجات ----------
const OFFERS_TAB_ID = "offers";
const ADDONS_TAB_ID = "addons_tab";
let addonsSearchQuery = "";

function renderCategories() {
  const bar = document.getElementById("categoriesBar");
  const all = [{ id: "all", name: t("categoryAll") }, ...state.categories];
  if (state.offers && state.offers.length > 0) {
    all.unshift({ id: OFFERS_TAB_ID, name: t("categoryOffers") });
  } else if (state.activeCategory === OFFERS_TAB_ID) {
    // لو العروض اتشالت كلها وكان العميل واقف على تبويبها، ارجعه لـ"الكل"
    state.activeCategory = "all";
  }
  if (state.addons && state.addons.length > 0) {
    all.push({ id: ADDONS_TAB_ID, name: t("categoryAddons") });
  } else if (state.activeCategory === ADDONS_TAB_ID) {
    state.activeCategory = "all";
  }
  bar.innerHTML = all
    .map(
      (c) =>
        `<button class="category-chip tap-fx ${c.id === OFFERS_TAB_ID ? "category-chip-offer" : ""} ${c.id === ADDONS_TAB_ID ? "category-chip-addon" : ""} ${state.activeCategory === c.id ? "active" : ""}" data-cat="${c.id}">${c.id === "all" || c.id === OFFERS_TAB_ID || c.id === ADDONS_TAB_ID ? c.name : itemDisplayName(c)}</button>`
    )
    .join("");
  bar.querySelectorAll(".category-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeCategory = btn.dataset.cat;
      renderCategories();
      renderProducts();
    });
  });
}

function productBasePrice(p) {
  if (p.variantGroups && p.variantGroups.length > 0) {
    const firstGroup = p.variantGroups[0];
    const prices = firstGroup.options.map((o) => o.price);
    return Math.min(...prices);
  }
  return p.price;
}

function renderProducts() {
  const grid = document.getElementById("productsGrid");
  const isOffersTab = state.activeCategory === OFFERS_TAB_ID;
  const isAddonsTab = state.activeCategory === ADDONS_TAB_ID;
  grid.classList.toggle("offers-grid", isOffersTab);

  if (isAddonsTab) {
    renderAddonsTab(grid);
    return;
  }

  const list = isOffersTab
    ? state.offers
    : state.activeCategory === "all"
      ? state.products
      : state.products.filter((p) => p.category === state.activeCategory);

  if (list.length === 0) {
    grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:var(--muted)">${isOffersTab ? t("noOffersInCategory") : t("noProductsInCategory")}</p>`;
    return;
  }

  const offersBanner = isOffersTab && typeof offersBannerHtml === "function" ? offersBannerHtml() : "";
  grid.innerHTML = offersBanner + list
    .map((p) => {
      const hasVariants = p.variantGroups && p.variantGroups.length > 0;
      const priceLabel = hasVariants ? `${t("priceFrom")} ${productBasePrice(p)} ${t("currency")}` : `${p.price} ${t("currency")}`;
      const available = isProductAvailable(p);
      return `
    <div class="product-card${!available ? " is-unavailable" : ""}${isOffersTab ? " offer-card" : ""}">
      <div class="img-wrap">
        <button class="product-fav-btn tap-fx${isProductFavorite(p.id) ? " is-fav" : ""}" data-fav-toggle="${p.id}">${isProductFavorite(p.id) ? "❤️" : "🤍"}</button>
        <img src="${p.image}" alt="${itemDisplayName(p)}" onerror="this.src='images/dialoglg.png'"/>
        ${isOffersTab || p.isOffer ? `<span class="offer-badge">${t("offerBadge")}</span>` : ""}
        ${!available ? `<div class="sold-out-ribbon-wrap"><span class="sold-out-ribbon">${Array(6).fill(t("soldOutRibbon")).join("   •   ")}</span></div>` : ""}
      </div>
      <div class="info">
        <h3>${itemDisplayName(p)}</h3>
        <p class="desc" data-desc-id="${p.id}">${p.description || ""}</p>
        <div class="row">
          <span class="price">${priceLabel}</span>
          <button class="glass-btn tap-fx" style="padding:8px 16px" data-open="${p.id}" data-offer="${isOffersTab ? "1" : "0"}" data-available="${available ? "1" : "0"}">${t("chooseBtn")}</button>
        </div>
      </div>
    </div>
  `;
    })
    .join("");

  grid.querySelectorAll("[data-open]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (btn.dataset.available === "0") {
        showToast(t("productUnavailableToast"), "error");
        return;
      }
      openProductModal(btn.dataset.open, e.currentTarget, btn.dataset.offer === "1");
    });
  });
  grid.querySelectorAll(".product-card").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("[data-fav-toggle], [data-open]")) return;
      card.querySelector("[data-open]")?.click();
    });
  });
  grid.querySelectorAll("[data-desc-id]").forEach((el) => {
    const p = list.find((x) => x.id === el.dataset.descId);
    if (p) applyAutoTranslate(el, p.description || "");
  });
  grid.querySelectorAll("[data-fav-toggle]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const p = list.find((x) => x.id === btn.dataset.favToggle);
      if (p) toggleFavoriteProduct(p);
    });
  });
}

// ============================================================
// تبويب "الإضافات" المستقل — بحث + كل الإضافات المتاحة، والعميل
// يقدر يضيف أي إضافة لأي صنف موجود بالفعل في سلته
// ============================================================
function renderAddonsTab(grid) {
  const q = addonsSearchQuery.trim().toLowerCase();
  const filtered = (state.addons || []).filter((a) => a.available !== false && (!q || a.name.toLowerCase().includes(q)));

  grid.innerHTML = `
    <div class="addons-tab-wrap">
      <div class="addons-search-row">
        <input type="text" id="addonsSearchInput" class="addons-search-input" placeholder="${t("searchAddonsPlaceholder")}" value="${escapeHtml(addonsSearchQuery)}" />
      </div>
      <div class="addons-tab-grid">
        ${
          filtered.length === 0
            ? `<p style="grid-column:1/-1;text-align:center;color:var(--muted)">${t("noAddonsFound")}</p>`
            : filtered
                .map(
                  (a) => `
          <div class="addon-tab-card">
            <div class="addon-tab-card-name">${escapeHtml(a.name)}</div>
            <div class="addon-tab-card-price">${a.price} ${t("currency")}</div>
            <button class="glass-btn tap-fx addon-tab-add-btn" data-addon-add="${a.id}">${t("addAddonBtn")}</button>
          </div>
        `
                )
                .join("")
        }
      </div>
    </div>
  `;

  const input = document.getElementById("addonsSearchInput");
  input?.addEventListener("input", () => {
    addonsSearchQuery = input.value;
    const caret = input.selectionStart;
    renderAddonsTab(grid);
    const newInput = document.getElementById("addonsSearchInput");
    if (newInput) {
      newInput.focus();
      newInput.setSelectionRange(caret, caret);
    }
  });

  grid.querySelectorAll("[data-addon-add]").forEach((btn) => {
    btn.addEventListener("click", () => openAttachAddonModal(btn.dataset.addonAdd));
  });
}

function openAttachAddonModal(addonId) {
  const addon = (state.addons || []).find((a) => a.id === addonId);
  if (!addon) return;
  if (state.cart.length === 0) {
    showToast(t("cartEmptyForAddonToast"), "error");
    return;
  }
  state.pendingAddonId = addonId;
  document.getElementById("attachAddonAddonName").textContent = `${addon.name} (+${addon.price} ${t("currency")})`;
  renderAttachAddonCartList();
  openModalPop(document.getElementById("attachAddonModal"));
}

function renderAttachAddonCartList() {
  const list = document.getElementById("attachAddonCartList");
  if (!list) return;
  list.innerHTML = state.cart
    .map(
      (item) => `
    <button class="attach-addon-cart-item tap-fx" data-cart-item="${item.cartItemId}">
      <img src="${item.image}" onerror="this.src='images/dialoglg.png'" />
      <div class="attach-addon-cart-item-info">
        <div class="attach-addon-cart-item-name">${item.name}</div>
        ${extrasTextForItem(item) ? `<div class="attach-addon-cart-item-extras">${extrasTextForItem(item)}</div>` : ""}
      </div>
      <span class="attach-addon-cart-item-qty">×${item.qty}</span>
    </button>
  `
    )
    .join("");
  list.querySelectorAll("[data-cart-item]").forEach((btn) => {
    btn.addEventListener("click", () => attachAddonToCartItem(btn.dataset.cartItem));
  });
}

function attachAddonToCartItem(cartItemId) {
  const addon = (state.addons || []).find((a) => a.id === state.pendingAddonId);
  const item = state.cart.find((i) => i.cartItemId === cartItemId);
  if (!addon || !item) return;
  item.addonLabels = [...(item.addonLabels || []), { name: addon.name, price: addon.price }];
  item.unitPrice += addon.price;
  saveCart();
  renderCartCount();
  if (document.getElementById("cartDrawer")?.classList.contains("open")) renderCartDrawer();
  closeModalPop(document.getElementById("attachAddonModal"));
  showToast(t("addonAttachedToast", { addon: addon.name, item: item.name }), "success");
  state.pendingAddonId = null;
}
document.getElementById("closeAttachAddon")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("attachAddonModal"));
});
document.getElementById("attachAddonOverlay")?.addEventListener("click", () => {
  closeModalPop(document.getElementById("attachAddonModal"));
});

// ============================================================
// مودال اختيار المنتج
// ============================================================
function openProductModal(productId, triggerEl, isOffer) {
  const product = isOffer
    ? state.offers.find((p) => p.id === productId)
    : (state.products.find((p) => p.id === productId) || state.offers.find((p) => p.id === productId));
  if (!product) return;

  state.modalProduct = product;
  state.modalIsOffer = !!isOffer;
  state.modalSelection = { variants: {}, noPriceVariants: {}, addons: {}, qty: 1 };
  (product.variantGroups || []).forEach((g) => {
    state.modalSelection.variants[g.id] = g.options[0]?.id;
  });
  (product.noPriceGroups || []).forEach((g) => {
    state.modalSelection.noPriceVariants[g.id] = g.options[0]?.id;
  });

  document.getElementById("modalProductImg").src = product.image;
  document.getElementById("modalProductImg").onerror = function () { this.src = "images/dialoglg.png"; };

  const nameBadge = document.getElementById("modalOfferNameBadge");
  const imgWrap = document.getElementById("modalProductImgWrap");
  const nameHeading = document.getElementById("modalProductName");
  if (state.modalIsOffer) {
    // العروض: اسم العرض بيتكتب فوق الصورة (أعلى اليمين) بخلفية زجاجية بنفس
    // استايل الموقع بدل ما يتكرر تاني تحت كعنوان عادي
    nameBadge.textContent = itemDisplayName(product);
    nameBadge.style.display = "inline-block";
    imgWrap.classList.add("has-offer-name");
    nameHeading.style.display = "none";
    nameHeading.textContent = "";
  } else {
    nameBadge.style.display = "none";
    imgWrap.classList.remove("has-offer-name");
    nameHeading.style.display = "";
    nameHeading.textContent = itemDisplayName(product);
  }
  applyAutoTranslate(document.getElementById("modalProductDesc"), product.description || "");

  renderModalOptions();
  openModalPop(document.getElementById("productModal"), triggerEl);
}

function closeProductModal() {
  closeModalPop(document.getElementById("productModal"));
  state.modalProduct = null;
  state.modalIsOffer = false;
}
document.getElementById("closeProductModal").addEventListener("click", closeProductModal);
document.getElementById("productModalOverlay").addEventListener("click", closeProductModal);

function currentModalAddons() {
  const product = state.modalProduct;
  return state.addons.filter((a) => a.available !== false && (product.addonIds || []).includes(a.id));
}

function computeModalUnitPrice() {
  const product = state.modalProduct;
  let price = product.price;
  (product.variantGroups || []).forEach((g) => {
    const selectedOptId = state.modalSelection.variants[g.id];
    const opt = g.options.find((o) => o.id === selectedOptId);
    if (opt) price = opt.price;
  });
  let addonsTotal = 0;
  currentModalAddons().forEach((a) => {
    if (state.modalSelection.addons[a.id]) addonsTotal += a.price;
  });
  return { base: price, addonsTotal, unit: price + addonsTotal };
}

function renderModalOptions() {
  const product = state.modalProduct;
  const optionBox = document.getElementById("modalOptionBox");
  let html = "";

  (product.variantGroups || []).forEach((g) => {
    html += `<div class="variant-group" data-group="${g.id}">
      <div class="variant-group-label">${vtLbl(g.label)}</div>
      <div class="variant-pills">
        ${g.options
          .map(
            (o) => `
          <button type="button" class="variant-pill tap-fx ${state.modalSelection.variants[g.id] === o.id ? "active" : ""}"
            data-group="${g.id}" data-option="${o.id}">
            ${vtLbl(o.label)} <span class="pill-price">${o.price} ${t("currency")}</span>
          </button>
        `
          )
          .join("")}
      </div>
    </div>`;
  });

  (product.noPriceGroups || []).forEach((g) => {
    html += `<div class="variant-group" data-group-np="${g.id}">
      <div class="variant-group-label">${vtLbl(g.label)}</div>
      <div class="variant-pills">
        ${g.options
          .map(
            (o) => `
          <button type="button" class="variant-pill tap-fx ${state.modalSelection.noPriceVariants[g.id] === o.id ? "active" : ""}"
            data-group-np="${g.id}" data-option-np="${o.id}">
            ${vtLbl(o.label)}
          </button>
        `
          )
          .join("")}
      </div>
    </div>`;
  });

  const addons = currentModalAddons();
  if (addons.length > 0) {
    html += `<div class="addons-group">
      <div class="variant-group-label">${t("addonsTitle")}</div>
      ${addons
        .map(
          (a) => `
        <label class="addon-row tap-fx">
          <span>${a.name} <span class="pill-price">+${a.price} ${t("currency")}</span></span>
          <input type="checkbox" data-addon="${a.id}" ${state.modalSelection.addons[a.id] ? "checked" : ""}/>
          <span class="addon-check"></span>
        </label>
      `
        )
        .join("")}
    </div>`;
  }

  html += `<div class="qty-row">
    <span class="variant-group-label" style="margin:0">${t("qtyLabel")}</span>
    <div class="qty-controls">
      <button type="button" class="tap-fx" id="modalQtyMinus">−</button>
      <span id="modalQtyValue">${state.modalSelection.qty}</span>
      <button type="button" class="tap-fx" id="modalQtyPlus">+</button>
    </div>
  </div>`;

  optionBox.innerHTML = html;

  optionBox.querySelectorAll(".variant-pill[data-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.modalSelection.variants[btn.dataset.group] = btn.dataset.option;
      renderModalOptions();
      updateModalTotal();
    });
  });
  optionBox.querySelectorAll(".variant-pill[data-group-np]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.modalSelection.noPriceVariants[btn.dataset.groupNp] = btn.dataset.optionNp;
      renderModalOptions();
      updateModalTotal();
    });
  });
  optionBox.querySelectorAll("[data-addon]").forEach((chk) => {
    chk.addEventListener("change", () => {
      state.modalSelection.addons[chk.dataset.addon] = chk.checked;
      updateModalTotal();
    });
  });
  document.getElementById("modalQtyMinus").addEventListener("click", () => {
    if (state.modalSelection.qty > 1) state.modalSelection.qty--;
    document.getElementById("modalQtyValue").textContent = state.modalSelection.qty;
    updateModalTotal();
  });
  document.getElementById("modalQtyPlus").addEventListener("click", () => {
    const p = state.modalProduct;
    if (typeof p.stock === "number") {
      const alreadyInCart = state.cart
        .filter((i) => i.productId === p.id)
        .reduce((sum, i) => sum + i.qty, 0);
      const maxAddable = p.stock - alreadyInCart;
      if (state.modalSelection.qty >= maxAddable) {
        showToast(t("stockLimitToast", { stock: Math.max(0, maxAddable) }), "error");
        return;
      }
    }
    state.modalSelection.qty++;
    document.getElementById("modalQtyValue").textContent = state.modalSelection.qty;
    updateModalTotal();
  });

  updateModalTotal();
}

function updateModalTotal() {
  const { unit } = computeModalUnitPrice();
  const total = unit * state.modalSelection.qty;
  document.getElementById("modalTotalPrice").textContent = `${total} ${t("currency")}`;
}

document.getElementById("modalAddToCart").addEventListener("click", () => {
  const product = state.modalProduct;
  const { unit } = computeModalUnitPrice();

  const variantLabels = (product.variantGroups || []).map((g) => {
    const opt = g.options.find((o) => o.id === state.modalSelection.variants[g.id]);
    return { group: g.label, option: opt ? opt.label : "" };
  });
  const noPriceLabels = (product.noPriceGroups || []).map((g) => {
    const opt = g.options.find((o) => o.id === state.modalSelection.noPriceVariants[g.id]);
    return { group: g.label, option: opt ? opt.label : "" };
  });
  const addonLabels = currentModalAddons()
    .filter((a) => state.modalSelection.addons[a.id])
    .map((a) => ({ name: a.name, price: a.price }));

  const cartItem = {
    cartItemId: "ci_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    productId: product.id,
    name: itemDisplayName(product),
    image: product.image,
    qty: state.modalSelection.qty,
    variantLabels,
    noPriceLabels,
    addonLabels,
    unitPrice: unit,
  };
  state.cart.push(cartItem);
  saveCart();
  closeProductModal();
  openCartDrawer();
});

// ---------- السلة ----------
function saveCart() {
  localStorage.setItem("vitwar_cart", JSON.stringify(state.cart));
  renderCartCount();
}
function removeCartItem(cartItemId) {
  state.cart = state.cart.filter((i) => i.cartItemId !== cartItemId);
  saveCart();
  renderCartDrawer();
}
function changeCartQty(cartItemId, delta) {
  const item = state.cart.find((i) => i.cartItemId === cartItemId);
  if (!item) return;
  if (delta > 0) {
    const product = state.products.find((p) => p.id === item.productId) || state.offers.find((p) => p.id === item.productId);
    if (product && typeof product.stock === "number") {
      const totalQtyForProduct = state.cart
        .filter((i) => i.productId === item.productId)
        .reduce((sum, i) => sum + i.qty, 0);
      if (totalQtyForProduct >= product.stock) {
        showToast(t("stockLimitToast", { stock: product.stock }), "error");
        return;
      }
    }
  }
  item.qty += delta;
  if (item.qty <= 0) {
    removeCartItem(cartItemId);
    return;
  }
  saveCart();
  renderCartDrawer();
}
function renderCartCount() {
  const count = state.cart.reduce((sum, i) => sum + i.qty, 0);
  document.getElementById("cartCountText").textContent = `(${count})`;
}
function cartTotal() {
  return state.cart.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
}
// ترجمة تسمية الحجم/الجرامات للعرض بس (القيم المخزنة في الطلب بتفضل زي ما هي)
function vtLbl(text) {
  const str = String(text == null ? "" : text);
  try { if (typeof getSiteLang !== "function" || getSiteLang() !== "en") return str; } catch (e) { return str; }
  return str.replace(/^الحجم$/, "Size").replace(/(\d+)\s*جم/g, "$1 g");
}
function extrasTextForItem(item) {
  return [
    ...(item.variantLabels || []).map((v) => `${vtLbl(v.group)}: ${vtLbl(v.option)}`),
    ...(item.noPriceLabels || []).map((v) => `${vtLbl(v.group)}: ${vtLbl(v.option)}`),
    ...(item.addonLabels || []).map((a) => `+ ${a.name}`),
  ].join(" · ");
}
function renderCartDrawer() {
  const container = document.getElementById("cartItems");
  if (state.cart.length === 0) {
    container.innerHTML = `<div class="empty-cart">${t("emptyCart")}</div>`;
    document.getElementById("cartTotal").textContent = `0 ${t("currency")}`;
    return;
  }
  container.innerHTML = state.cart
    .map((item) => {
      const extras = extrasTextForItem(item);
      return `
      <div class="cart-item">
        <img src="${item.image}" onerror="this.src='images/dialoglg.png'"/>
        <div class="grow">
          <div style="font-weight:700">${item.name}</div>
          ${extras ? `<div style="color:var(--muted);font-size:.78rem">${extras}</div>` : ""}
          <div style="color:var(--muted);font-size:.85rem">${item.unitPrice} ${t("currency")} × ${item.qty}</div>
        </div>
        <div class="qty-controls">
          <button class="tap-fx" data-qty-minus="${item.cartItemId}">−</button>
          <span>${item.qty}</span>
          <button class="tap-fx" data-qty-plus="${item.cartItemId}">+</button>
        </div>
      </div>
    `;
    })
    .join("");
  document.getElementById("cartTotal").textContent = `${cartTotal()} ${t("currency")}`;

  container.querySelectorAll("[data-qty-plus]").forEach((b) =>
    b.addEventListener("click", () => changeCartQty(b.dataset.qtyPlus, 1))
  );
  container.querySelectorAll("[data-qty-minus]").forEach((b) =>
    b.addEventListener("click", () => changeCartQty(b.dataset.qtyMinus, -1))
  );
}

function openCartDrawer() {
  renderCartDrawer();
  const drawer = document.getElementById("cartDrawer");
  if (drawer.classList.contains("open") && !drawer.classList.contains("closing")) return;
  const wasClosing = drawer.classList.contains("closing");
  drawer.classList.remove("closing");
  drawer.classList.add("open", "vt-anim");
  clearTimeout(drawer._vtAnimT);
  drawer._vtAnimT = setTimeout(() => drawer.classList.remove("vt-anim"), 520);
  if (!wasClosing) {
    lockBodyScroll();
    vtNavPush("cartDrawer");
  }
}
function closeCartDrawer(fromPop) {
  const drawer = document.getElementById("cartDrawer");
  if (!drawer.classList.contains("open") || drawer.classList.contains("closing")) return;
  drawer.classList.remove("vt-anim");
  drawer.classList.add("closing");
  unlockBodyScroll();
  vtNavRemove("cartDrawer", fromPop === true);
  setTimeout(() => drawer.classList.remove("open", "closing"), 440);
}
document.getElementById("cartFab").addEventListener("click", openCartDrawer);
document.getElementById("closeCart").addEventListener("click", () => closeCartDrawer());
document.getElementById("cartOverlay").addEventListener("click", () => closeCartDrawer());

// ============================================================
// إتمام الطلب: كافيه / ديليفري / استلام
// ============================================================
document.getElementById("checkoutBtn").addEventListener("click", async (e) => {
  if (state.cart.length === 0) {
    await siteAlert(t("emptyCart"));
    return;
  }
  if (!isCustomerAuthed()) {
    closeCartDrawer();
    await siteAlert(t("loginRequiredOrder"));
    await googleSignIn();
    return;
  }
  if (state.branchStatus === "closed") {
    await siteAlert(t("branchClosedMsg"));
    return;
  }
  state.checkoutType = null;
  state.paymentMethod = null;
  state.selectedCafe = null;
  state.selectedPickup = null;
  renderCustomOrderTypeButtons();
  renderOrderTypeAvailability();
  document.getElementById("checkoutStep1").style.display = "block";
  document.getElementById("checkoutStep2").style.display = "none";
  openModalPop(document.getElementById("checkoutModal"), e.currentTarget);
});
document.getElementById("closeCheckoutModal").addEventListener("click", () => {
  closeModalPop(document.getElementById("checkoutModal"));
});
document.getElementById("checkoutModalOverlay").addEventListener("click", () => {
  closeModalPop(document.getElementById("checkoutModal"));
});

document.querySelectorAll("[data-order-type]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!isServiceEnabled(btn.dataset.orderType)) {
      showServiceUnavailableModal(btn.dataset.orderType);
      return;
    }
    state.checkoutType = btn.dataset.orderType;
    renderCheckoutStep2();
  });
});

// ---------- طرق الطلب اللي المالك ضافها من owner.html (بتظهر جنب كافيه/توصيل/استلام) ----------
function customOrderTypeIconHtml(m, cls) {
  const holder = `<img class="${cls}" alt="" data-oicon="${m.id}" src="images/icons/emoji-cart.gif" />`;
  // الأيقونة متخزنة في siteAssets (oicon_<id>) — بتتحمل مرة وبتتخزن
  if (m.iconV && typeof fetchHeroAsset === "function") {
    setTimeout(() => {
      fetchHeroAsset("oicon_" + m.id, m.iconV).then((src) => {
        if (!src) return;
        document.querySelectorAll('img[data-oicon="' + m.id + '"]').forEach((el) => { el.src = src; });
      });
    }, 0);
  }
  return holder;
}
function renderCustomOrderTypeButtons() {
  const grid = document.querySelector("#checkoutStep1 .order-type-grid");
  if (!grid) return;
  grid.querySelectorAll("[data-custom-type]").forEach((b) => b.remove());
  const customs = typeof getOrderMethods === "function" ? getOrderMethods().filter((m) => !m.builtin) : [];
  customs.forEach((m) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "glass-btn order-type-btn tap-fx";
    btn.dataset.orderType = m.id;
    btn.dataset.customType = "1";
    btn.innerHTML = `<span class="order-type-inner">${customOrderTypeIconHtml(m, "order-type-icon")}<span class="order-type-caption"></span></span>`;
    btn.querySelector(".order-type-caption").textContent = orderMethodName(m.id);
    btn.addEventListener("click", () => {
      state.checkoutType = m.id;
      renderCheckoutStep2();
    });
    grid.appendChild(btn);
  });
  // لو في طرق أكتر من 3 نخليها صفوف بدل ما تضيق
  grid.style.gridTemplateColumns = grid.children.length > 3 ? "repeat(auto-fit, minmax(92px, 1fr))" : "";
}
window.onOrderMethodsChanged = function () {
  const modal = document.getElementById("checkoutModal");
  if (modal && modal.classList.contains("open") && state.checkoutType == null) renderCustomOrderTypeButtons();
};

// ---------- حالة الخدمات (ديلفري / كافيه / استلام) ----------
function isServiceEnabled(type) {
  if (type === "delivery") return state.deliveryEnabled !== false;
  // الكافيه مقفول لحد ما المالك يسجّل كافيه واحد على الأقل
  if (type === "cafe") return state.cafeEnabled !== false && (typeof getCafes !== "function" || getCafes().length > 0);
  if (type === "pickup") return state.pickupEnabled !== false;
  return true;
}
// بيعلّم الأزرار المقفولة (لسه بتتدوس عشان تظهر الرسالة) — من غير ما تختفي
function renderOrderTypeAvailability() {
  document.querySelectorAll("[data-order-type]").forEach((btn) => {
    const closed = !isServiceEnabled(btn.dataset.orderType);
    btn.classList.toggle("is-closed", closed);
    btn.setAttribute("aria-disabled", closed ? "true" : "false");
    let tag = btn.querySelector(".order-type-closed-tag");
    if (closed && !tag) {
      tag = document.createElement("span");
      tag.className = "order-type-closed-tag";
      btn.appendChild(tag);
    }
    if (tag) {
      tag.textContent = t("serviceClosedTag");
      if (!closed) tag.remove();
    }
  });
}

// ---------- نافذة "الخدمة مقفولة دلوقتي" (لما الأدمن يقفل الديلفري / الكافيه / الاستلام) ----------
const TALABAT_LINK = ""; // لو عندكم صفحة على طلبات حطوا اللينك هنا
function ensureServiceUnavailableModal() {
  let host = document.getElementById("deliveryUnavailableModal");
  if (host) return host;
  host = document.createElement("div");
  host.id = "deliveryUnavailableModal";
  host.className = "vt-modal-host";
  host.innerHTML = `
    <div class="cart-overlay vt-modal-overlay" id="deliveryUnavailableOverlay"></div>
    <div class="vt-modal-box delivery-unavailable-box">
      <div class="delivery-unavailable-badge">
        <img src="images/icons/eye.gif" alt="🛑" />
      </div>
      <p class="vt-modal-text" id="serviceUnavailableText"></p>
      <div class="vt-modal-actions">
        <button type="button" class="glass-btn-gray glass-btn tap-fx" id="deliveryUnavailableCloseBtn">${t("deliveryUnavailableCloseBtn")}</button>
        <button type="button" class="glass-btn tap-fx" id="deliveryUnavailableTalabatBtn">${t("deliveryUnavailableTalabatBtn")}</button>
      </div>
    </div>`;
  document.body.appendChild(host);
  const close = () => host.classList.remove("open");
  host.querySelector("#deliveryUnavailableOverlay").addEventListener("click", close);
  host.querySelector("#deliveryUnavailableCloseBtn").addEventListener("click", close);
  host.querySelector("#deliveryUnavailableTalabatBtn").addEventListener("click", () => {
    window.open(TALABAT_LINK, "_blank");
    close();
  });
  return host;
}
function showServiceUnavailableModal(type) {
  const host = ensureServiceUnavailableModal();
  const msgKey = { delivery: "deliveryUnavailableMsg", cafe: "cafeUnavailableMsg", pickup: "pickupUnavailableMsg" }[type] || "deliveryUnavailableMsg";
  host.querySelector("#serviceUnavailableText").textContent = t(msgKey);
  // زرار طلبات بيظهر في الديلفري بس
  const tb = host.querySelector("#deliveryUnavailableTalabatBtn");
  if (tb) tb.style.display = type === "delivery" && TALABAT_LINK ? "" : "none";
  host.classList.add("open");
}
function showDeliveryUnavailableModal() { showServiceUnavailableModal("delivery"); }

function cafeChipsHtml(cafes) {
  const en = getSiteLang() === "en";
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return cafes
    .map((c) => {
      const label = en && c.nameEn && String(c.nameEn).trim() ? c.nameEn : c.name;
      const on = state.selectedCafe === c.name;
      return `<button type="button" class="choice-chip tap-fx${on ? " active" : ""}" role="radio" aria-checked="${on}" data-value="${esc(c.name)}">${esc(label)}</button>`;
    })
    .join("");
}
// اختيار خانة واحدة من مجموعة (كافيه / وقت الاستلام)
function bindChoiceChips(root) {
  [["cafeChips", "selectedCafe"], ["pickupChips", "selectedPickup"]].forEach(([id, key]) => {
    const box = root.querySelector("#" + id);
    if (!box) return;
    box.addEventListener("click", (e) => {
      const chip = e.target.closest(".choice-chip");
      if (!chip) return;
      state[key] = chip.dataset.value;
      box.querySelectorAll(".choice-chip").forEach((c) => {
        const on = c === chip;
        c.classList.toggle("active", on);
        c.setAttribute("aria-checked", on ? "true" : "false");
      });
      const err = document.getElementById("checkoutError");
      if (err) err.textContent = "";
    });
  });
}
// لو المالك غيّر قايمة الكافيهات والعميل فاتح الخطوة دي
window.onCafesChanged = function () {
  const box = document.getElementById("cafeChips");
  if (!box || state.checkoutType !== "cafe" || typeof getCafes !== "function") return;
  const cafes = getCafes();
  if (state.selectedCafe && !cafes.some((c) => c.name === state.selectedCafe)) state.selectedCafe = null;
  box.innerHTML = cafeChipsHtml(cafes);
};

function renderCheckoutStep2() {
  document.getElementById("checkoutStep1").style.display = "none";
  const step2 = document.getElementById("checkoutStep2");
  step2.style.display = "block";

  let fieldsHtml = "";
  if (state.checkoutType === "cafe") {
    const cafes = typeof getCafes === "function" ? getCafes() : [];
    if (cafes.length) {
      fieldsHtml = `
      <div class="field">
        <label>${t("cafeNameLabel")}</label>
        <div class="choice-chips" id="cafeChips" role="radiogroup">${cafeChipsHtml(cafes)}</div>
      </div>
    `;
    } else {
      fieldsHtml = `
      <div class="field">
        <label>${t("cafeNameLabel")}</label>
        <input type="text" id="fieldCafeName" placeholder="${t("cafeNamePlaceholder")}" />
      </div>
    `;
    }
  } else if (state.checkoutType === "delivery") {
    fieldsHtml = `
      <div class="field">
        <label>${t("addressLabel")}</label>
        <textarea id="fieldAddress" rows="2" placeholder="${t("addressPlaceholder")}"></textarea>
        <button type="button" class="glass-btn-secondary glass-btn tap-fx" id="getLocationBtn" style="width:100%;margin-top:8px">${t("useMyLocationBtn")}</button>
        <small id="locationStatus" style="display:block;margin-top:6px;color:var(--muted)">${state.deliveryCoords ? t("locationCaptured") : t("locationHint")}</small>
      </div>
    `;
  } else if (state.checkoutType === "pickup") {
    if (!state.selectedPickup) state.selectedPickup = "15 دقيقة";
    fieldsHtml = `
      <div class="field">
        <label>${t("pickupTimeLabel")}</label>
        <div class="choice-chips" id="pickupChips" role="radiogroup">
          ${[["15 دقيقة", "pickup15"], ["30 دقيقة", "pickup30"], ["1 ساعة", "pickup60"]]
            .map(([v, k]) => `<button type="button" class="choice-chip tap-fx${state.selectedPickup === v ? " active" : ""}" role="radio" aria-checked="${state.selectedPickup === v}" data-value="${v}">${t(k)}</button>`)
            .join("")}
        </div>
      </div>
    `;
  }

  const customMethod = typeof orderMethodById === "function" ? orderMethodById(state.checkoutType) : null;
  if (customMethod && !customMethod.builtin && customMethod.fieldLabel) {
    const en = getSiteLang() === "en";
    const lbl = en && customMethod.fieldLabelEn ? customMethod.fieldLabelEn : customMethod.fieldLabel;
    fieldsHtml = `
      <div class="field">
        <label>${escapeHtml(lbl)}</label>
        <input type="text" id="fieldCustomExtra" maxlength="120" />
      </div>
    `;
  }

  const typeLabel = {
    cafe: `${t("orderTypeCafe")} <img class="emoji-gif" src="images/icons/emoji-coffee.gif" alt="☕" />`,
    delivery: `${t("orderTypeDelivery")} <img class="emoji-gif" src="images/icons/emoji-scooter.gif" alt="🛵" />`,
    pickup: `${t("orderTypePickup")} <img class="emoji-gif" src="images/icons/emoji-runner.gif" alt="🏃" />`,
  }[state.checkoutType] || (customMethod ? `${escapeHtml(orderMethodName(customMethod.id))} ${customOrderTypeIconHtml(customMethod, "emoji-gif")}` : "");
  step2.innerHTML = `
    <div class="option-box">
      <div class="variant-group-label" style="margin-bottom:12px">${typeLabel}</div>
      ${fieldsHtml}
      <div class="field">
        <label>${t("mobileNumberLabel")}</label>
        <input type="tel" id="fieldPhone" placeholder="01xxxxxxxxx" maxlength="11" inputmode="numeric" />
      </div>
      <div class="field">
        <label>${t("paymentMethodLabel")}</label>
        <div class="payment-method-grid" id="paymentMethodGrid"></div>
        <button type="button" class="glass-btn tap-fx" id="openInstapayLinkBtn" style="width:100%;margin-top:10px;display:none">${t("openInstapayLinkBtn")}</button>
      </div>
      <div class="field">
        <label>${t("commentLabel")}</label>
        <textarea id="fieldComment" rows="2" placeholder="${t("commentPlaceholder")}"></textarea>
      </div>
      <p class="error-msg" id="checkoutError"></p>
      <button class="glass-btn tap-fx" id="confirmOrderBtn" style="width:100%;margin-top:6px">${t("confirmOrderBtn")}</button>
      <button class="glass-btn-secondary glass-btn tap-fx" id="backToStep1" style="width:100%">${t("backBtn")}</button>
    </div>
  `;

  renderPaymentGrid(step2);
  bindChoiceChips(step2);
  document.getElementById("getLocationBtn")?.addEventListener("click", onGetLocationClick);

  document.getElementById("backToStep1").addEventListener("click", () => {
    document.getElementById("checkoutStep1").style.display = "block";
    step2.style.display = "none";
  });
  document.getElementById("confirmOrderBtn").addEventListener("click", submitOrder);

  // لو العميل مسجل دخول، عبّي رقمه تلقائيًا
  const phoneField = document.getElementById("fieldPhone");
  if (phoneField && state.customerProfile && state.customerProfile.phone) {
    phoneField.value = state.customerProfile.phone;
  }
}

// ---------- اللوكيشن الحالي للتوصيل (بيتبعت على تليجرام مع الأوردر) ----------
function captureDeliveryLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}
async function onGetLocationClick() {
  const btn = document.getElementById("getLocationBtn");
  const st = document.getElementById("locationStatus");
  if (btn) btn.disabled = true;
  if (st) { st.textContent = t("locationCapturing"); st.style.color = "var(--muted)"; }
  const c = await captureDeliveryLocation();
  if (btn) btn.disabled = false;
  state.deliveryCoords = c || null;
  if (st) {
    st.textContent = c ? t("locationCaptured") : t("errLocation");
    st.style.color = c ? "#16a34a" : "#e11d48";
  }
}

// طرق الدفع: الافتراضية (كاش/انستاباي) + اللي المالك ضافها من owner.html
async function renderPaymentGrid(step2) {
  const grid = document.getElementById("paymentMethodGrid");
  const linkBtn = document.getElementById("openInstapayLinkBtn");
  if (!grid) return;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const en = getSiteLang() === "en";
  const updateLinkBtn = () => {
    if (!linkBtn) return;
    const active = grid.querySelector(".payment-method-btn.active");
    const link = active ? active.dataset.link : "";
    linkBtn.style.display = link ? "block" : "none";
    linkBtn.textContent = active && active.dataset.payId === "instapay" ? t("openInstapayLinkBtn") : t("openPayLinkBtn");
    linkBtn.dataset.link = link || "";
  };
  const draw = () => {
    const methods = typeof getPaymentMethods === "function" ? getPaymentMethods() : [];
    if (state.paymentMethod && !methods.some((m) => m.name === state.paymentMethod)) state.paymentMethod = null;
    grid.innerHTML = methods
      .map((m) => {
        const label = en ? (m.captionEn || m.nameEn || m.name) : (m.caption || m.name);
        return `<button type="button" class="glass-btn-secondary glass-btn tap-fx payment-method-btn${state.paymentMethod === m.name ? " active" : ""}" data-payment="${esc(m.name)}" data-pay-id="${esc(m.id)}" data-link="${esc(m.link || "")}">
          <span class="payment-method-inner">
            <img class="payment-method-icon" src="${esc(m.icon)}" alt="${esc(m.name)}" />
            <span class="payment-method-caption">${esc(label)}</span>
          </span>
        </button>`;
      })
      .join("");
    grid.querySelectorAll(".payment-method-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paymentMethod = btn.dataset.payment;
        grid.querySelectorAll(".payment-method-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        updateLinkBtn();
      });
    });
    updateLinkBtn();
  };
  if (linkBtn && !linkBtn.dataset.bound) {
    linkBtn.dataset.bound = "1";
    linkBtn.addEventListener("click", () => { if (linkBtn.dataset.link) window.open(linkBtn.dataset.link, "_blank"); });
  }
  draw();
  if (typeof loadPaymentDocs === "function" && !SiteConfig.payLoaded) {
    await loadPaymentDocs();
    if (document.body.contains(grid)) draw();
  }
}

// لينك صفحة الدفع بالانستاباي
const INSTAPAY_LINK = "https://ipn.eg/S/sherifsamysaeed/instapay/9zEWGz";

async function submitOrder() {
  const errEl = document.getElementById("checkoutError");
  errEl.textContent = "";

  const fields = {};
  if (state.checkoutType === "cafe") {
    const cafeInput = document.getElementById("fieldCafeName");
    fields.cafeName = cafeInput ? cafeInput.value.trim() : (state.selectedCafe || "");
    if (!fields.cafeName) {
      errEl.textContent = t("errCafeName");
      return;
    }
  } else if (state.checkoutType === "delivery") {
    fields.address = document.getElementById("fieldAddress").value.trim();
    if (!fields.address) {
      errEl.textContent = t("errAddress");
      return;
    }
    if (!state.deliveryCoords) {
      errEl.textContent = t("locationCapturing");
      const c = await captureDeliveryLocation();
      if (c) state.deliveryCoords = c;
      errEl.textContent = "";
    }
    if (!state.deliveryCoords) {
      errEl.textContent = t("errLocation");
      return;
    }
    const dc = state.deliveryCoords;
    fields.location = dc.lat.toFixed(6) + "," + dc.lng.toFixed(6);
    fields.locationUrl = "https://www.google.com/maps?q=" + dc.lat.toFixed(6) + "," + dc.lng.toFixed(6);
    fields.locationAcc = dc.acc;
  } else if (state.checkoutType === "pickup") {
    fields.pickupTime = state.selectedPickup || "15 دقيقة";
  } else {
    // طريقة طلب مضافة من owner.html
    const cm = typeof orderMethodById === "function" ? orderMethodById(state.checkoutType) : null;
    if (cm && cm.fieldLabel) {
      const inp = document.getElementById("fieldCustomExtra");
      const val = inp ? inp.value.trim() : "";
      if (!val) {
        errEl.textContent = (getSiteLang() === "en" ? "Please fill: " : "من فضلك اكتب: ") + ((getSiteLang() === "en" && cm.fieldLabelEn) ? cm.fieldLabelEn : cm.fieldLabel);
        return;
      }
      fields.extra = val;
      fields.extraLabel = cm.fieldLabel;
    }
    if (cm) fields.methodName = cm.name;
  }

  const phoneRaw = document.getElementById("fieldPhone").value.trim();
  if (!/^[0-9]{11}$/.test(phoneRaw)) {
    errEl.textContent = t("errPhone");
    return;
  }
  fields.phone = phoneRaw;

  if (!state.paymentMethod) {
    errEl.textContent = t("errPayment");
    return;
  }
  fields.payment = state.paymentMethod;
  fields.comment = document.getElementById("fieldComment").value.trim();

  const total = cartTotal();
  const isBusy = state.branchStatus === "busy";
  const confirmBtn = document.getElementById("confirmOrderBtn");
  confirmBtn.disabled = true;
  confirmBtn.textContent = t("sendingOrderBtn");

  const orderPayload = {
    type: state.checkoutType,
    items: state.cart.map((i) => ({
      name: i.name,
      productId: i.productId,
      qty: i.qty,
      unitPrice: i.unitPrice,
      lineTotal: i.unitPrice * i.qty,
      variantLabels: i.variantLabels,
      noPriceLabels: i.noPriceLabels,
      addonLabels: i.addonLabels,
      optionsText: extrasTextForItem(i),
    })),
    total,
    fields,
    queued: isBusy,
    customerUid: customerAccountUid(),
  };

  let order;
  try {
    order = await addOrder(state.branchId, orderPayload);
  } catch (e) {
    console.error(e);
    errEl.textContent = t("errOrderGeneric");
    confirmBtn.disabled = false;
    confirmBtn.textContent = t("confirmOrderBtn");
    return;
  }

  // نفتكر آخر أوردر للعميل (للطلب السريع -> "طلب آخر أوردر")
  try {
    localStorage.setItem("vitwar_last_order", JSON.stringify({ branchId: state.branchId, items: orderPayload.items, at: Date.now() }));
  } catch (e) {}
  // إشعار تليجرام: بنغلفه بـ try/catch عشان أي مشكلة فيه ماتوقفش باقي خطوات الأوردر
  try {
    let tgText;
    try { tgText = buildTelegramMessage(order, BRANCHES[state.branchId]); }
    catch (e) { console.error("telegram build error:", e); tgText = "🛎 أوردر جديد #" + (order && order.code) + " — الإجمالي: " + total + " ج.م — موبايل: " + (fields && fields.phone); }
    sendTelegramOrderNotification(tgText).catch((e) => console.error("telegram send error:", e));
    if (order.fields && order.fields.location && typeof sendTelegramLocation === "function") sendTelegramLocation(order.fields.location).catch(() => {});
  } catch (e) { console.error("telegram error:", e); }
  state.deliveryCoords = null;
  applyOrderedQuantitiesToStock(state.cart);

  state.cart = [];
  saveCart();
  closeModalPop(document.getElementById("checkoutModal"));
  closeCartDrawer();

  const afterAccepted = async () => {
    if (isBusy) {
      await siteAlert(t("orderSuccessBusy", { code: order.code }));
      openOrderTrackingModal(order.branchId, order.id, order.code, null);
    } else {
      showGlassNote(t("orderSuccessMsg", { code: order.code }), () => {
        openOrderTrackingModal(order.branchId, order.id, order.code, null);
      });
    }
  };
  // نافذة "في انتظار قبول الأوردر" — بتفضل لحد ما الفرع يقبل/يرفض أو يخلص العد التنازلي
  showOrderWaitModal(order, afterAccepted);
}

function ensureOrderWaitHost() {
  let host = document.getElementById("orderWaitHost");
  if (!host) {
    host = document.createElement("div");
    host.id = "orderWaitHost";
    host.className = "order-wait-host";
    host.innerHTML = `<div class="order-wait-overlay"></div><div class="order-wait-box" id="orderWaitBox"></div>`;
    document.body.appendChild(host);
  }
  return host;
}

function showOrderWaitModal(order, onAccepted) {
  const host = ensureOrderWaitHost();
  const box = document.getElementById("orderWaitBox");
  const total = typeof autoAcceptSeconds === "function" ? autoAcceptSeconds() : 60;
  const deadline = (order.createdAt || Date.now()) + total * 1000;
  let finished = false, unsub = null, timer = null;
  box.classList.remove("rejected");
  box.innerHTML = `
    <img class="order-wait-gif" src="images/icons/wait.gif" alt="⏳" />
    <h3>${t("orderWaitTitle")}</h3>
    <span class="order-wait-count" id="orderWaitCount"></span>
    <p id="orderWaitAutoText"></p>
    <div class="order-wait-bar"><div id="orderWaitBarFill"></div></div>`;
  host.classList.add("open");
  document.documentElement.classList.add("no-scroll");

  const close = () => {
    host.classList.remove("open");
    document.documentElement.classList.remove("no-scroll");
  };
  const stop = () => {
    finished = true;
    clearInterval(timer);
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
  };
  const accepted = () => {
    if (finished) return;
    stop();
    close();
    onAccepted();
  };
  const rejected = (reason) => {
    if (finished) return;
    stop();
    box.classList.add("rejected");
    box.innerHTML = `
      <div style="font-size:3rem;line-height:1">⛔</div>
      <h3>${t("orderWaitRejectedTitle")}</h3>
      ${reason ? `<div class="order-wait-reason">${t("orderWaitReasonLabel")} ${String(reason).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</div>` : ""}
      <button class="glass-btn tap-fx" id="orderWaitOkBtn">${t("orderWaitOk")}</button>`;
    document.getElementById("orderWaitOkBtn").addEventListener("click", close);
  };

  const tick = () => {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const c = document.getElementById("orderWaitCount");
    const a = document.getElementById("orderWaitAutoText");
    const f = document.getElementById("orderWaitBarFill");
    if (c) c.textContent = left;
    if (a) a.textContent = t("orderWaitAuto", { s: left });
    if (f) f.style.transform = `scaleX(${total > 0 ? Math.min(1, left / total) : 0})`;
    if (left <= 0) accepted();
  };
  tick();
  if (finished) return;
  timer = setInterval(tick, 1000);
  try {
    unsub = subscribeSingleOrder(order.branchId, order.id, (o) => {
      const d = o.decision || "accepted";
      if (d === "accepted") accepted();
      else if (d === "rejected") rejected(o.rejectReason);
    });
  } catch (e) { console.error(e); }
}

// ---------- خصم الكمية المتاحة من المخزون بعد نجاح الطلب، وتعطيل الصنف أوتوماتيك لو خلص ----------
async function applyOrderedQuantitiesToStock(orderedItems) {
  const orderedQtyByProduct = {};
  orderedItems.forEach((i) => {
    if (!i.productId) return;
    orderedQtyByProduct[i.productId] = (orderedQtyByProduct[i.productId] || 0) + i.qty;
  });
  if (Object.keys(orderedQtyByProduct).length === 0) return;

  let changed = false;
  const updatedProducts = state.products.map((p) => {
    const orderedQty = orderedQtyByProduct[p.id];
    if (!orderedQty || typeof p.stock !== "number") return p;
    changed = true;
    const newStock = Math.max(0, p.stock - orderedQty);
    return { ...p, stock: newStock, available: newStock > 0 ? p.available : false };
  });
  if (!changed) return;

  state.products = updatedProducts;
  try {
    await saveBranchData(state.branchId, { products: updatedProducts });
  } catch (err) {
    console.error("تعذر تحديث كمية المخزون:", err);
  }
}

function showGlassNote(text, onClick) {
  const note = document.getElementById("glassNote");
  note.textContent = text;
  note.classList.add("show");
  note.style.cursor = onClick ? "pointer" : "";
  note.onclick = onClick || null;
  setTimeout(() => note.classList.remove("show"), 4500);
}

// ---------- مزامنة بيانات الفرع لحظيًا ----------
function startBranchSync() {
  if (state.branchSyncUnsub) {
    try { state.branchSyncUnsub(); } catch (e) {}
    state.branchSyncUnsub = null;
  }
  state.branchSyncUnsub = subscribeBranch(state.branchId, (data) => {
    state.categories = data.categories || [];
    state.products = data.products || [];
    state.offers = data.offers || [];
    state.addons = data.addons || [];
    state.branchStatus = data.status || "open";
    state.deliveryEnabled = data.deliveryEnabled !== false;
    state.cafeEnabled = data.cafeEnabled !== false;
    state.pickupEnabled = data.pickupEnabled !== false;
    renderOrderTypeAvailability();
    renderStatusStrip();
    renderCategories();
    renderProducts();
    if (typeof renderHomeSections === "function") renderHomeSections();
  });
}

// ---------- تثبيت الموقع كتطبيق (فون / ويندوز / ماك) ----------
let deferredInstallPrompt = null;
function isIosDevice() {
  const ua = navigator.userAgent;
  const isClassicIos = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;
  // iPadOS 13+ بيبعت User-Agent شبه ماك بالظبط (مفيهوش كلمة iPad خالص)،
  // فبنفرّقه عن ماك حقيقي بإنه بيدعم تاتش ومفيهوش ماوس
  const isModernIpad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isClassicIos || isModernIpad;
}
function isRunningStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

async function runInstallFlow() {
  if (deferredInstallPrompt) {
    try {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      return;
    } catch (e) {
      // الحدث اتستخدم قبل كده أو المتصفح رفضه - نرجع للتعليمات اليدوية بدل ما الزرار "يفضل مش شغال"
      console.error("Native install prompt failed:", e);
      deferredInstallPrompt = null;
    }
  }
  if (isIosDevice()) {
    await siteAlert(t("installIosMsg"));
  } else {
    await siteAlert(t("installOtherMsg"));
  }
}

function openInstallSheet() {
  document.getElementById("installSheetOverlay")?.classList.add("open");
  const sheet = document.getElementById("installSheet");
  sheet?.classList.remove("closing");
  sheet?.classList.add("open");
  lockBodyScroll();
}
function closeInstallSheet(remember) {
  const overlay = document.getElementById("installSheetOverlay");
  const sheet = document.getElementById("installSheet");
  if (!sheet || !sheet.classList.contains("open")) return;
  sheet.classList.add("closing");
  sheet.classList.remove("open");
  overlay?.classList.remove("open");
  unlockBodyScroll();
  setTimeout(() => sheet.classList.remove("closing"), 300);
  if (remember) localStorage.setItem("vitwar_install_sheet_seen", "1");
}

(function initInstallFlow() {
  if (isRunningStandalone()) return;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    closeInstallSheet(true);
  });

  document.getElementById("browseInstallBtn")?.addEventListener("click", () => {
    closeBrowseMenu();
    openInstallSheet();
  });
  document.getElementById("installSheetInstallBtn")?.addEventListener("click", async () => {
    await runInstallFlow();
    closeInstallSheet(true);
  });
  document.getElementById("installSheetRejectBtn")?.addEventListener("click", () => closeInstallSheet(true));
  document.getElementById("closeInstallSheet")?.addEventListener("click", () => closeInstallSheet(true));
  document.getElementById("installSheetOverlay")?.addEventListener("click", () => closeInstallSheet(true));

  // تظهر أوتوماتيك أول ما العميل يفتح الموقع (مرة واحدة بس لو مقفلها قبل كده)
  // ومش بتتكرر في نفس الجلسة (حتى لو الصفحة اتحدّثت)
  if (!localStorage.getItem("vitwar_install_sheet_seen") && !sessionStorage.getItem("vt_install_sheet_shown")) {
    setTimeout(() => {
      if (isRunningStandalone() || sessionStorage.getItem("vt_install_sheet_shown")) return;
      sessionStorage.setItem("vt_install_sheet_shown", "1");
      openInstallSheet();
    }, 2200);
  }
})();

// ---------- رسائل الأدمن (Messages) ----------
const broadcastSessionStart = Date.now();
const broadcastShownIds = new Set();
let broadcastUnsub = null;
let customerMessagesList = []; // كل الرسائل اللي وصلت للفرع الحالي (من Firestore أو محليًا)
// (طلب إذن الإشعارات بقى بيحصل في setupPushForBranch بعد اختيار الفرع،
// عشان نربط الإذن مباشرة بتسجيل توكن الـ FCM بتاع الفرع ده)

function messagesSeenKey(branchId) {
  return `vitwar_msgs_seen_${branchId}`;
}
function lastSeenMessageTime(branchId) {
  return Number(localStorage.getItem(messagesSeenKey(branchId)) || 0);
}
function markMessagesAsSeen() {
  if (!state.branchId) return;
  const newest = customerMessagesList.reduce((max, m) => Math.max(max, m.createdAt || 0), 0);
  localStorage.setItem(messagesSeenKey(state.branchId), String(newest));
  updateMessagesBadge();
}
function updateMessagesBadge() {
  const badge = document.getElementById("browseMessagesBadge");
  if (!badge || !state.branchId) return;
  const seen = lastSeenMessageTime(state.branchId);
  const dismissed = typeof getDismissedMsgIds === "function" ? getDismissedMsgIds() : new Set();
  const hasUnread = customerMessagesList.some((m) => (m.createdAt || 0) > seen && !dismissed.has(m.id));
  badge.style.display = hasUnread ? "inline-block" : "none";
}

// بيرسم قائمة الرسائل جوه مودال "الرسائل" — نفس الرسائل اللي بتوصل بانر لحظي،
// بس هنا بتفضل متخزنة عشان العميل يقدر يرجعلها في أي وقت
function dismissedMsgKey() {
  return `vitwar_dismissed_msgs_${state.branchId || "default"}`;
}
function getDismissedMsgIds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(dismissedMsgKey()) || "[]"));
  } catch (e) {
    return new Set();
  }
}
function addDismissedMsgId(id) {
  const set = getDismissedMsgIds();
  set.add(id);
  localStorage.setItem(dismissedMsgKey(), JSON.stringify([...set]));
}

function renderCustomerMessagesInbox() {
  const box = document.getElementById("customerMessagesBody");
  if (!box) return;
  const dismissed = getDismissedMsgIds();
  const visibleMessages = customerMessagesList.filter((m) => !dismissed.has(m.id));
  if (!visibleMessages.length) {
    box.innerHTML = `<p style="color:var(--muted);text-align:center;padding:24px 0">${t("messagesInboxEmpty")}</p>`;
    return;
  }
  const lang = typeof getSiteLang === "function" ? getSiteLang() : "ar";
  box.innerHTML = visibleMessages
    .map((m) => {
      const date = new Date(m.createdAt).toLocaleString(lang === "en" ? "en-US" : "ar-EG");
      return `
        <div class="inbox-msg-item" data-msg-id="${m.id}">
          <span class="inbox-msg-icon"><img class="emoji-gif" src="images/icons/emoji-bell.gif" alt="🔔" /></span>
          <div class="inbox-msg-content">
            <div class="inbox-msg-title">${escapeHtml(m.title)}</div>
            <div class="inbox-msg-body">${escapeHtml(m.body)}</div>
            <div class="inbox-msg-date">${date}</div>
          </div>
          <button class="inbox-msg-delete tap-fx" data-del-msg="${m.id}" title="${t("messagesDeleteOne")}">🗑️</button>
        </div>`;
    })
    .join("");
  box.querySelectorAll("[data-del-msg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      addDismissedMsgId(btn.dataset.delMsg);
      renderCustomerMessagesInbox();
    });
  });
}

document.getElementById("clearAllCustomerMessagesBtn")?.addEventListener("click", async () => {
  if (!customerMessagesList.length) return;
  const ok = await siteConfirm(t("messagesClearAllConfirm"));
  if (!ok) return;
  customerMessagesList.forEach((m) => addDismissedMsgId(m.id));
  renderCustomerMessagesInbox();
});

function showBroadcastBanner(title, body) {
  let banner = document.getElementById("broadcastBanner");
  if (!banner) {
    banner = document.createElement("div");
    banner.className = "broadcast-banner";
    banner.id = "broadcastBanner";
    banner.innerHTML = `
      <span class="broadcast-banner-icon"><img class="emoji-gif" src="images/icons/emoji-bell.gif" alt="🔔" /></span>
      <div>
        <div class="broadcast-banner-title" id="broadcastBannerTitle"></div>
        <div class="broadcast-banner-body" id="broadcastBannerBody"></div>
      </div>
      <button class="broadcast-banner-close" id="broadcastBannerClose">✕</button>
    `;
    document.body.appendChild(banner);
    document.getElementById("broadcastBannerClose").addEventListener("click", () => {
      banner.classList.remove("show");
    });
  }
  document.getElementById("broadcastBannerTitle").textContent = title;
  document.getElementById("broadcastBannerBody").textContent = body;
  banner.classList.add("show");
  // بتختفي البانر لوحدها بعد 7 ثواني — بس الرسالة نفسها بتفضل متخزنة جوه "الرسائل"
  setTimeout(() => banner.classList.remove("show"), 7000);
}
function startBroadcastListener(branchId) {
  if (broadcastUnsub) {
    try { broadcastUnsub(); } catch (e) {}
    broadcastUnsub = null;
  }
  if (typeof subscribeBroadcastMessages !== "function") return;
  broadcastUnsub = subscribeBroadcastMessages(branchId, (messages) => {
    // نحدّث قائمة الرسائل المخزنة لمودال "الرسائل" مع كل تحديث لحظي من Firestore
    customerMessagesList = messages.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderCustomerMessagesInbox();
    updateMessagesBadge();

    messages
      .filter((m) => m.createdAt > broadcastSessionStart)
      .forEach((m) => {
        if (broadcastShownIds.has(m.id)) return;
        broadcastShownIds.add(m.id);
        // نعرضها بمظهر الموقع سواء داخل التطبيق المثبت أو المتصفح العادي
        showBroadcastBanner(m.title, m.body);
        playNotificationSound();
        if ("Notification" in window && Notification.permission === "granted") {
          try {
            new Notification(m.title, { body: m.body, icon: "images/icons/icon-192.png" });
          } catch (e) {}
        }
      });
  });
}

// ---------- ضبط الفريم الزجاجي عشان يبقى بنفس مقاس الصورة بالظبط ----------
function syncBranchHeroFrame() {
  const hero = document.querySelector(".branch-hero");
  const framed = document.querySelector(".branch-hero-framed");
  const img = document.querySelector(".branch-hero-img");
  const natW = img ? (img.naturalWidth || img.videoWidth) : 0;
  const natH = img ? (img.naturalHeight || img.videoHeight) : 0;
  if (!hero || !framed || !img || !natW || !natH) return;

  const CM_TO_PX = 37.7952755906;
  const margin = 0.25 * CM_TO_PX;
  const availW = hero.clientWidth - margin * 2;
  const availH = hero.clientHeight - margin * 2;
  if (availW <= 0 || availH <= 0) return;

  const imgRatio = natW / natH;
  const availRatio = availW / availH;

  let w, h;
  if (imgRatio > availRatio) {
    w = availW;
    h = w / imgRatio;
  } else {
    h = availH;
    w = h * imgRatio;
  }

  framed.style.width = w + "px";
  framed.style.height = h + "px";
  framed.style.left = (hero.clientWidth - w) / 2 + "px";
  framed.style.top = (hero.clientHeight - h) / 2 + "px";
}
window.addEventListener("resize", syncBranchHeroFrame);
window.addEventListener("orientationchange", () => setTimeout(syncBranchHeroFrame, 200));
document.querySelector(".branch-hero-img")?.addEventListener("load", syncBranchHeroFrame);
if (document.querySelector(".branch-hero-img")?.complete) syncBranchHeroFrame();

// ---------- تشغيل أولي ----------
initTheme();
renderCartCount();
renderBranchOptions();
setAboutUsTexts(getSiteLang());
renderRatingBadge();
renderReviewsBars();
renderReviewsList();
startReviewsSubscription();
syncBranchHeroFrame();
if (isRunningStandalone()) document.body.classList.add("is-standalone");
if (state.branchId && BRANCHES[state.branchId]) {
  document.getElementById("branchSelectScreen").style.display = "none";
  document.getElementById("siteWrap").style.display = "block";
  updateBranchBadge();
  startBranchSync();
  startBroadcastListener(state.branchId);
  setupPushForBranch(state.branchId);
  if (typeof startPresenceHeartbeat === "function") startPresenceHeartbeat(state.branchId);
}

// ============================================================
// الصفحة الرئيسية: العروض، آراء العملاء، الفوتر، وأزرار الهيدر
// كل البيانات هنا جاية من state / التقييمات الفعلية، مفيش أي بيانات ثابتة وهمية
// ============================================================
function homeEsc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function homePrefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function scrollToMenu() {
  const el = document.getElementById("menuAnchor");
  if (!el) return;
  const header = document.querySelector(".site-header");
  const y = el.getBoundingClientRect().top + window.pageYOffset - (header ? header.offsetHeight : 0) - 6;
  window.scrollTo({ top: Math.max(0, y), behavior: homePrefersReducedMotion() ? "auto" : "smooth" });
}

function renderHomeOffers() {
  const box = document.getElementById("homeOffers");
  const row = document.getElementById("homeOffersRow");
  if (!box || !row) return;
  const offers = (state.offers || []).slice(0, 8);
  if (!offers.length) {
    box.style.display = "none";
    row.innerHTML = "";
    return;
  }
  box.style.display = "";
  row.innerHTML = offers
    .map((p) => {
      const hasVariants = p.variantGroups && p.variantGroups.length > 0;
      const price = hasVariants ? `${t("priceFrom")} ${productBasePrice(p)} ${t("currency")}` : `${p.price} ${t("currency")}`;
      const available = isProductAvailable(p);
      return `<button type="button" class="home-offer-card tap-fx${available ? "" : " is-unavailable"}" data-home-offer="${homeEsc(p.id)}">
        <span class="home-offer-img"><img src="${homeEsc(p.image)}" alt="" loading="lazy" decoding="async" onerror="this.src='images/dialoglg.png'" /><span class="offer-badge">${t("offerBadge")}</span></span>
        <span class="home-offer-body">
          <strong>${homeEsc(itemDisplayName(p))}</strong>
          <span class="home-offer-desc">${homeEsc(p.description || "")}</span>
          <span class="home-offer-price">${homeEsc(price)}</span>
        </span>
      </button>`;
    })
    .join("");
  row.querySelectorAll("[data-home-offer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = state.offers.find((x) => String(x.id) === btn.dataset.homeOffer);
      if (!p) return;
      if (!isProductAvailable(p)) { showToast(t("productUnavailableToast"), "error"); return; }
      openProductModal(p.id, btn, true);
    });
  });
}

function renderHomeReviews() {
  const box = document.getElementById("homeReviews");
  const row = document.getElementById("homeReviewsRow");
  if (!box || !row) return;
  let list = [];
  try { list = getExtraReviews() || []; } catch (e) { list = []; }
  list = list
    .filter((r) => r && r.stars >= 4 && String(r.text || "").trim())
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 6);
  if (!list.length) {
    box.style.display = "none";
    row.innerHTML = "";
    return;
  }
  box.style.display = "";
  const lang = typeof getSiteLang === "function" ? getSiteLang() : "ar";
  row.innerHTML = list
    .map((r) => `<figure class="home-review">
        <div class="home-review-stars" aria-label="${r.stars}/5">${"★".repeat(r.stars)}${"☆".repeat(Math.max(0, 5 - r.stars))}</div>
        <blockquote>${homeEsc(r.text)}</blockquote>
        <figcaption>${homeEsc(r.name || "")}${r.createdAt ? ` <span>· ${homeEsc(formatReviewTimeFromCreatedAt(r.createdAt, lang))}</span>` : ""}</figcaption>
      </figure>`)
    .join("");
}

function renderHomeFooter() {
  const b = state.branchId && typeof BRANCHES !== "undefined" ? BRANCHES[state.branchId] : null;
  const n = document.getElementById("footerBranchName");
  const l = document.getElementById("footerBranchLoc");
  if (n) n.textContent = b ? branchName(b) : "";
  if (l) l.textContent = b ? branchLocation(b) : "";
}

function renderHomeSections() {
  renderHomeOffers();
  renderHomeReviews();
  renderHomeFooter();
}

(function initHomeUi() {
  const click = (id, fn) => document.getElementById(id)?.addEventListener("click", fn);
  click("branchBadge", () => goToBranchSelect());
  click("orderNowBtn", scrollToMenu);
  click("heroOrderBtn", scrollToMenu);
  click("footerMenuLink", scrollToMenu);
  click("heroReviewsBtn", () => document.getElementById("browseReviewsBtn")?.click());
  click("homeReviewsAllBtn", () => document.getElementById("browseReviewsBtn")?.click());
  click("footerAboutLink", () => document.getElementById("browseAboutBtn")?.click());
  click("footerSupportLink", () => document.getElementById("headerSupportChatBtn")?.click());
  click("homeOffersAllBtn", () => {
    state.activeCategory = OFFERS_TAB_ID;
    renderCategories();
    renderProducts();
    scrollToMenu();
  });
  if ("IntersectionObserver" in window && !homePrefersReducedMotion()) {
    document.documentElement.classList.add("js-reveal");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    document.querySelectorAll(".home-hero .hero-copy, .home-hero .hero-media, .home-offers, .home-why .why-card, .home-reviews, .site-footer").forEach((el) => {
      el.classList.add("reveal");
      io.observe(el);
    });
  }
  const syncHeaderHeight = () => {
    const h = document.querySelector(".site-header");
    if (h && h.offsetHeight) document.documentElement.style.setProperty("--hdr-h", h.offsetHeight + "px");
  };
  window.addEventListener("resize", syncHeaderHeight, { passive: true });
  window.addEventListener("load", syncHeaderHeight);
  setTimeout(syncHeaderHeight, 300);
  new MutationObserver(syncHeaderHeight).observe(document.getElementById("siteWrap"), { attributes: true, attributeFilter: ["style"] });
  renderHomeSections();
})();
