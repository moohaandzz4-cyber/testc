// ============================================================
// إرسال إشعار تليجرام عند كل أوردر جديد
// التوكن والـ Chat ID ثابتين هنا مباشرة (من غير أي إعداد في لوحة الأدمن)
// ============================================================

// التوكن بقى في ملف mohand.env (في روت الموقع) بدل ما يكون جوه الكود
let TELEGRAM_BOT_TOKEN = "";
let _tgTokenPromise = null;
function tgLoadToken() {
  if (TELEGRAM_BOT_TOKEN) return Promise.resolve(TELEGRAM_BOT_TOKEN);
  if (!_tgTokenPromise) {
    _tgTokenPromise = fetch("mohand.env?t=" + Date.now(), { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : ""))
      .then((txt) => {
        const m = String(txt).match(/^\s*TELEGRAM_BOT_TOKEN\s*=\s*(\S+)\s*$/m);
        TELEGRAM_BOT_TOKEN = m ? m[1] : "";
        if (!TELEGRAM_BOT_TOKEN) console.error("mohand.env: TELEGRAM_BOT_TOKEN مش موجود");
        return TELEGRAM_BOT_TOKEN;
      })
      .catch((e) => { console.error("mohand.env load error:", e); return ""; })
      .then((t) => { if (!t) _tgTokenPromise = null; return t; });
  }
  return _tgTokenPromise;
}
const TELEGRAM_CHAT_ID = "8504199705";
// الـ IDs اللي البوت بيبعتلها (الـ ID التاني متظبط)
const TELEGRAM_CHAT_IDS = [TELEGRAM_CHAT_ID, "9010007271"];
// (كل ID لازم يكون فتح البوت وداس Start مرة واحدة على الأقل، وإلا تليجرام بيرفض الإرسال ليه)

// ---------- أدوات مساعدة ----------
function tgEscape(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function tgStripHtml(s) {
  return String(s || "")
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g, "$2: $1")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function tgChatIds() {
  const seen = {};
  return TELEGRAM_CHAT_IDS.map((id) => String(id || "").trim()).filter((id) => {
    if (!id || id.indexOf("PUT_") === 0 || seen[id]) return false;
    seen[id] = true;
    return true;
  });
}

// بيبعت طلب واحد لتليجرام ويتأكد إن الرد ok فعلًا (قبل كده كان بيتجاهل أي رفض من تليجرام بصمت)
async function tgCall(method, payload) {
  const token = await tgLoadToken();
  if (!token) return { ok: false, error: { message: "no token" } };
  const url = `https://api.telegram.org/bot${token}/${method}`;
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      let data = null;
      try { data = await res.json(); } catch (e) {}
      if (res.ok && data && data.ok) return { ok: true, data };
      lastErr = data || { status: res.status };
      // 400 = غالبًا مشكلة في تنسيق HTML، 403 = الشخص ما عملش Start للبوت، 401 = توكن غلط: مفيش فايدة من إعادة المحاولة
      if (res.status >= 400 && res.status < 500 && res.status !== 429) return { ok: false, error: lastErr, status: res.status };
      if (res.status === 429 && data && data.parameters && data.parameters.retry_after) {
        await new Promise((r) => setTimeout(r, Math.min(5, data.parameters.retry_after) * 1000));
      }
    } catch (e) {
      lastErr = { message: String((e && e.message) || e) };
    }
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }
  return { ok: false, error: lastErr };
}

async function sendTelegramOrderNotification(text) {
  const ids = tgChatIds();
  await Promise.all(
    ids.map(async (chatId) => {
      let r = await tgCall("sendMessage", { chat_id: chatId, text: text, parse_mode: "HTML", disable_web_page_preview: true });
      if (!r.ok && r.status === 400) {
        // لو التنسيق هو سبب الرفض، نبعت نسخة نص عادي عشان الأوردر يوصل في كل الأحوال
        r = await tgCall("sendMessage", { chat_id: chatId, text: tgStripHtml(text), disable_web_page_preview: true });
      }
      if (!r.ok) console.error("فشل إرسال إشعار تليجرام إلى", chatId, r.error);
    })
  );
}

// بيبعت دبوس اللوكيشن نفسه (Pin) على تليجرام — "lat,lng"
async function sendTelegramLocation(latlng) {
  const parts = String(latlng || "").split(",");
  const lat = parseFloat(parts[0]), lng = parseFloat(parts[1]);
  if (isNaN(lat) || isNaN(lng)) return;
  await Promise.all(
    tgChatIds().map(async (chatId) => {
      const r = await tgCall("sendLocation", { chat_id: chatId, latitude: lat, longitude: lng });
      if (!r.ok) console.error("فشل إرسال اللوكيشن على تليجرام إلى", chatId, r.error);
    })
  );
}

function buildTelegramMessage(order, branch) {
  order = order || {};
  const lines = [];
  lines.push(`🛎 <b>أوردر جديد #${tgEscape(order.code)}</b>`);
  lines.push(`🔢 رقم الأوردر: <b>${tgEscape(order.code)}</b>`);
  lines.push(`🏬 الفرع: ${tgEscape((branch && branch.name) || order.branchId || "-")}`);
  const typeLabel = typeof orderTypeLabelPlain === "function" ? orderTypeLabelPlain(order.type) : order.type === "cafe" ? "كافيه ☕" : order.type === "delivery" ? "توصيل 🛵" : "استلام 🏃";
  lines.push(`📦 النوع: ${tgEscape(typeLabel)}`);
  if (order.fields) {
    const f = order.fields;
    if (f.cafeName) lines.push(`☕ الكافيه: ${tgEscape(f.cafeName)}`);
    if (f.address) lines.push(`📍 العنوان: ${tgEscape(f.address)}`);
    if (f.locationUrl) lines.push(`🗺 اللوكيشن الحالي: <a href="${tgEscape(f.locationUrl).replace(/"/g, "&quot;")}">افتح على الخريطة</a>`);
    if (f.pickupTime) lines.push(`⏱ وقت الاستلام: ${tgEscape(f.pickupTime)}`);
    if (f.extra) lines.push(`📝 ${tgEscape(f.extraLabel || "تفاصيل")}: ${tgEscape(f.extra)}`);
    if (f.phone) lines.push(`📱 رقم الموبايل: ${tgEscape(f.phone)}`);
    if (f.comment) lines.push(`💬 تعليق: ${tgEscape(f.comment)}`);
    if (f.payment) lines.push(`💳 الدفع: ${tgEscape(f.payment)}`);
  }
  lines.push("");
  lines.push("🧾 الأصناف:");
  (order.items || []).forEach((it) => {
    lines.push(`• ${tgEscape(it.name)} × ${tgEscape(it.qty)} — ${tgEscape(it.lineTotal)} ج.م`);
    if (it.optionsText) lines.push(`   ${tgEscape(it.optionsText)}`);
  });
  lines.push("");
  lines.push(`💰 الإجمالي: ${tgEscape(order.total)} ج.م`);
  if (order.queued) lines.push(`\n⚠️ الطلب اتسجل والمحل مشغول دلوقتي — هيتنفذ لما يبقى متاح.`);
  return lines.join("\n");
}

function buildTelegramSupportMessage(branch, name, phone, text) {
  const lines = [];
  lines.push(`💬 <b>رسالة دعم جديدة</b>`);
  if (branch) lines.push(`🏬 الفرع: ${tgEscape(branch.name)}`);
  lines.push(`اسم : ${tgEscape(name || "-")}`);
  lines.push(`رقم : ${tgEscape(phone || "-")}`);
  lines.push(`الرسالة : ${tgEscape(text)}`);
  return lines.join("\n");
}
