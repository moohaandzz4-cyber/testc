// ============================================================
// إعدادات الموقع الديناميكية (بيتحكم فيها المالك من owner.html)
// ------------------------------------------------------------
// بيقرا من Firestore:
//   settings/site          -> اسم المكان، وضع الألوان، ثيم العروض، الجدولة
//   branchConfigs/{id}     -> الفروع المضافة/المعدلة/المخفية/المحذوفة
// وبيطبقها على الصفحة (index.html / mohand.html) فورًا.
// آخر نسخة بتتخزن في localStorage عشان تتطبق من غير أي وميض.
// ============================================================

const SITE_CFG_CACHE_KEY = "vitwar_site_cfg_v1";
const SITE_DEFAULT_NAME_AR = "سي رانشو";
const SITE_DEFAULT_NAME_EN = "C Rancho";

// ---------- ثيمات قسم العروض ----------
// c1/c2 = لونين التدرج، emoji = الأيقونة الأساسية، floaters = إيموجي بتطفو في البانر
const OFFER_THEMES = {
  default: {
    id: "default", ar: "الافتراضي", en: "Default", emoji: "🏷️", c1: "#0f9b4a", c2: "#b30d27",
    floaters: [], isDefault: true,
  },
  ramadan: {
    id: "ramadan", ar: "رمضان", en: "Ramadan", emoji: "🌙", c1: "#1b2a6b", c2: "#c28a12",
    floaters: ["🌙", "⭐", "🏮", "✨", "🕌", "⭐"],
    titleAr: "رمضان كريم", titleEn: "Ramadan Kareem",
    subAr: "عروض رمضانية مميزة تحلّي لمّتكم 🌙", subEn: "Special Ramadan offers to sweeten your gatherings",
  },
  eid_fitr: {
    id: "eid_fitr", ar: "عيد الفطر", en: "Eid al-Fitr", emoji: "🎉", c1: "#a21caf", c2: "#f59e0b",
    floaters: ["🎉", "🎈", "🍬", "🎁", "✨", "🎊"],
    titleAr: "عيد فطر سعيد", titleEn: "Eid Mubarak",
    subAr: "كل سنة وانتم طيبين — عروض العيد وصلت 🎉", subEn: "Happy Eid — the Eid offers are here",
  },
  eid_adha: {
    id: "eid_adha", ar: "عيد الأضحى", en: "Eid al-Adha", emoji: "🐑", c1: "#15803d", c2: "#a16207",
    floaters: ["🐑", "🕋", "🌙", "✨", "🤲", "⭐"],
    titleAr: "عيد أضحى مبارك", titleEn: "Eid al-Adha Mubarak",
    subAr: "عروض العيد الكبير على أحلى الأصناف 🐑", subEn: "Great Eid offers on our favorite treats",
  },
  christmas: {
    id: "christmas", ar: "الكريسماس", en: "Christmas", emoji: "🎄", c1: "#b91c1c", c2: "#166534",
    floaters: ["❄️", "🎄", "🎁", "⭐", "☃️", "❄️"],
    titleAr: "ميري كريسماس", titleEn: "Merry Christmas",
    subAr: "عروض الكريسماس بطعم الدفا 🎄", subEn: "Christmas offers with a warm, sweet touch",
  },
  new_year: {
    id: "new_year", ar: "رأس السنة", en: "New Year", emoji: "🎆", c1: "#1f2937", c2: "#d4a017",
    floaters: ["🎆", "🥂", "✨", "🎊", "🎇", "⭐"],
    titleAr: "سنة جديدة سعيدة", titleEn: "Happy New Year",
    subAr: "ابدأ السنة بحلاوة وعروض مميزة 🎆", subEn: "Start the year sweet with special offers",
  },
  valentine: {
    id: "valentine", ar: "عيد الحب", en: "Valentine's Day", emoji: "❤️", c1: "#e11d48", c2: "#fb7185",
    floaters: ["❤️", "💕", "🌹", "💘", "💖", "💝"],
    titleAr: "عيد الحب", titleEn: "Valentine's Day",
    subAr: "عروض مخصوصة لمن تحب ❤️", subEn: "Special offers for the one you love",
  },
  mothers_day: {
    id: "mothers_day", ar: "عيد الأم", en: "Mother's Day", emoji: "🌷", c1: "#db2777", c2: "#f97316",
    floaters: ["🌷", "💐", "🌸", "💝", "🌹", "✨"],
    titleAr: "عيد الأم", titleEn: "Mother's Day",
    subAr: "هدية حلوة لأحلى أم 🌷", subEn: "A sweet gift for the best mom",
  },
  white_friday: {
    id: "white_friday", ar: "الجمعة البيضاء", en: "White Friday", emoji: "🏷️", c1: "#111827", c2: "#dc2626",
    floaters: ["🏷️", "🔥", "💥", "🛍️", "⚡", "💸"],
    titleAr: "الجمعة البيضاء", titleEn: "White Friday",
    subAr: "أقوى الخصومات لفترة محدودة 🔥", subEn: "The biggest discounts for a limited time",
  },
  back_to_school: {
    id: "back_to_school", ar: "العودة للمدارس", en: "Back to School", emoji: "🎒", c1: "#2563eb", c2: "#f59e0b",
    floaters: ["🎒", "✏️", "📚", "🍎", "📏", "⭐"],
    titleAr: "العودة للمدارس", titleEn: "Back to School",
    subAr: "وجبات حلوة تفرّح الشطّار 🎒", subEn: "Sweet treats for school days",
  },
  halloween: {
    id: "halloween", ar: "الهالوين", en: "Halloween", emoji: "🎃", c1: "#ea580c", c2: "#5b21b6",
    floaters: ["🎃", "👻", "🦇", "🕸️", "🍬", "🌙"],
    titleAr: "ليلة الهالوين", titleEn: "Happy Halloween",
    subAr: "عروض مرعبة... في الحلاوة 🎃", subEn: "Spooky offers, sweet surprises",
  },
  national_day: {
    id: "national_day", ar: "اليوم الوطني", en: "National Day", emoji: "🇪🇬", c1: "#ce1126", c2: "#111111",
    floaters: ["🇪🇬", "⭐", "🦅", "✨", "🎉", "🇪🇬"],
    titleAr: "كل سنة ومصر بخير", titleEn: "Happy National Day",
    subAr: "عروض الاحتفال بالوطن 🇪🇬", subEn: "Offers to celebrate our country",
  },
  summer: {
    id: "summer", ar: "الصيف", en: "Summer", emoji: "☀️", c1: "#0891b2", c2: "#f59e0b",
    floaters: ["☀️", "🌴", "🍉", "🍦", "😎", "🌊"],
    titleAr: "عروض الصيف", titleEn: "Summer Offers",
    subAr: "انتعاش وحلاوة في عز الحر ☀️", subEn: "Cool, sweet and refreshing summer deals",
  },
  winter: {
    id: "winter", ar: "الشتاء", en: "Winter", emoji: "❄️", c1: "#0c4a6e", c2: "#38bdf8",
    floaters: ["❄️", "☕", "🧣", "⛄", "🔥", "❄️"],
    titleAr: "عروض الشتاء", titleEn: "Winter Offers",
    subAr: "دفا وحلاوة في الجو البارد ☕", subEn: "Warm, cozy treats for cold days",
  },
  sham_nessim: {
    id: "sham_nessim", ar: "شم النسيم", en: "Sham El-Nessim", emoji: "🌸", c1: "#16a34a", c2: "#ec4899",
    floaters: ["🌸", "🥚", "🌿", "🦋", "🌼", "☀️"],
    titleAr: "شم النسيم", titleEn: "Sham El-Nessim",
    subAr: "ربيع وحلاوة وعروض مفرحة 🌸", subEn: "Spring, sweetness and joyful offers",
  },
  custom: {
    id: "custom", ar: "ثيم مخصص", en: "Custom", emoji: "🎨", c1: "#7c3aed", c2: "#ec4899",
    floaters: ["🎨", "✨", "⭐", "🎉"],
    titleAr: "عروض خاصة", titleEn: "Special Offers",
    subAr: "", subEn: "",
  },
};

