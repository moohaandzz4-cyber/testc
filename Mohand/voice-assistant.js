/* C Rancho Voice Ordering — Arabic Egyptian speech input, catalog matching, native cart integration. */
(() => {
  "use strict";
  if (window.__vitwarVoiceAssistantReady) return;
  window.__vitwarVoiceAssistantReady = true;
  // زر "اطلب بصوتك" اتشال وحل محله "الطلب السريع" (Mohand/quick-order.js).
  // الملف ده لسه محتاجينه عشان تحسينات الثيم + أنيميشن "تم إرسال الأوردر". لو عايز ترجّع الزر: خليها true.
  const VOICE_UI_ENABLED = false;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const norm = (value) => String(value || "")
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/[.,،!?؟؛:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const numberWords = {
    "واحد": 1, "واحده": 1, "واحدة": 1, "اتنين": 2, "اثنين": 2,
    "تنين": 2, "تلاته": 3, "ثلاثه": 3, "ثلاثة": 3, "اربعه": 4,
    "اربعة": 4, "خمسه": 5, "خمسة": 5
  };

  function catalog() {
    if (typeof state === "undefined") return [];
    return [...(state.products || []), ...(state.offers || [])].filter(Boolean);
  }

  function getMatches(utterance) {
    const text = norm(utterance);
    const all = catalog();
    const exact = all.filter((p) => {
      const names = [p.name, p.nameEn].filter(Boolean).map(norm).filter((n) => n.length > 2);
      return names.some((name) => text.includes(name));
    });
    if (exact.length) return exact.sort((a, b) => norm(b.name).length - norm(a.name).length);

    const words = text.split(" ").filter((w) => w.length > 2 && !["عايز", "عاوزه", "محتاج", "هات", "من", "واحد", "واحده", "لو", "سمحت"].includes(w));
    let best = null, bestScore = 0;
    all.forEach((p) => {
      const nameWords = norm(p.name).split(" ").filter((w) => w.length > 2);
      if (!nameWords.length) return;
      const hits = nameWords.filter((w) => words.some((q) => q.includes(w) || w.includes(q))).length;
      const score = hits / nameWords.length;
      if (score > bestScore) { bestScore = score; best = p; }
    });
    return best && bestScore >= 0.65 ? [best] : [];
  }

  function quantityFor(utterance, product) {
    const text = norm(utterance);
    const name = norm(product.name);
    const at = name ? text.indexOf(name) : -1;
    const before = at >= 0 ? text.slice(Math.max(0, at - 24), at) : text;
    const match = before.match(/(?:عدد|كميه)?\s*(\d+|واحده?|واحدة|اتنين|اثنين|تنين|تلاته|ثلاثه|ثلاثة|اربعه|اربعة|خمسه|خمسة)\s*(?:من)?\s*$/);
    if (!match) return 1;
    return Math.max(1, Math.min(20, Number(match[1]) || numberWords[match[1]] || 1));
  }

  function addProduct(product, qty) {
    if (!product || typeof state === "undefined") return false;
    if (typeof isProductAvailable === "function" && !isProductAvailable(product)) return false;
    if (typeof product.stock === "number") {
      const alreadyInCart = (state.cart || []).filter((item) => String(item.productId) === String(product.id))
        .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
      if (alreadyInCart + qty > product.stock) return false;
    }
    const isOffer = (state.offers || []).some((p) => String(p.id) === String(product.id));
    state.modalProduct = product;
    state.modalIsOffer = isOffer;
    state.modalSelection = { variants: {}, noPriceVariants: {}, addons: {}, qty: 1 };
    (product.variantGroups || []).forEach((group) => {
      if (group.options && group.options.length) state.modalSelection.variants[group.id] = group.options[0].id;
    });
    (product.noPriceGroups || []).forEach((group) => {
      if (group.options && group.options.length) state.modalSelection.noPriceVariants[group.id] = group.options[0].id;
    });
    const price = typeof computeModalUnitPrice === "function"
      ? computeModalUnitPrice().unit
      : Number(product.price || 0);
    const variantLabels = (product.variantGroups || []).map((group) => {
      const option = (group.options || []).find((o) => o.id === state.modalSelection.variants[group.id]);
      return { group: group.label, option: option ? option.label : "" };
    });
    const noPriceLabels = (product.noPriceGroups || []).map((group) => {
      const option = (group.options || []).find((o) => o.id === state.modalSelection.noPriceVariants[group.id]);
      return { group: group.label, option: option ? option.label : "" };
    });
    state.cart.push({
      cartItemId: "ci_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      productId: product.id,
      name: typeof itemDisplayName === "function" ? itemDisplayName(product) : product.name,
      image: product.image || "images/dialoglg.png",
      qty,
      unitPrice: price,
      variantLabels,
      noPriceLabels,
      addonLabels: []
    });
    if (typeof saveCart === "function") saveCart();
    if (typeof renderCartDrawer === "function") renderCartDrawer();
    if (typeof renderCartCount === "function") renderCartCount();
    return true;
  }

  function speak(text) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    try {
      window.speechSynthesis.cancel();
      const msg = new SpeechSynthesisUtterance(text);
      msg.lang = "ar-EG";
      msg.rate = 1.03;
      const voices = window.speechSynthesis.getVoices();
      const ar = voices.find((v) => /^ar(-|_)/i.test(v.lang));
      if (ar) msg.voice = ar;
      window.speechSynthesis.speak(msg);
    } catch (_) {}
  }

  function showOrderSentModal(order, onDone) {
    let host = document.getElementById("vtOrderSentHost");
    if (!host) {
      host = document.createElement("div");
      host.id = "vtOrderSentHost";
      host.className = "vt-order-sent-host";
      host.innerHTML = `
        <div class="vt-order-sent-overlay"></div>
        <div class="vt-order-sent-box" role="status" aria-live="polite">
          <img class="vt-order-sent-gif" src="images/order-sent.gif" alt="" />
          <div class="vt-order-sent-title">تم إرسال الأوردر<span class="vt-order-sent-dots">.</span></div>
        </div>`;
      document.body.appendChild(host);
    }
    const dots = host.querySelector(".vt-order-sent-dots");
    const gif = host.querySelector(".vt-order-sent-gif");
    if (gif) {
      gif.onerror = function () { this.onerror = null; this.src = "images/icons/wait.gif"; };
      gif.src = "images/order-sent.gif"; // استبدل الملف ده بالـ GIF بتاعك وقت ما تجهزه.
    }
    let step = 0;
    const frames = [".", "..", "..."];
    if (host._dotsTimer) clearInterval(host._dotsTimer);
    if (host._closeTimer) clearTimeout(host._closeTimer);
    if (dots) dots.textContent = frames[0];
    host._dotsTimer = setInterval(() => {
      step = (step + 1) % frames.length;
      if (dots) dots.textContent = frames[step];
    }, 220);
    host.classList.add("open");
    document.documentElement.classList.add("no-scroll");
    host._closeTimer = setTimeout(() => {
      clearInterval(host._dotsTimer);
      host.classList.remove("open");
      document.documentElement.classList.remove("no-scroll");
      if (typeof onDone === "function") onDone();
    }, 2200);
  }

  function patchAppFunctions() {
    if (window.__vitwarVoicePatchesApplied) return;
    if (typeof window.applyTheme !== "function" || typeof window.showOrderWaitModal !== "function") return;
    const originalApplyTheme = window.applyTheme.bind(window);
    window.applyTheme = function (theme, animate) {
      const root = document.documentElement;
      if (animate) root.classList.add("vt-theme-transition");
      originalApplyTheme(theme, false); // يمنع الـ forced reflow اللي كان بيعمل تهنيج.
      const pill = document.getElementById("browseThemeToggle");
      if (pill) {
        pill.classList.remove("flip");
        if (animate) requestAnimationFrame(() => pill.classList.add("flip"));
      }
      if (animate) {
        clearTimeout(root._vtThemeTimer);
        root._vtThemeTimer = setTimeout(() => {
          root.classList.remove("vt-theme-transition");
          if (pill) pill.classList.remove("flip");
        }, 240);
      }
    };
    const originalWait = window.showOrderWaitModal.bind(window);
    window.showOrderWaitModal = function (order, onAccepted) {
      showOrderSentModal(order, () => originalWait(order, onAccepted));
    };
    window.__vitwarVoicePatchesApplied = true;
  }

  function appIsReady() {
    try {
      return typeof state !== "undefined" && typeof openCartDrawer === "function" &&
        typeof computeModalUnitPrice === "function" && typeof window.applyTheme === "function" &&
        typeof window.showOrderWaitModal === "function";
    } catch (_) { return false; }
  }

  function init() {
    if (!VOICE_UI_ENABLED) return;
    if (document.getElementById("vtVoiceRoot")) return;
    const root = document.createElement("section");
    root.id = "vtVoiceRoot";
    root.className = "vt-voice-root";
    root.innerHTML = `
      <button class="vt-voice-fab" id="vtVoiceFab" type="button" aria-label="اطلب بصوتك" title="اطلب بصوتك">
        <span class="vt-voice-fab-pulse"></span><span class="vt-voice-mic">🎙️</span>
      </button>
      <div class="vt-voice-panel" id="vtVoicePanel" aria-hidden="true">
        <div class="vt-voice-head">
          <div><strong>اطلب بصوتك</strong><small>مساعد الطلبات — C Rancho</small></div>
          <button type="button" class="vt-voice-close" id="vtVoiceClose" aria-label="إغلاق">×</button>
        </div>
        <div class="vt-voice-messages" id="vtVoiceMessages" aria-live="polite">
          <div class="vt-voice-message assistant">أهلاً بيك! قولّي تحب تطلب إيه، زي: عايز تشيكن كرسبي وبرجر كلاسيك.</div>
        </div>
        <div class="vt-voice-status" id="vtVoiceStatus">اضغط على الميكروفون وابدأ كلامك</div>
        <div class="vt-voice-controls">
          <button type="button" class="vt-voice-listen" id="vtVoiceListen"><span>🎙️</span> اتكلم</button>
          <input id="vtVoiceText" type="text" placeholder="أو اكتب طلبك هنا..." autocomplete="off" />
          <button type="button" class="vt-voice-send" id="vtVoiceSend" aria-label="إرسال">➤</button>
        </div>
        <div class="vt-voice-foot">راجع السلة قبل تأكيد الطلب.</div>
      </div>`;
    document.body.appendChild(root);

    const panel = root.querySelector("#vtVoicePanel");
    const messages = root.querySelector("#vtVoiceMessages");
    const status = root.querySelector("#vtVoiceStatus");
    const listenBtn = root.querySelector("#vtVoiceListen");
    const textInput = root.querySelector("#vtVoiceText");
    const sendBtn = root.querySelector("#vtVoiceSend");
    let recognition = null;
    let listening = false;

    function addMessage(text, who) {
      const bubble = document.createElement("div");
      bubble.className = "vt-voice-message " + who;
      bubble.textContent = text;
      messages.appendChild(bubble);
      messages.scrollTop = messages.scrollHeight;
    }
    function reply(text, shouldSpeak = true) {
      addMessage(text, "assistant");
      if (shouldSpeak) speak(text);
      status.textContent = "تقدر تكمل طلبك في أي وقت";
    }
    function openPanel() {
      panel.classList.add("open");
      panel.setAttribute("aria-hidden", "false");
    }
    function stopListening() {
      listening = false;
      listenBtn.classList.remove("listening");
      listenBtn.innerHTML = "<span>🎙️</span> اتكلم";
    }

    function handleText(raw) {
      const text = String(raw || "").trim();
      if (!text) return;
      addMessage(text, "customer");
      textInput.value = "";
      const normalized = norm(text);

      if (/(افتح|وريني|اعرض).{0,12}(السله|سله)|السله|سلة/.test(normalized)) {
        if (typeof openCartDrawer === "function") openCartDrawer();
        reply("اتفضل، فتحتلك السلة. راجع المنتجات والكميات قبل تأكيد الطلب.");
        return;
      }
      if (/(اقفل|امسح|فضي).{0,10}(السله|سلة)/.test(normalized)) {
        reply("ممكن أساعدك تعدّل المنتجات، لكن مش هفضّي السلة من غير تأكيد واضح. تحب تفتحها؟");
        return;
      }
      if (/(لا|لأ|لا شكرا|مش عايز|كفايه|بس كده)/.test(normalized) && state && state.cart && state.cart.length) {
        if (typeof openCartDrawer === "function") openCartDrawer();
        reply("تمام، مفيش إضافات. فتحتلك السلة عشان تراجع طلبك.");
        return;
      }
      if (/(امسح|احذف|شيل)/.test(normalized) && /(منتج|صنف|كريب|برجر|بطاطس)/.test(normalized)) {
        reply("حاضر، افتح السلة واختار علامة الحذف جنب الصنف عشان ما أحذفش منتج بالغلط.");
        if (typeof openCartDrawer === "function") openCartDrawer();
        return;
      }

      const matches = getMatches(text);
      if (!matches.length) {
        reply("مش قادر أحدد الصنف من القائمة. قولّي اسم المنتج زي ما ظاهر في الموقع، أو افتح المنتجات واختاره.");
        return;
      }
      const added = [];
      const unavailable = [];
      matches.forEach((product) => {
        const qty = quantityFor(text, product);
        if (addProduct(product, qty)) added.push(`${qty} × ${product.name}`);
        else unavailable.push(product.name);
      });
      if (added.length) {
        const names = added.join("، ");
        const suffix = matches.some((p) => (p.variantGroups || []).length || (p.noPriceGroups || []).length)
          ? " استخدمت الاختيارات الافتراضية المتاحة، وتقدر تعدّلها من السلة."
          : "";
        reply(`تمام، ضفت للسلة: ${names}.${suffix} تحب تضيف حاجة تانية؟`);
      }
      if (unavailable.length) reply(`الصنف ده مش متاح حاليًا: ${unavailable.join("، ")}.`);
    }

    root.querySelector("#vtVoiceFab").addEventListener("click", openPanel);
    root.querySelector("#vtVoiceClose").addEventListener("click", () => {
      panel.classList.remove("open");
      panel.setAttribute("aria-hidden", "true");
      if (recognition && listening) recognition.stop();
    });
    sendBtn.addEventListener("click", () => handleText(textInput.value));
    textInput.addEventListener("keydown", (e) => { if (e.key === "Enter") handleText(textInput.value); });

    if (!SpeechRecognition) {
      listenBtn.disabled = true;
      listenBtn.title = "التعرف الصوتي غير مدعوم في هذا المتصفح";
      status.textContent = "المتصفح لا يدعم الميكروفون هنا؛ تقدر تكتب طلبك في الخانة.";
    } else {
      recognition = new SpeechRecognition();
      recognition.lang = "ar-EG";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => {
        listening = true;
        listenBtn.classList.add("listening");
        listenBtn.innerHTML = "<span>●</span> بسمعك...";
        status.textContent = "اتكلم دلوقتي، أنا بسمعك";
      };
      recognition.onresult = (event) => {
        const transcript = event.results && event.results[0] && event.results[0][0]
          ? event.results[0][0].transcript : "";
        if (transcript) handleText(transcript);
      };
      recognition.onerror = (event) => {
        status.textContent = event.error === "not-allowed"
          ? "اسمح للموقع باستخدام الميكروفون من إعدادات المتصفح."
          : "محصلش التقاط للصوت. جرّب تاني أو اكتب طلبك.";
      };
      recognition.onend = stopListening;
      listenBtn.addEventListener("click", () => {
        if (listening) { recognition.stop(); return; }
        try { recognition.start(); }
        catch (_) { status.textContent = "استنى لحظة وجرب تاني."; }
      });
    }
  }

  function markLowEndDevice() {
    const nav = navigator;
    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
    const lowMemory = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4;
    const fewCores = typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 4;
    const dataSaver = !!(connection && connection.saveData);
    if (lowMemory || fewCores || dataSaver) document.documentElement.classList.add("vt-lite-motion");
    else document.documentElement.classList.remove("vt-lite-motion");
  }

  function bootWhenReady(attempt = 0) {
    if (appIsReady()) {
      patchAppFunctions();
      markLowEndDevice();
      init();
      return;
    }
    if (attempt < 160) setTimeout(() => bootWhenReady(attempt + 1), 125);
    else console.warn("C Rancho voice assistant: app modules were not ready; voice ordering was not initialized.");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => bootWhenReady(), { once: true });
  else bootWhenReady();
})();
