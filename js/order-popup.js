// ============================================================
// نافذة "طلب جديد" — صوت بيعمل loop لحد ما تدوس "قبول"
// أقصى مدة للـ loop: 30 ثانية، وبعدها الصوت بيسكت لوحده (والنافذة تفضل مفتوحة)
// ============================================================

const NEW_ORDER_LOOP_MAX_MS = 30000; // نص دقيقة
const NEW_ORDER_SOUND_FILES = {
  cafe: "sounds/cafe.mp3",
  delivery: "sounds/delivery.mp3",
  pickup: "sounds/pickup.mp3",
};

const orderPopupState = {
  queue: [],
  current: null,
  audio: null,
  maxTimer: null,
  autoTimer: null,
  soundToken: 0,
};

function enqueueNewOrderPopup(order) {
  orderPopupState.queue.push(order);
  processNewOrderPopupQueue();
}

function processNewOrderPopupQueue() {
  if (orderPopupState.current) return; // في طلب متعروض دلوقتي، استنى لحد ما يتقبل
  const next = orderPopupState.queue.shift();
  if (!next) return;
  orderPopupState.current = next;
  renderNewOrderPopup(next);
  startNewOrderLoopSound(next.type);
}

function startNewOrderLoopSound(type) {
  stopNewOrderLoopSound();
  const token = ++orderPopupState.soundToken;
  const fallback = NEW_ORDER_SOUND_FILES[type] || NEW_ORDER_SOUND_FILES.pickup;
  const play = (src) => {
    if (token !== orderPopupState.soundToken) return; // اتقفل/اتبدّل قبل ما الصوت يجهز
    try {
      const audio = new Audio(src);
      audio.loop = true;
      audio.volume = 1;
      audio.play().catch(() => {});
      orderPopupState.audio = audio;
    } catch (e) {}
  };
  // الصوت بتاع الطريقة (الافتراضي أو اللي المالك رفعه من owner.html)
  if (typeof orderMethodSoundSrc === "function") {
    orderMethodSoundSrc(type).then(play, () => play(fallback));
  } else {
    play(fallback);
  }
  orderPopupState.maxTimer = setTimeout(() => {
    stopNewOrderLoopSound();
  }, NEW_ORDER_LOOP_MAX_MS);
}

function stopNewOrderLoopSound() {
  orderPopupState.soundToken++;
  if (orderPopupState.audio) {
    try {
      orderPopupState.audio.pause();
      orderPopupState.audio.currentTime = 0;
    } catch (e) {}
    orderPopupState.audio = null;
  }
  if (orderPopupState.maxTimer) {
    clearTimeout(orderPopupState.maxTimer);
    orderPopupState.maxTimer = null;
  }
}

function ensureNewOrderPopupHost() {
  let host = document.getElementById("newOrderPopupHost");
  if (!host) {
    host = document.createElement("div");
    host.id = "newOrderPopupHost";
    host.className = "new-order-popup-host";
    host.innerHTML = `
      <div class="new-order-popup-overlay"></div>
      <div class="new-order-popup-box">
        <div class="new-order-popup-badge">
          <img id="newOrderPopupGif" src="images/icons/wait.gif" alt="⏳" />
        </div>
        <span class="new-order-popup-tag" id="newOrderPopupType"></span>
        <h3 class="new-order-popup-title">طلب جديد!</h3>
        <p class="new-order-popup-code" id="newOrderPopupCode"></p>
        <p class="new-order-popup-total" id="newOrderPopupTotal"></p>
        <div class="new-order-popup-timerbar">
          <div class="new-order-popup-timerbar-fill" id="newOrderPopupTimerFill"></div>
        </div>
        <p class="new-order-popup-auto" id="newOrderPopupAuto"></p>
        <button type="button" class="glass-btn tap-fx new-order-popup-accept" id="newOrderPopupAccept">
          ✅ قبول الطلب
        </button>
        <button type="button" class="tap-fx new-order-popup-reject" id="newOrderPopupRejectBtn">⛔ رفض الأوردر</button>
        <div class="new-order-popup-reject-box" id="newOrderPopupRejectBox" style="display:none">
          <textarea id="newOrderPopupRejectReason" rows="2" maxlength="300" placeholder="اكتب سبب الرفض (هيظهر للعميل)"></textarea>
          <p class="new-order-popup-reject-err" id="newOrderPopupRejectErr"></p>
          <button type="button" class="tap-fx new-order-popup-reject new-order-popup-reject-confirm" id="newOrderPopupRejectConfirm">تأكيد الرفض</button>
        </div>
      </div>`;
    document.body.appendChild(host);
    document.getElementById("newOrderPopupAccept").addEventListener("click", acceptCurrentNewOrderPopup);
    document.getElementById("newOrderPopupRejectBtn").addEventListener("click", () => {
      document.getElementById("newOrderPopupRejectBox").style.display = "block";
      document.getElementById("newOrderPopupRejectReason").focus();
    });
    document.getElementById("newOrderPopupRejectConfirm").addEventListener("click", rejectCurrentNewOrderPopup);
  }
  return host;
}