// ---------- قرار الأوردر (قبول/رفض/قبول تلقائي) ----------
function autoAcceptSeconds() {
  const n = Number(SiteConfig.site && SiteConfig.site.autoAcceptSeconds);
  return isNaN(n) || SiteConfig.site.autoAcceptSeconds === undefined || SiteConfig.site.autoAcceptSeconds === "" ? 60 : Math.max(0, n);
}
// accepted / rejected / pending — الأوردرات القديمة (من غير decision) بتتعامل كمقبولة
function orderDecision(o) {
  if (!o || !o.decision) return "accepted";
  if (o.decision === "pending") {
    const deadline = (o.createdAt || 0) + autoAcceptSeconds() * 1000;
    return Date.now() >= deadline ? "accepted" : "pending";
  }
  return o.decision;
}

// ---------- أدوات الشات (ترتيب + وقت + فاصل اليوم) ----------
function sortChatMsgs(msgs) {
  return (msgs || [])
    .map((m, i) => ({ m, i }))
    .sort((a, b) => (a.m.createdAt || 0) - (b.m.createdAt || 0) || a.i - b.i)
    .map((x) => x.m);
}
function chatTimeLabel(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  } catch (e) { return ""; }
}
function chatDayLabel(ts) {
  if (!ts) return "";
  try {
    const d = new Date(ts);
    const key = (x) => x.getFullYear() + "-" + x.getMonth() + "-" + x.getDate();
    const now = new Date();
    const yest = new Date(now.getTime() - 86400000);
    const en = typeof getSiteLang === "function" && getSiteLang() === "en";
    if (key(d) === key(now)) return en ? "Today" : "النهاردة";
    if (key(d) === key(yest)) return en ? "Yesterday" : "امبارح";
    return d.toLocaleDateString(en ? "en-GB" : "ar-EG", { day: "numeric", month: "long" });
  } catch (e) { return ""; }
}

// ---------- حالة الإعدادات ----------
const SiteConfig = {
  site: {},
  branchDocs: {},
  cafes: [],
  orderMethods: { list: [], sounds: {} },
  quick: { sections: [] },
  baseBranches: null,
  ready: false,
  readyCbs: [],
  appliedAr: "",
  appliedEn: "",
  nameObserver: null,
  noName: !!window.SITE_CONFIG_NO_NAME,
  noTheme: !!window.SITE_CONFIG_NO_THEME,
};

function whenSiteConfigReady(cb) {
  if (SiteConfig.ready) cb();
  else SiteConfig.readyCbs.push(cb);
}
function markSiteConfigReady() {
  if (SiteConfig.ready) return;
  SiteConfig.ready = true;
  const cbs = SiteConfig.readyCbs.splice(0);
  cbs.forEach((cb) => { try { cb(); } catch (e) { console.error(e); } });
}

