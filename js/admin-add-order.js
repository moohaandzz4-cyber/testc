// ============================================================
// إضافة أوردر يدوي من لوحة الأدمن (تليفون / زبون في الفرع)
// بيستخدم نفس addOrder() بتاعة الموقع، فبيتحفظ في الفرع الحالي بنفس شكل أوردرات العملاء.
// الأوردر اليدوي بيتسجل "مقبول" و"متشاف" على طول، فمفيش بوب أب ولا صوت.
// ============================================================
(function () {
  const btn = document.getElementById("addOrderBtn");
  if (!btn) return;

  const esc = (v) => (typeof escapeHtmlAdmin === "function" ? escapeHtmlAdmin(v) : String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const basePrice = (p) => {
    if (p.variantGroups && p.variantGroups.length && p.variantGroups[0].options && p.variantGroups[0].options.length) {
      return Math.min.apply(null, p.variantGroups[0].options.map((o) => Number(o.price) || 0));
    }
    return Number(p.price) || 0;
  };

  let host = null;
  let rows = [];

  function ensureHost() {
    if (host) return host;
    host = document.createElement("div");
    host.id = "addOrderHost";
    host.style.cssText = "display:none;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);align-items:center;justify-content:center;padding:12px";
    host.innerHTML = `
      <div style="background:var(--card,#fff);color:var(--text,#111);border-radius:16px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:16px" role="dialog" aria-modal="true">
        <h3 style="margin:0 0 10px">➕ إضافة أوردر</h3>
        <label>طريقة الطلب</label>
        <select id="aoType" style="width:100%;margin-bottom:8px"></select>
        <div id="aoTypeFields"></div>
        <label>رقم الموبايل (اختياري)</label>
        <input id="aoPhone" type="tel" inputmode="numeric" maxlength="11" placeholder="01xxxxxxxxx" style="width:100%;margin-bottom:8px" />
        <label>طريقة الدفع</label>
        <select id="aoPay" style="width:100%;margin-bottom:8px"><option value="كاش">كاش</option><option value="إنستا باي">إنستا باي</option><option value="فودافون كاش">فودافون كاش</option></select>
        <label>الأصناف</label>
        <div id="aoRows"></div>
        <button type="button" class="small-btn tap-fx" id="aoAddRow" style="margin:6px 0">+ صنف</button>
        <label>تعليق (اختياري)</label>
        <textarea id="aoComment" rows="2" maxlength="300" style="width:100%;margin-bottom:8px"></textarea>
        <p style="font-weight:700;margin:6px 0">الإجمالي: <span id="aoTotal">0</span> ج.م</p>
        <p id="aoErr" style="color:#d33;margin:4px 0;min-height:1.2em"></p>
        <div style="display:flex;gap:8px">
          <button type="button" class="glass-btn tap-fx" id="aoSave" style="flex:1">حفظ الأوردر</button>
          <button type="button" class="small-btn tap-fx" id="aoCancel">إلغاء</button>
        </div>
      </div>`;
    document.body.appendChild(host);
    host.addEventListener("click", (e) => { if (e.target === host) close(); });
    host.querySelector("#aoCancel").addEventListener("click", close);
    host.querySelector("#aoAddRow").addEventListener("click", () => { rows.push({ productId: "", qty: 1, unitPrice: 0 }); renderRows(); });
    host.querySelector("#aoType").addEventListener("change", renderTypeFields);
    host.querySelector("#aoSave").addEventListener("click", save);
    return host;
  }

  function availableProducts() {
    return (state.products || []).filter((p) => p.available !== false);
  }

  function renderTypeFields() {
    const type = host.querySelector("#aoType").value;
    const box = host.querySelector("#aoTypeFields");
    if (type === "delivery") box.innerHTML = `<label>العنوان</label><input id="aoAddress" type="text" maxlength="200" style="width:100%;margin-bottom:8px" />`;
    else if (type === "cafe") box.innerHTML = `<label>اسم الكافيه</label><input id="aoCafe" type="text" maxlength="80" style="width:100%;margin-bottom:8px" />`;
    else if (type === "pickup") box.innerHTML = `<label>وقت الاستلام</label><input id="aoPickup" type="text" maxlength="40" placeholder="مثلاً: بعد 20 دقيقة" style="width:100%;margin-bottom:8px" />`;
    else box.innerHTML = "";
  }

  function renderRows() {
    const prods = availableProducts();
    const opts = (sel) => `<option value="">— اختار صنف —</option>` + prods.map((p) => `<option value="${esc(p.id)}"${p.id === sel ? " selected" : ""}>${esc(p.name)}</option>`).join("");
    host.querySelector("#aoRows").innerHTML = rows.map((r, i) => `
      <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
        <select data-ao-prod="${i}" style="flex:1;min-width:0">${opts(r.productId)}</select>
        <input data-ao-qty="${i}" type="number" min="1" max="99" value="${r.qty}" style="width:56px" aria-label="الكمية" />
        <input data-ao-price="${i}" type="number" min="0" step="any" value="${r.unitPrice}" style="width:76px" aria-label="سعر الوحدة" />
        <button type="button" class="small-btn delete tap-fx" data-ao-del="${i}" aria-label="حذف">✕</button>
      </div>`).join("");
    host.querySelectorAll("[data-ao-prod]").forEach((el) => el.addEventListener("change", () => {
      const r = rows[+el.dataset.aoProd];
      r.productId = el.value;
      const p = prods.find((x) => x.id === el.value);
      r.unitPrice = p ? basePrice(p) : 0; // السعر الافتراضي من قاعدة البيانات (الأدمن يقدر يعدله)
      renderRows();
    }));
    host.querySelectorAll("[data-ao-qty]").forEach((el) => el.addEventListener("input", () => { rows[+el.dataset.aoQty].qty = Math.max(1, Math.min(99, parseInt(el.value, 10) || 1)); updateTotal(); }));
    host.querySelectorAll("[data-ao-price]").forEach((el) => el.addEventListener("input", () => { rows[+el.dataset.aoPrice].unitPrice = Math.max(0, Number(el.value) || 0); updateTotal(); }));
    host.querySelectorAll("[data-ao-del]").forEach((el) => el.addEventListener("click", () => { rows.splice(+el.dataset.aoDel, 1); if (!rows.length) rows.push({ productId: "", qty: 1, unitPrice: 0 }); renderRows(); }));
    updateTotal();
  }

  function total() { return rows.reduce((s, r) => s + (r.productId ? r.qty * r.unitPrice : 0), 0); }
  function updateTotal() { host.querySelector("#aoTotal").textContent = total(); }

  function open() {
    if (!state.branchId) { showToast("اختار الفرع الأول", "error"); return; }
    ensureHost();
    const typeSel = host.querySelector("#aoType");
    const types = [["delivery", "توصيل 🛵"], ["pickup", "استلام 🏃"], ["cafe", "كافيه ☕"]];
    typeSel.innerHTML = types.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
    rows = [{ productId: "", qty: 1, unitPrice: 0 }];
    host.querySelector("#aoPhone").value = "";
    host.querySelector("#aoComment").value = "";
    host.querySelector("#aoErr").textContent = "";
    renderTypeFields();
    renderRows();
    host.style.display = "flex";
  }
  function close() { if (host) host.style.display = "none"; }

  async function save() {
    const errEl = host.querySelector("#aoErr");
    errEl.textContent = "";
    const type = host.querySelector("#aoType").value;
    const items = rows.filter((r) => r.productId).map((r) => {
      const p = (state.products || []).find((x) => x.id === r.productId);
      return { name: p ? p.name : "", productId: r.productId, qty: r.qty, unitPrice: r.unitPrice, lineTotal: r.unitPrice * r.qty, variantLabels: [], noPriceLabels: [], addonLabels: [], optionsText: "" };
    });
    if (!items.length) { errEl.textContent = "ضيف صنف واحد على الأقل"; return; }
    const phone = host.querySelector("#aoPhone").value.trim();
    if (phone && !/^[0-9]{11}$/.test(phone)) { errEl.textContent = "رقم الموبايل لازم 11 رقم"; return; }
    const fields = { payment: host.querySelector("#aoPay").value, comment: host.querySelector("#aoComment").value.trim() };
    if (phone) fields.phone = phone;
    if (type === "delivery") {
      fields.address = (host.querySelector("#aoAddress").value || "").trim();
      if (!fields.address) { errEl.textContent = "اكتب العنوان"; return; }
    } else if (type === "cafe") {
      fields.cafeName = (host.querySelector("#aoCafe").value || "").trim();
      if (!fields.cafeName) { errEl.textContent = "اكتب اسم الكافيه"; return; }
    } else if (type === "pickup") {
      fields.pickupTime = (host.querySelector("#aoPickup").value || "").trim();
      if (!fields.pickupTime) { errEl.textContent = "اكتب وقت الاستلام"; return; }
    }
    const saveBtn = host.querySelector("#aoSave");
    saveBtn.disabled = true;
    try {
      const order = await addOrder(state.branchId, { type, items, total: total(), fields, queued: false, customerUid: null, source: "admin", seen: true, decision: "accepted" });
      if (order && order.id) state.playedSoundIds.add(order.id);
      close();
      showToast("تم تسجيل الأوردر #" + order.code, "success");
      if (!firebaseReady) { state.orders = [order].concat(state.orders || []); renderOrdersList(); }
    } catch (e) {
      console.error(e);
      errEl.textContent = "تعذر حفظ الأوردر — جرب تاني";
    } finally {
      saveBtn.disabled = false;
    }
  }

  btn.addEventListener("click", open);
})();