function renderNewOrderPopup(order) {
  const host = ensureNewOrderPopupHost();
  const typeLabel = (typeof orderTypeLabelAdmin === "function" && orderTypeLabelAdmin(order.type)) || (typeof ORDER_TYPE_LABELS !== "undefined" && ORDER_TYPE_LABELS[order.type]) || order.type;
  document.getElementById("newOrderPopupType").textContent = typeLabel;
  document.getElementById("newOrderPopupCode").textContent = order.code ? `#${order.code}` : "";
  document.getElementById("newOrderPopupTotal").textContent = order.total != null ? `${order.total} ج.م` : "";

  document.getElementById("newOrderPopupRejectBox").style.display = "none";
  document.getElementById("newOrderPopupRejectReason").value = "";
  document.getElementById("newOrderPopupRejectErr").textContent = "";

  // القبول التلقائي: بعد "عدد الثواني الافتراضي" من وقت الطلب
  clearInterval(orderPopupState.autoTimer);
  const autoEl = document.getElementById("newOrderPopupAuto");
  const autoSec = typeof autoAcceptSeconds === "function" ? autoAcceptSeconds() : 60;
  const isPending = order.decision === "pending";
  let remainingMs = 30000;
  if (isPending) {
    const deadline = (order.createdAt || Date.now()) + autoSec * 1000;
    remainingMs = Math.max(0, deadline - Date.now());
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      autoEl.textContent = `⏱ هيتقبل تلقائيًا بعد ${left} ثانية`;
      if (left <= 0) {
        clearInterval(orderPopupState.autoTimer);
        finishCurrentNewOrderPopup("accepted");
      }
    };
    tick();
    orderPopupState.autoTimer = setInterval(tick, 1000);
  } else {
    autoEl.textContent = "";
  }
  const fill = document.getElementById("newOrderPopupTimerFill");
  if (fill) {
    fill.classList.remove("run");
    fill.style.animationDuration = Math.max(1, remainingMs) + "ms";
    void fill.offsetWidth; // reflow عشان الأنميشن يبدأ من جديد كل مرة
    fill.classList.add("run");
  }

  host.classList.add("open");
  document.documentElement.classList.add("no-scroll");
}

function hideNewOrderPopup() {
  clearInterval(orderPopupState.autoTimer);
  const host = document.getElementById("newOrderPopupHost");
  if (host) host.classList.remove("open");
  document.documentElement.classList.remove("no-scroll");
}

function acceptCurrentNewOrderPopup() {
  finishCurrentNewOrderPopup("accepted");
}

function rejectCurrentNewOrderPopup() {
  const reason = document.getElementById("newOrderPopupRejectReason").value.trim();
  if (!reason) {
    document.getElementById("newOrderPopupRejectErr").textContent = "اكتب سبب الرفض الأول";
    return;
  }
  finishCurrentNewOrderPopup("rejected", reason);
}

// بيقفل النافذة ويسجل القرار (مقبول / مرفوض + سبب) في الفرع وسجل العميل
// أي قرار نهائي (مقبول/مرفوض) متاخد قبل كده ما بيتغيّرش من البوب أب
function isFinalOrderDecision(d) { return d === "accepted" || d === "rejected"; }

// لو الأوردر المعروض اتقرر عليه من مكان تاني: اقفل النافذة بدون كتابة أي قرار، واشيل المتكرر من الطابور
function syncNewOrderPopupWithOrders(orders) {
  const byId = {};
  (orders || []).forEach((o) => { byId[o.id] = o; });
  orderPopupState.queue = orderPopupState.queue.filter((q) => {
    const live = byId[q.id];
    return !(live && isFinalOrderDecision(live.decision));
  });
  const cur = orderPopupState.current;
  if (cur) {
    const live = byId[cur.id];
    if (live && isFinalOrderDecision(live.decision)) {
      orderPopupState.current = null;
      stopNewOrderLoopSound();
      hideNewOrderPopup();
      setTimeout(() => processNewOrderPopupQueue(), 250);
    }
  }
}

function finishCurrentNewOrderPopup(decision, reason) {
  const order = orderPopupState.current;
  if (!order) return;
  // حماية: لو الأوردر عليه قرار نهائي بالفعل ما نكتبش فوقه (مثلاً مرفوض ما يتقلبش مقبول)
  const liveOrder = (typeof state !== "undefined" && state.orders) ? state.orders.find((o) => o.id === order.id) : null;
  const existing = liveOrder ? liveOrder.decision : order.decision;
  if (isFinalOrderDecision(existing) && existing !== decision) {
    orderPopupState.current = null;
    stopNewOrderLoopSound();
    hideNewOrderPopup();
    setTimeout(() => processNewOrderPopupQueue(), 250);
    return;
  }
  orderPopupState.current = null;
  stopNewOrderLoopSound();
  hideNewOrderPopup();

  if (typeof state !== "undefined" && state.orders) {
    const local = state.orders.find((o) => o.id === order.id);
    if (local) {
      local.seen = true;
      local.decision = decision;
      if (decision === "rejected") local.rejectReason = reason;
    }
    if (typeof updateOrdersBadge === "function") updateOrdersBadge();
    if (typeof renderOrdersList === "function") renderOrdersList();
  }
  if (typeof decideOrder === "function" && typeof state !== "undefined" && state.branchId) {
    decideOrder(state.branchId, order.id, decision, reason).catch((e) => {
      console.error(e);
      if (typeof showToast === "function") showToast("تعذر حفظ القرار — جرب تاني", "error");
    });
  }
  setTimeout(() => processNewOrderPopupQueue(), 250);
}

// تحميل مسبق لأصوات طرق الطلب عشان تشتغل فورًا أول ما يوصل أوردر
(function () {
  const pre = () => { try { if (typeof prefetchOrderSounds === "function") prefetchOrderSounds(); } catch (e) {} };
  const prev = window.onOrderMethodsChanged;
  window.onOrderMethodsChanged = function () { if (typeof prev === "function") try { prev(); } catch (e) {} pre(); };
  window.addEventListener("load", () => setTimeout(pre, 3000));
})();