// ---------- الفروع ----------
function normalizeWhatsapp(raw) {
  let n = String(raw || "").replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2);
  if (n.length === 11 && n.startsWith("0")) n = "2" + n; // رقم مصري 01xxxxxxxxx
  return n;
}
function buildMapEmbed(b) {
  const link = String(b.mapLink || "").trim();
  if (/google\.[^/]+\/maps\/embed/.test(link)) return link;
  const m =
    link.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
    link.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/) ||
    link.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (m) return "https://www.google.com/maps?q=" + m[1] + "," + m[2] + "&output=embed";
  const q = b.locationEn || b.location || b.nameEn || b.name || "";
  return "https://www.google.com/maps?q=" + encodeURIComponent(q) + "&output=embed";
}
const REMOVED_BRANCH_IDS = ["1"]; // فرع التجمع الأول اتشال نهائياً
function syncChangeBranchBtn() {
  const btn = document.getElementById("browseChangeBranchBtn");
  if (btn) btn.style.display = visibleBranches().length <= 1 ? "none" : "";
}
function applyBranches() {
  if (typeof BRANCHES === "undefined") return;
  if (!SiteConfig.baseBranches) SiteConfig.baseBranches = JSON.parse(JSON.stringify(BRANCHES));
  Object.keys(BRANCHES).forEach((k) => delete BRANCHES[k]);
  const merged = {};
  Object.keys(SiteConfig.baseBranches).forEach((k) => { merged[k] = Object.assign({}, SiteConfig.baseBranches[k]); });
  Object.keys(SiteConfig.branchDocs).forEach((id) => {
    const d = SiteConfig.branchDocs[id] || {};
    if (d.removed) { delete merged[id]; return; }
    const b = Object.assign({}, merged[id] || {}, d, { id: id });
    if (!b.authEmail) b.authEmail = "vitwar" + id + "@mohand.local";
    if (!b.adminUser) b.adminUser = "vitwar" + id;
    if (d.whatsapp) b.whatsapp = normalizeWhatsapp(d.whatsapp);
    if (d.mapLink !== undefined || !b.locationMapUrl) b.locationMapUrl = buildMapEmbed(b);
    merged[id] = b;
  });
  REMOVED_BRANCH_IDS.forEach((id) => { delete merged[id]; });
  Object.keys(merged)
    .sort((a, b) => {
      const oa = merged[a].order != null ? merged[a].order : Number(a) || 0;
      const ob = merged[b].order != null ? merged[b].order : Number(b) || 0;
      return oa - ob;
    })
    .forEach((k) => { BRANCHES[k] = merged[k]; });
  syncChangeBranchBtn();
}
// الفروع الظاهرة للعملاء (من غير المخفية)
function visibleBranches() {
  return Object.values(BRANCHES).filter((b) => !b.hidden);
}

// ---------- اسم المكان ----------
function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function nameReplacer() {
  const newAr = (SiteConfig.site.siteNameAr || "").trim() || SITE_DEFAULT_NAME_AR;
  const newEn = (SiteConfig.site.siteNameEn || "").trim() || SITE_DEFAULT_NAME_EN;
  const arList = ["ڤيتوار", "فيتوار"];
  const enList = ["Vitwar"];
  if (SiteConfig.appliedAr && arList.indexOf(SiteConfig.appliedAr) === -1) arList.push(SiteConfig.appliedAr);
  if (SiteConfig.appliedEn && enList.indexOf(SiteConfig.appliedEn) === -1) enList.push(SiteConfig.appliedEn);
  const arRe = new RegExp(arList.map(escRe).join("|"), "g");
  const enRe = new RegExp(enList.map(escRe).join("|"), "g");
  return { newAr, newEn, fn: (str) => str.replace(arRe, newAr).replace(enRe, newEn) };
}
function applySiteName() {
  if (SiteConfig.noName || !document.body) return;
  const r = nameReplacer();
  const isDefault = r.newAr === SITE_DEFAULT_NAME_AR && r.newEn === SITE_DEFAULT_NAME_EN && !SiteConfig.appliedAr && !SiteConfig.appliedEn;
  if (isDefault) return;
  if (SiteConfig.nameObserver) SiteConfig.nameObserver.disconnect();
  try {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentNode && n.parentNode.nodeName;
        if (p === "SCRIPT" || p === "STYLE" || p === "TEXTAREA") return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => {
      const v = n.nodeValue;
      if (!v) return;
      const nv = r.fn(v);
      if (nv !== v) n.nodeValue = nv;
    });
    if (document.title) document.title = r.fn(document.title);
    document
      .querySelectorAll('meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"],meta[name="apple-mobile-web-app-title"]')
      .forEach((m) => { const c = m.getAttribute("content"); if (c) m.setAttribute("content", r.fn(c)); });
    document.querySelectorAll("[alt],[title],[placeholder]").forEach((el) => {
      ["alt", "title", "placeholder"].forEach((a) => {
        const v = el.getAttribute(a);
        if (v) { const nv = r.fn(v); if (nv !== v) el.setAttribute(a, nv); }
      });
    });
  } catch (e) { console.error(e); }
  SiteConfig.appliedAr = r.newAr;
  SiteConfig.appliedEn = r.newEn;
  watchNameChanges();
}
let nameTimer = null;
function watchNameChanges() {
  if (SiteConfig.noName || !window.MutationObserver) return;
  if (!SiteConfig.nameObserver) {
    SiteConfig.nameObserver = new MutationObserver(() => {
      clearTimeout(nameTimer);
      nameTimer = setTimeout(applySiteName, 120);
    });
  }
  SiteConfig.nameObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}

