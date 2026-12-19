/* C Rancho — الطلب السريع (Quick Order)
   زر عايم تحت على اليمين: مستطيل "طلب سريع" وبعد 3 ثواني بيتحول لدايرة فيها صورة (images/quick-order.png).
   بيفتح نافذة فيها الأقسام اللي المالك بيظبطها من owner.html (⚡ الطلب السريع) — settings/quickOrder.
   بيستخدم: state, openCartDrawer, saveCart, renderCartDrawer, renderCartCount, showToast, itemDisplayName (من صفحة العميل)
   و getQuickSections / quickRuleMatch (من site-config). */
(() => {
  "use strict";
  if (window.__vitwarQuickOrderReady) return;
  window.__vitwarQuickOrderReady = true;

  const TXT = {
    ar: {
      fab: "طلب سريع", fabEn: "Quick Order", title: "طلب سريع", sub: "اختار وهنجهزلك السلة في ثانية",
      close: "إغلاق", back: "رجوع", add: "إضافة للسلة", reroll: "🎲 غيّر الاختيار", total: "الإجمالي", cur: "ج.م",
      lastSub: "اطلب نفس آخر أوردر طلبته", lastNone: "مفيش أوردر سابق ليك في الفرع ده",
      randSub: "اختيار عشوائي ليك", allSub: "جاهزة بضغطة", none: "مش متاح دلوقتي",
      emptyList: "مفيش أقسام متاحة دلوقتي.", unavailable: "الأصناف دي مش متاحة حالياً", added: "اتضافت للسلة ✅",
      lastAdded: "اتضاف آخر أوردر للسلة ✅",
    },
    en: {
      fab: "طلب سريع", fabEn: "Quick Order", title: "Quick Order", sub: "Pick one and we'll fill your cart instantly",
      close: "Close", back: "Back", add: "Add to cart", reroll: "🎲 Shuffle", total: "Total", cur: "EGP",
      lastSub: "Order exactly what you got last time", lastNone: "No previous order at this branch",
      randSub: "A random pick for you", allSub: "Ready in one tap", none: "Not available right now",
      emptyList: "No quick options available right now.", unavailable: "These items are currently unavailable", added: "Added to cart ✅",
      lastAdded: "Last order added to cart ✅",
    },
  };
  const isEn = () => { try { return typeof getSiteLang === "function" && getSiteLang() === "en"; } catch (e) { return false; } };
  const L = () => (isEn() ? TXT.en : TXT.ar);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const secName = (s) => (isEn() && s.nameEn ? s.nameEn : s.name);

  // ---------- الاستعداد ----------
  function appReady() {
    try {
      return typeof state !== "undefined" && typeof openCartDrawer === "function" && typeof saveCart === "function" &&
        typeof renderCartDrawer === "function" && typeof isProductAvailable === "function" && typeof getQuickSections === "function";
    } catch (e) { return false; }
  }

  // ---------- أدوات الاختيار ----------
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const availableProducts = () => (state.products || []).filter(isProductAvailable);
  function catOf(p) { return (state.categories || []).find((c) => c.id === p.category) || null; }
  const catText = (p) => { const c = catOf(p); return c ? [c.name, c.nameEn].join(" ") : ""; };
  const prodText = (p) => [p.name, p.nameEn, p.description, catText(p)].join(" ");
  const newId = () => "ci_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function groupPool(g) {
    const sel = g.sel && g.sel[state.branchId];
    const all = availableProducts();
    if (sel && Array.isArray(sel.p) && sel.p.length) return all.filter((p) => sel.p.indexOf(p.id) !== -1);
    if (!g.autoCategory && !g.autoText) return [];
    return all.filter((p) => quickRuleMatch(catText(p), g.autoCategory) && quickRuleMatch(prodText(p), g.autoText));
  }
  function addonPool(p, g) {
    const sel = g.sel && g.sel[state.branchId];
    const ids = sel && Array.isArray(sel.a) ? sel.a : [];
    return (state.addons || []).filter((a) => a.available !== false && ids.indexOf(a.id) !== -1 && (p.addonIds || []).indexOf(a.id) !== -1);
  }

  // نفس حساب السعر بتاع نافذة المنتج: آخر مجموعة اختيارات بتحدد السعر + الإضافات
  function buildItem(p, addons, hint, qty) {
    let price = p.price;
    const variantLabels = (p.variantGroups || []).map((gp) => {
      let opt = hint ? gp.options.find((o) => quickRuleMatch(o.label, hint)) : null;
      opt = opt || gp.options[0];
      if (opt) price = opt.price;
      return { group: gp.label, option: opt ? opt.label : "" };
    });
    const noPriceLabels = (p.noPriceGroups || []).map((gp) => ({ group: gp.label, option: gp.options[0] ? gp.options[0].label : "" }));
    const addonLabels = addons.map((a) => ({ name: a.name, price: a.price }));
    const unit = price + addons.reduce((s, a) => s + a.price, 0);
    return { cartItemId: newId(), productId: p.id, name: itemDisplayName(p), image: p.image, qty: qty || 1, variantLabels, noPriceLabels, addonLabels, unitPrice: unit };
  }

  // ---------- آخر أوردر ----------
  function getLastOrder() {
    const bid = state.branchId;
    let best = null;
    (state.customerOrders || []).forEach((o) => {
      if (!o || !o.items || !o.items.length || o.decision === "rejected") return;
      if (o.branchId && o.branchId !== bid) return;
      if (!best || (o.createdAt || 0) > (best.createdAt || 0)) best = o;
    });
    if (best) return best;
    try {
      const raw = JSON.parse(localStorage.getItem("vitwar_last_order") || "null");
      if (raw && raw.branchId === bid && raw.items && raw.items.length) return { items: raw.items, createdAt: raw.at };
    } catch (e) {}
    return null;
  }
  function resolveLast() {
    const o = getLastOrder();
    if (!o) return [];
    const items = [];
    o.items.forEach((it) => {
      const p = availableProducts().find((x) => x.id === it.productId);
      if (!p) return;
      let price = p.price;
      (p.variantGroups || []).forEach((gp) => {
        const saved = (it.variantLabels || []).find((v) => v.group === gp.label);
        const opt = (saved && gp.options.find((o2) => o2.label === saved.option)) || gp.options[0];
        if (opt) price = opt.price;
      });
      const variantLabels = (p.variantGroups || []).map((gp) => {
        const saved = (it.variantLabels || []).find((v) => v.group === gp.label);
        const opt = (saved && gp.options.find((o2) => o2.label === saved.option)) || gp.options[0];
        return { group: gp.label, option: opt ? opt.label : "" };
      });
      const noPriceLabels = (p.noPriceGroups || []).map((gp) => {
        const saved = (it.noPriceLabels || []).find((v) => v.group === gp.label);
        const opt = (saved && gp.options.find((o2) => o2.label === saved.option)) || gp.options[0];
        return { group: gp.label, option: opt ? opt.label : "" };
      });
      const addons = [];
      (it.addonLabels || []).forEach((al) => {
        const a = (state.addons || []).find((x) => x.available !== false && x.name === al.name && (p.addonIds || []).indexOf(x.id) !== -1);
        if (a) addons.push({ name: a.name, price: a.price });
      });
      items.push({
        cartItemId: newId(), productId: p.id, name: itemDisplayName(p), image: p.image, qty: it.qty || 1,
        variantLabels, noPriceLabels, addonLabels: addons, unitPrice: price + addons.reduce((s, a) => s + a.price, 0),
      });
    });
    return items;
  }

  // ---------- تجهيز قسم ----------
  function canResolve(sec) {
    if (sec.kind === "last") return resolveLast().length > 0;
    return (sec.groups || []).some((g) => groupPool(g).length > 0);
  }
  function resolveSection(sec) {
    if (sec.kind === "last") return resolveLast();
    const items = [];
    const used = new Set();
    (sec.groups || []).forEach((g) => {
      const pool = groupPool(g).filter((p) => !used.has(p.id));
      if (!pool.length) return;
      const chosen = g.random ? shuffle(pool).slice(0, Math.max(1, Number(g.count) || 1)) : pool;
      chosen.forEach((p) => {
        used.add(p.id);
        const ap = addonPool(p, g);
        const addons = g.random ? shuffle(ap).slice(0, Math.max(0, Number(g.addonCount) || 0)) : ap;
        items.push(buildItem(p, addons, g.variantHint, 1));
      });
    });
    return items;
  }
  const hasRandom = (sec) => sec.kind !== "last" && (sec.groups || []).some((g) => g.random);

  function addToCart(items) {
    items.forEach((it) => state.cart.push(it));
    saveCart();
    renderCartDrawer();
    if (typeof renderCartCount === "function") renderCartCount();
  }

  // ---------- الواجهة ----------
  let root, fab, modal, sheetHead, sheetBody, sheetFoot, circleTimer = null, currentSec = null, currentItems = [];

  function build() {
    root = document.createElement("div");
    root.className = "vt-qo-root";
    root.id = "vtQoRoot";
    root.hidden = true;
    root.innerHTML = `
      <button class="vt-qo-fab" id="vtQoFab" type="button" aria-label="طلب سريع / Quick Order">
        <span class="vt-qo-text"><b>طلب سريع</b><small>Quick Order</small></span>
        <img class="vt-qo-img" src="images/quick-order.gif" alt="" draggable="false" onerror="this.onerror=null;this.src='images/quick-order.png'" />
      </button>`;
    document.body.appendChild(root);
    fab = root.querySelector("#vtQoFab");

    modal = document.createElement("div");
    modal.className = "vt-qo-modal";
    modal.id = "vtQoModal";
    modal.innerHTML = `
      <div class="vt-qo-overlay" data-qo="close"></div>
      <div class="vt-qo-sheet" role="dialog" aria-modal="true">
        <div class="vt-qo-head" id="vtQoHead"></div>
        <div class="vt-qo-body" id="vtQoBody"></div>
        <div class="vt-qo-foot" id="vtQoFoot" hidden></div>
      </div>`;
    document.body.appendChild(modal);
    sheetHead = modal.querySelector("#vtQoHead");
    sheetBody = modal.querySelector("#vtQoBody");
    sheetFoot = modal.querySelector("#vtQoFoot");

    fab.addEventListener("click", openModal);
    modal.addEventListener("click", onModalClick);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modal.classList.contains("open")) closeModal(); });
  }

  // الزر: مستطيل -> بعد 3 ثواني دايرة (مرة واحدة في كل تحميل للصفحة)
  let circleStarted = false;
  function startCircleTimer() {
    if (circleStarted) return;
    circleStarted = true;
    circleTimer = setTimeout(() => fab.classList.add("is-circle"), 3000);
  }
  function syncVisibility() {
    const wrap = document.getElementById("siteWrap");
    const inStore = !!(state.branchId && wrap && wrap.style.display !== "none" && getComputedStyle(wrap).display !== "none");
    if (root.hidden === inStore) {
      root.hidden = !inStore;
      if (inStore) startCircleTimer();
    }
  }

  function openModal() {
    renderMenu();
    modal.classList.add("open");
    document.documentElement.classList.add("no-scroll");
  }
  function closeModal() {
    modal.classList.remove("open");
    document.documentElement.classList.remove("no-scroll");
  }

  function headHtml(title, sub, back) {
    return `${back ? `<button class="vt-qo-icon-btn" data-qo="back" aria-label="${esc(L().back)}">➜</button>` : ""}
      <div class="vt-qo-title"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>
      <button class="vt-qo-icon-btn" data-qo="close" aria-label="${esc(L().close)}">✕</button>`;
  }

  function renderMenu() {
    currentSec = null; currentItems = [];
    // الأقسام اللي مفيهاش أصناف متاحة بتتخفى (عدا "آخر أوردر" عشان رسالته مفيدة)
    const secs = (getQuickSections() || []).filter((s) => s && !s.hidden && (s.kind === "last" || canResolve(s)));
    sheetHead.innerHTML = headHtml(L().title + " ⚡", L().sub, false);
    sheetFoot.hidden = true;
    if (!secs.length) { sheetBody.innerHTML = `<div class="vt-qo-empty">${esc(L().emptyList)}</div>`; return; }
    sheetBody.innerHTML = secs.map((s) => {
      const ok = canResolve(s);
      const sub = s.kind === "last" ? (ok ? L().lastSub : L().lastNone) : ok ? (hasRandom(s) ? L().randSub : L().allSub) : L().none;
      return `<button type="button" class="vt-qo-opt tap-fx ${ok ? "" : "is-off"}" data-qo="sec" data-id="${esc(s.id)}">
        <span class="vt-qo-opt-ico">${esc(s.emoji || "⚡")}</span>
        <span class="vt-qo-opt-txt"><b>${esc(secName(s))}</b><small>${esc(sub)}</small></span>
        <span class="vt-qo-chev">‹</span></button>`;
    }).join("");
  }

  function optionsText(it) {
    return [].concat(
      (it.variantLabels || []).map((v) => v.option),
      (it.noPriceLabels || []).map((v) => v.option),
      (it.addonLabels || []).map((a) => "+ " + a.name)
    ).filter(Boolean).join(" · ");
  }
  function renderPreview(sec, items) {
    currentSec = sec; currentItems = items;
    sheetHead.innerHTML = headHtml((sec.emoji || "") + " " + secName(sec), "", true);
    const total = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
    sheetBody.innerHTML = items.map((it, i) => `
      <div class="vt-qo-item" style="animation-delay:${Math.min(i, 8) * 50}ms">
        <img src="${esc(it.image)}" alt="" onerror="this.src='images/dialoglg.png'" />
        <div class="vt-qo-item-txt"><b>${esc(it.name)}${it.qty > 1 ? " × " + it.qty : ""}</b>${optionsText(it) ? `<small>${esc(optionsText(it))}</small>` : ""}</div>
        <span class="vt-qo-item-price">${it.unitPrice * it.qty} ${esc(L().cur)}</span>
      </div>`).join("");
    sheetFoot.hidden = false;
    sheetFoot.innerHTML = `
      <div class="vt-qo-total"><span>${esc(L().total)}</span><span>${total} ${esc(L().cur)}</span></div>
      ${hasRandom(sec) ? `<button type="button" class="vt-qo-reroll tap-fx" data-qo="reroll">${esc(L().reroll)}</button>` : ""}
      <button type="button" class="glass-btn tap-fx" data-qo="add">${esc(L().add)}</button>`;
  }

  function toast(msg, kind) { try { showToast(msg, kind || "success"); } catch (e) {} }

  function onModalClick(e) {
    const b = e.target.closest("[data-qo]"); if (!b) return;
    const act = b.dataset.qo;
    if (act === "close") { closeModal(); return; }
    if (act === "back") { renderMenu(); return; }
    if (act === "sec") {
      const sec = (getQuickSections() || []).find((s) => s.id === b.dataset.id); if (!sec) return;
      const items = resolveSection(sec);
      if (!items.length) { toast(sec.kind === "last" ? L().lastNone : L().unavailable, "error"); return; }
      // آخر أوردر: بيتضاف مباشرة وتتفتح السلة
      if (sec.kind === "last") { addToCart(items); closeModal(); toast(L().lastAdded); openCartDrawer(); return; }
      renderPreview(sec, items);
      return;
    }
    if (act === "reroll" && currentSec) {
      const items = resolveSection(currentSec);
      if (items.length) renderPreview(currentSec, items);
      return;
    }
    if (act === "add" && currentItems.length) {
      addToCart(currentItems);
      closeModal();
      toast(L().added);
      openCartDrawer();
    }
  }

  // ---------- تشغيل ----------
  function init() {
    if (document.getElementById("vtQoRoot")) return;
    build();
    syncVisibility();
    setInterval(syncVisibility, 1200);
    const prevQ = window.onQuickOrderChanged;
    window.onQuickOrderChanged = function () { if (typeof prevQ === "function") try { prevQ(); } catch (e) {} if (modal.classList.contains("open") && !currentSec) renderMenu(); };
  }
  function boot(attempt) {
    attempt = attempt || 0;
    if (appReady() && document.body) { init(); return; }
    if (attempt < 160) setTimeout(() => boot(attempt + 1), 125);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => boot(), { once: true });
  else boot();
})();