// ---------- وضع الألوان (dark/light) ----------
// لو المالك ثبّت الوضع (dark أو light) بيتطبق على كل الزوار وبيختفي زرار التبديل
function forcedSiteTheme() {
  if (SiteConfig.noTheme) return null;
  const m = SiteConfig.site && SiteConfig.site.colorMode;
  return m === "dark" || m === "light" ? m : null;
}
function applyColorMode() {
  if (SiteConfig.noTheme) return;
  const forced = forcedSiteTheme();
  document.documentElement.classList.toggle("forced-theme", !!forced);
  if (!forced) return;
  document.documentElement.setAttribute("data-theme", forced);
  if (document.body) document.body.setAttribute("data-theme", forced);
  if (typeof window.applyTheme === "function") window.applyTheme(forced, false);
}

// ---------- ثيم العروض ----------
function cairoToday() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch (e) {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
}
function hijriToday(offsetDays) {
  try {
    const d = new Date(Date.now() + (Number(offsetDays) || 0) * 86400000);
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      timeZone: "Africa/Cairo", day: "numeric", month: "numeric", year: "numeric",
    }).formatToParts(d);
    const get = (t) => Number((parts.find((p) => p.type === t) || {}).value);
    return { m: get("month"), d: get("day") };
  } catch (e) { return null; }
}
function scheduleMatches(e, today, hij) {
  if (!e || e.enabled === false) return false;
  if (e.type === "hijri") {
    if (!hij) return false;
    return hij.m === Number(e.hMonth) && hij.d >= Number(e.hFrom) && hij.d <= Number(e.hTo);
  }
  if (!e.from || !e.to) return false;
  if (!e.yearly) return today >= e.from && today <= e.to;
  const md = today.slice(5), f = e.from.slice(5), t = e.to.slice(5);
  return f <= t ? md >= f && md <= t : md >= f || md <= t;
}
function resolveOffersThemeId(cfg) {
  cfg = cfg || SiteConfig.site || {};
  try {
    const pv = new URLSearchParams(location.search).get("previewOffersTheme");
    if (pv && OFFER_THEMES[pv]) return pv;
  } catch (e) {}
  if (cfg.offersAuto && Array.isArray(cfg.schedule)) {
    const today = cairoToday();
    const hij = hijriToday(cfg.hijriOffset);
    const hit = cfg.schedule.find((e) => OFFER_THEMES[e.theme] && scheduleMatches(e, today, hij));
    if (hit) return hit.theme;
  }
  return OFFER_THEMES[cfg.offersTheme] ? cfg.offersTheme : "default";
}
function getOfferTheme(id, cfg) {
  cfg = cfg || SiteConfig.site || {};
  const base = OFFER_THEMES[id] || OFFER_THEMES.default;
  if (id !== "custom") return base;
  const c = cfg.customTheme || {};
  return Object.assign({}, base, {
    c1: c.c1 || base.c1, c2: c.c2 || base.c2, emoji: c.emoji || base.emoji,
    floaters: (c.floaters ? Array.from(String(c.floaters).replace(/\s+/g, "")) : base.floaters).slice(0, 8),
    titleAr: c.titleAr || base.titleAr, titleEn: c.titleEn || c.titleAr || base.titleEn,
    subAr: c.subAr != null ? c.subAr : base.subAr, subEn: c.subEn != null ? c.subEn : c.subAr || base.subEn,
  });
}
function offersPatternUrl(theme) {
  const f = (theme.floaters && theme.floaters.length ? theme.floaters : [theme.emoji]).slice(0, 3);
  const pos = [[18, 34], [78, 74], [40, 112]];
  const txt = f.map((e, i) => `<text x='${pos[i][0]}' y='${pos[i][1]}' font-size='26'>${e}</text>`).join("");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='130' height='130'>${txt}</svg>`;
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}
// بيطبق متغيرات الثيم على عنصر (الصفحة كلها أو معاينة داخل owner.html)
function setOffersThemeVars(el, theme) {
  const props = ["--of-c1", "--of-c2", "--of-emoji", "--of-pattern"];
  if (!theme || theme.isDefault) {
    props.forEach((p) => el.style.removeProperty(p));
    el.removeAttribute("data-offers-theme");
    return;
  }
  el.style.setProperty("--of-c1", theme.c1);
  el.style.setProperty("--of-c2", theme.c2);
  el.style.setProperty("--of-emoji", JSON.stringify(theme.emoji));
  el.style.setProperty("--of-pattern", offersPatternUrl(theme));
  el.setAttribute("data-offers-theme", theme.id);
}
function offersBannerHtml(theme) {
  theme = theme || getOfferTheme(resolveOffersThemeId());
  if (!theme || theme.isDefault) return "";
  const en = typeof getSiteLang === "function" && getSiteLang() === "en";
  const title = (en ? theme.titleEn : theme.titleAr) || "";
  const sub = (en ? theme.subEn : theme.subAr) || "";
  const fl = (theme.floaters || [])
    .map((e, i) => `<span class="of-float" style="--i:${i};--x:${(i * 17 + 7) % 92}%;--d:${(i % 4) * 0.9}s;--s:${0.9 + (i % 3) * 0.25}rem">${e}</span>`)
    .join("");
  return `<div class="offers-banner" aria-hidden="false">
    <div class="of-floaters" aria-hidden="true">${fl}</div>
    <div class="of-banner-emoji" aria-hidden="true">${theme.emoji}</div>
    <div class="of-banner-text"><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ""}</div>
  </div>`;
}
function applyOffersTheme() {
  if (SiteConfig.noTheme) return;
  const id = resolveOffersThemeId();
  const theme = getOfferTheme(id);
  SiteConfig.currentOffersTheme = theme;
  setOffersThemeVars(document.documentElement, theme);
}

// ---------- طرق الدفع ----------
const DEFAULT_PAY_METHODS = [
  { id: "cash", name: "كاش", nameEn: "Cash", caption: "", captionEn: "", icon: "images/icons/emoji-cash.gif", link: "", enabled: true, order: 1, builtin: true },
  { id: "instapay", name: "انستاباي", nameEn: "InstaPay", caption: "", captionEn: "", icon: "images/icons/emoji-instapay.gif", link: "https://ipn.eg/S/sherifsamysaeed/instapay/9zEWGz", enabled: true, order: 2, builtin: true },
];
function mergePayMethods(docs) {
  docs = docs || {};
  const map = {};
  DEFAULT_PAY_METHODS.forEach((m) => { map[m.id] = Object.assign({}, m); });
  Object.keys(docs).forEach((id) => {
    const d = docs[id] || {};
    const base = map[id] || { id: id, icon: "images/icons/emoji-cash.gif", enabled: true, order: 100 };
    const m = Object.assign({}, base, d, { id: id });
    if (!d.icon) m.icon = base.icon;
    m.builtin = !!map[id];
    map[id] = m;
  });
  return Object.values(map).sort((a, b) => (a.order || 0) - (b.order || 0));
}
// الطرق الظاهرة للعميل (من غير المعطلة/المحذوفة)
function getPaymentMethods() {
  return mergePayMethods(SiteConfig.payDocs).filter((m) => m.enabled !== false && !m.removed && m.name);
}
async function loadPaymentDocs() {
  if (typeof firebaseReady === "undefined" || !firebaseReady || !db) { SiteConfig.payLoaded = true; return; }
  try {
    const qs = await db.collection("paymentMethods").get();
    const docs = {};
    qs.forEach((d) => { docs[d.id] = d.data(); });
    SiteConfig.payDocs = docs;
  } catch (e) { console.error("paymentMethods:", e); }
  SiteConfig.payLoaded = true;
}

// ---------- الكافيهات (اسم فقط) ----------
// settings/cafes = { list: [{ id, name, nameEn }] }
function getCafes() {
  const list = Array.isArray(SiteConfig.cafes) ? SiteConfig.cafes : [];
  return list.filter((c) => c && c.name && String(c.name).trim());
}

// ---------- طرق الطلب (كافيه / توصيل / استلام + اللي المالك بيضيفها) ----------
// settings/orderMethods = {
//   list:   [{ id, name, nameEn, fieldLabel, fieldLabelEn, enabled, iconV, soundV }]   <- الطرق المضافة
//   sounds: { cafe: { v }, delivery: { v }, pickup: { v } }                            <- صوت مخصص للطرق الأساسية (اختياري)
// }
// الملفات (صوت/أيقونة) متخزنة في siteAssets بمفاتيح: osound_<id> و oicon_<id> (من غير Firebase Storage)
const BUILTIN_ORDER_METHODS = [
  { id: "cafe", name: "كافيه", nameEn: "Café", builtin: true, sound: "sounds/cafe.mp3", emoji: "☕", gif: "images/icons/emoji-coffee.gif" },
  { id: "delivery", name: "توصيل", nameEn: "Delivery", builtin: true, sound: "sounds/delivery.mp3", emoji: "🛵", gif: "images/icons/emoji-scooter.gif" },
  { id: "pickup", name: "استلام", nameEn: "Pickup", builtin: true, sound: "sounds/pickup.mp3", emoji: "🏃", gif: "images/icons/emoji-runner.gif" },
];
function customOrderMethods() {
  const om = SiteConfig.orderMethods || {};
  return (Array.isArray(om.list) ? om.list : []).filter((m) => m && m.id && m.name);
}
// الطرق اللي بتظهر للعميل (الأساسية + المضافة المفعّلة)
function getOrderMethods() {
  return BUILTIN_ORDER_METHODS.concat(customOrderMethods().filter((m) => m.enabled !== false));
}
function orderMethodById(id) {
  return BUILTIN_ORDER_METHODS.find((m) => m.id === id) || customOrderMethods().find((m) => m.id === id) || null;
}
function orderMethodName(id, lang) {
  const m = orderMethodById(id);
  if (!m) return id;
  const en = (lang || (typeof getSiteLang === "function" ? getSiteLang() : "ar")) === "en";
  return en && m.nameEn ? m.nameEn : m.name;
}
// اسم الطريقة للأدمن / التليجرام (عربي + إيموجي)
function orderTypeLabelPlain(type) {
  const m = orderMethodById(type);
  if (!m) return type || "";
  return m.builtin ? m.name + " " + m.emoji : m.name + " 🧾";
}
// مصدر الصوت: الملف الافتراضي أو الملف اللي المالك رفعه (بيتقرا من siteAssets مرة وبيتخزن في الذاكرة)
SiteConfig._sndCache = {};
async function orderMethodSoundSrc(type) {
  const m = orderMethodById(type);
  const fallback = "sounds/pickup.mp3";
  if (!m) return fallback;
  const om = SiteConfig.orderMethods || {};
  const custom = m.builtin ? (om.sounds && om.sounds[type]) : m;
  const v = custom && custom.soundV ? custom.soundV : (custom && custom.v) || 0;
  if (!v) return m.builtin ? m.sound : fallback;
  const key = "osound_" + type, ck = key + ":" + v;
  if (SiteConfig._sndCache[ck]) return SiteConfig._sndCache[ck];
  try {
    const snap = await db.collection("siteAssets").doc(key).get();
    if (snap.exists && snap.data().data) { SiteConfig._sndCache[ck] = snap.data().data; return SiteConfig._sndCache[ck]; }
  } catch (e) { console.error("order sound:", e); }
  return m.builtin ? m.sound : fallback;
}
// تحميل مسبق لأصوات الطرق (لوحة الفرع) عشان الصوت يشتغل فورًا مع الأوردر
function prefetchOrderSounds() {
  try { getOrderMethods().forEach((m) => { orderMethodSoundSrc(m.id); }); } catch (e) {}
}

// ---------- الطلب السريع (قسم العشوائية) — settings/quickOrder ----------
// قسم = { id, name, nameEn, emoji, kind: "last" | "groups", hidden, groups: [ مجموعة ] }
// مجموعة = { id, random, count, addonCount, variantHint, autoCategory, autoText, sel: { [branchId]: { p: [productIds], a: [addonIds] } } }
//   - sel: المنتجات/الإضافات اللي المالك فتحها لكل فرع.
//   - لو مفيش منتجات مختارة للفرع: بيستخدم القاعدة التلقائية (autoCategory / autoText).
//   - في القواعد: | = بدائل، + = شرطين مع بعض.  مثال: "برجر+جبنة|burger+cheese"
function defaultQuickSections() {
  const g = (o) => Object.assign({ id: "g1", random: false, count: 1, addonCount: 0, variantHint: "", autoCategory: "", autoText: "", sel: {} }, o || {});
  return [
    { id: "qs_last", name: "طلب آخر أوردر", nameEn: "Reorder last order", emoji: "🔁", kind: "last", groups: [] },
    { id: "qs_top", name: "أكثر طلباً", nameEn: "Most ordered", emoji: "🔥", kind: "groups", groups: [g()] },
    { id: "qs_burger", name: "برجر", nameEn: "Burgers", emoji: "🍔", kind: "groups",
      groups: [g({ random: true, count: 1, autoCategory: "برجر|burger" })] },
    { id: "qs_crepe", name: "كريب", nameEn: "Crepes", emoji: "🌯", kind: "groups",
      groups: [g({ random: true, count: 1, autoCategory: "كريب|crepe" })] },
    { id: "qs_combo", name: "وجبة كاملة", nameEn: "Full meal", emoji: "🍟", kind: "groups",
      groups: [
        g({ id: "g1", random: true, count: 1, autoCategory: "برجر|burger" }),
        g({ id: "g2", random: true, count: 1, autoCategory: "بطاطس|fries" }),
      ] },
  ];
}
// الأقسام المعروضة: المحفوظة من owner.html، ولو لسه متحفظش حاجة الافتراضية
function getQuickSections() {
  const q = SiteConfig.quick || {};
  return q.saved && Array.isArray(q.sections) ? q.sections : defaultQuickSections();
}
// مطابقة نص بقاعدة: | بدائل، + شروط مع بعض (من غير حساسية لحالة الحروف)
function quickRuleMatch(text, rule) {
  const r = String(rule || "").trim();
  if (!r) return true;
  const tx = String(text || "").toLowerCase();
  return r.split("|").some((alt) => {
    const words = alt.split("+").map((w) => w.trim().toLowerCase()).filter(Boolean);
    return words.length > 0 && words.every((w) => tx.indexOf(w) !== -1);
  });
}

// ---------- واجهة الـ Hero (صورة / فيديو) ----------
// site.hero = { bgSource: default|url|file, bgUrl, frontType: image|video, frontSource: default|url|file, frontUrl, frontMime, v }
SiteConfig.heroAssets = {};
async function fetchHeroAsset(key, version) {
  const ck = key + ":" + version;
  if (SiteConfig.heroAssets[ck]) return SiteConfig.heroAssets[ck];
  try {
    const snap = await db.collection("siteAssets").doc(key).get();
    if (snap.exists) { SiteConfig.heroAssets[ck] = snap.data().data || ""; return SiteConfig.heroAssets[ck]; }
  } catch (e) { console.error("siteAssets:", e); }
  return "";
}
function setSrcIfChanged(el, src) {
  if (!el || !src) return;
  if (el.getAttribute("src") !== src) el.setAttribute("src", src);
}
async function applyHero() {
  const bg = document.querySelector(".branch-hero-bg");
  const fr0 = document.querySelector(".branch-hero-img");
  if (!bg || !fr0) return;
  const h = SiteConfig.site.hero || {};
  const ver = h.v || 0;
  const sync = () => { if (typeof syncBranchHeroFrame === "function") try { syncBranchHeroFrame(); } catch (e) {} };

  // الخلفية (صورة دايمًا)
  let bgSrc = "images/branch-hero-bg.jpg";
  if (h.bgSource === "url" && h.bgUrl) bgSrc = h.bgUrl;
  else if (h.bgSource === "file") bgSrc = (await fetchHeroAsset("hero_bg", ver)) || "images/branch-hero-bg.jpg";
  setSrcIfChanged(bg, bgSrc);

  // الواجهة: صورة أو فيديو — لو فيديو، الصورة مش بتتحمل خالص
  const wantVideo = h.frontType === "video";
  let frSrc = wantVideo ? "images/branch-hero.mp4" : "images/branch-hero.jpg";
  if (h.frontSource === "url" && h.frontUrl) frSrc = h.frontUrl;
  else if (h.frontSource === "file") frSrc = (await fetchHeroAsset("hero_front", ver)) || (wantVideo ? "" : "images/branch-hero.jpg");
  let fr = document.querySelector(".branch-hero-img");
  const isVideo = fr.tagName === "VIDEO";
  if (wantVideo !== isVideo) {
    const nu = document.createElement(wantVideo ? "video" : "img");
    nu.className = "branch-hero-img";
    if (wantVideo) {
      nu.muted = true; nu.loop = true; nu.autoplay = true; nu.playsInline = true;
      nu.setAttribute("muted", ""); nu.setAttribute("playsinline", ""); nu.setAttribute("autoplay", "");
    } else nu.alt = "";
    fr.parentNode.replaceChild(nu, fr);
    fr = nu;
  }
  if (!fr.dataset.heroBound) {
    fr.dataset.heroBound = "1";
    fr.addEventListener(wantVideo ? "loadedmetadata" : "load", sync);
  }
  if (wantVideo && !fr.dataset.errBound) {
    fr.dataset.errBound = "1";
    // لو ملف الفيديو مش موجود: نرجع لصورة الواجهة
    fr.addEventListener("error", () => {
      const im = document.createElement("img");
      im.className = "branch-hero-img"; im.alt = "";
      im.addEventListener("load", sync);
      im.setAttribute("src", "images/branch-hero.jpg");
      if (fr.parentNode) fr.parentNode.replaceChild(im, fr);
    });
  }
  setSrcIfChanged(fr, frSrc);
  if (wantVideo) { try { const pr = fr.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
  sync();
}

// ---------- عننا: تواصل معنا + المالك ----------
function renderAboutExtras() {
  const a = Object.assign({}, SiteConfig.site.about || {}, { phone: "01061060662" });
  const tt = (k, fb) => (typeof t === "function" ? t(k) : fb);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rows = [];
  if (a.phone) rows.push(`<div class="about-extra-row">📞 ${tt("aboutPhone", "الهاتف")}: <a href="tel:${esc(String(a.phone).replace(/\s/g, ""))}">${esc(a.phone)}</a></div>`);
  if (a.whatsapp) rows.push(`<div class="about-extra-row">💬 ${tt("aboutWhatsapp", "واتساب")}: <a href="https://wa.me/${esc(normalizeWhatsapp(a.whatsapp))}" target="_blank" rel="noopener">${esc(a.whatsapp)}</a></div>`);
  if (a.email) rows.push(`<div class="about-extra-row">✉️ ${tt("aboutEmail", "الإيميل")}: <a href="mailto:${esc(a.email)}">${esc(a.email)}</a></div>`);
  let html = "";
  if (rows.length) html += `<div class="about-extra-card"><h4>${tt("aboutContactTitle", "📞 تواصل معنا")}</h4>${rows.join("")}</div>`;
  if (a.ownerName || a.ownerPhone) {
    html += `<div class="about-extra-card"><h4>${tt("aboutOwnerTitle", "👤 المالك")}</h4>` +
      (a.ownerName ? `<div class="about-extra-row">${esc(a.ownerName)}</div>` : "") +
      (a.ownerPhone ? `<div class="about-extra-row">📞 <a href="tel:${esc(String(a.ownerPhone).replace(/\s/g, ""))}">${esc(a.ownerPhone)}</a></div>` : "") +
      `</div>`;
  }
  ["aboutExtrasHero", "aboutExtrasModal"].forEach((id) => { const el = document.getElementById(id); if (el) el.innerHTML = html; });
}
function hookAboutRefresh() {
  if (SiteConfig._aboutHooked || typeof window.setAboutUsTexts !== "function") return;
  SiteConfig._aboutHooked = true;
  const orig = window.setAboutUsTexts;
  window.setAboutUsTexts = function () {
    const r = orig.apply(this, arguments);
    renderAboutExtras();
    return r;
  };
}

// ---------- تطبيق كل حاجة ----------
function applyAllSiteConfig() {
  applyBranches();
  applyColorMode();
  applyOffersTheme();
  applySiteName();
  if (document.getElementById("productsGrid")) {
    hookAboutRefresh();
    renderAboutExtras();
    applyHero();
  }
  refreshPageForConfig();
}
let lastBranchSig = "";
function refreshPageForConfig() {
  if (typeof document === "undefined") return;
  const sig = JSON.stringify(Object.values(BRANCHES).map((b) => [b.id, b.name, b.nameEn, b.location, b.locationEn, b.hidden, b.locationMapUrl, b.whatsapp]));
  const branchesChanged = sig !== lastBranchSig;
  lastBranchSig = sig;
  const isCustomerPage = !!document.getElementById("productsGrid");
  if (isCustomerPage) {
    if (branchesChanged) {
      if (typeof renderBranchOptions === "function") try { renderBranchOptions(); } catch (e) {}
      if (typeof updateBranchBadge === "function") try { updateBranchBadge(); } catch (e) {}
    }
    // لو الفرع اللي العميل فيه اتخفى أو اتحذف: نرجّعه لاختيار الفرع
    if (typeof state !== "undefined" && state.branchId) {
      const b = BRANCHES[state.branchId];
      const wrap = document.getElementById("siteWrap");
      const inside = wrap && wrap.style.display === "block";
      if (!b || b.hidden) {
        if (inside && typeof goToBranchSelect === "function") try { goToBranchSelect(); } catch (e) {}
      } else if (wrap && wrap.style.display !== "block" && typeof selectBranch === "function" && SiteConfig._autoEnter !== false) {
        // فرع محفوظ للعميل كان لسه مش متحمل (أول زيارة من غير كاش)
        SiteConfig._autoEnter = false;
        try { selectBranch(state.branchId); } catch (e) {}
      }
    }
    if (typeof renderProducts === "function" && typeof state !== "undefined" && state.branchId) try { renderProducts(); } catch (e) {}
  }
  if (typeof window.onSiteConfigApplied === "function") try { window.onSiteConfigApplied(); } catch (e) {}
}

// ---------- الكاش + الاشتراك في Firestore ----------
function saveSiteCache() {
  try {
    localStorage.setItem(SITE_CFG_CACHE_KEY, JSON.stringify({ site: SiteConfig.site, branchDocs: SiteConfig.branchDocs, cafes: SiteConfig.cafes, orderMethods: SiteConfig.orderMethods, quick: SiteConfig.quick }));
  } catch (e) {}
}
function loadSiteCache() {
  try {
    const raw = localStorage.getItem(SITE_CFG_CACHE_KEY);
    if (!raw) return false;
    const c = JSON.parse(raw);
    SiteConfig.site = c.site || {};
    SiteConfig.branchDocs = c.branchDocs || {};
    SiteConfig.cafes = Array.isArray(c.cafes) ? c.cafes : [];
    if (c.orderMethods && typeof c.orderMethods === "object") SiteConfig.orderMethods = c.orderMethods;
    if (c.quick && typeof c.quick === "object") SiteConfig.quick = c.quick;
    return true;
  } catch (e) { return false; }
}

function startSiteConfig() {
  const hadCache = loadSiteCache();
  if (typeof BRANCHES !== "undefined") applyBranches();
  applyColorMode();
  applyOffersTheme();
  if (hadCache) markSiteConfigReady();

  if (typeof firebaseReady !== "undefined" && firebaseReady && db) {
    let gotSite = false, gotBranches = false;
    const done = () => {
      if (gotSite && gotBranches) {
        saveSiteCache();
        applyAllSiteConfig();
        markSiteConfigReady();
      }
    };
    db.collection("settings").doc("site").onSnapshot(
      (snap) => { SiteConfig.site = snap.exists ? snap.data() : {}; gotSite = true; done(); },
      () => { gotSite = true; done(); }
    );
    db.collection("branchConfigs").onSnapshot(
      (qs) => {
        const docs = {};
        qs.forEach((d) => { docs[d.id] = d.data(); });
        SiteConfig.branchDocs = docs; gotBranches = true; done();
      },
      () => { gotBranches = true; done(); }
    );
    // قايمة الكافيهات (المالك بيديرها من owner.html) — settings/cafes
    db.collection("settings").doc("cafes").onSnapshot(
      (snap) => {
        const list = snap.exists && Array.isArray(snap.data().list) ? snap.data().list : [];
        SiteConfig.cafes = list;
        saveSiteCache();
        if (typeof window.onCafesChanged === "function") try { window.onCafesChanged(); } catch (e) {}
      },
      () => {}
    );
    // طرق الطلب (المالك بيضيفها من owner.html) — settings/orderMethods
    db.collection("settings").doc("orderMethods").onSnapshot(
      (snap) => {
        const d = snap.exists ? snap.data() : {};
        SiteConfig.orderMethods = { list: Array.isArray(d.list) ? d.list : [], sounds: d.sounds && typeof d.sounds === "object" ? d.sounds : {} };
        saveSiteCache();
        if (typeof window.onOrderMethodsChanged === "function") try { window.onOrderMethodsChanged(); } catch (e) {}
      },
      () => {}
    );
    // الطلب السريع (أقسام العشوائية) — settings/quickOrder
    db.collection("settings").doc("quickOrder").onSnapshot(
      (snap) => {
        const d = snap.exists ? snap.data() : {};
        SiteConfig.quick = { sections: Array.isArray(d.sections) ? d.sections : [], saved: snap.exists };
        saveSiteCache();
        if (typeof window.onQuickOrderChanged === "function") try { window.onQuickOrderChanged(); } catch (e) {}
      },
      () => {}
    );
    // أمان: لو الاتصال بطيء مانستناش أكتر من ثانيتين ونكمل بالكاش/الافتراضي
    setTimeout(markSiteConfigReady, 2500);
  } else {
    markSiteConfigReady();
  }
}

// بعد ما الـ DOM يجهز (علشان تطبيق الاسم محتاج body)
function bootSiteConfig() {
  startSiteConfig();
  const go = () => {
    applySiteName();
    if (document.getElementById("productsGrid")) { hookAboutRefresh(); renderAboutExtras(); applyHero(); }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go);
  else go();
  // لما تخلص i18n/تبديل اللغة، حدّث البانر
  window.addEventListener("load", go);
}
bootSiteConfig();
