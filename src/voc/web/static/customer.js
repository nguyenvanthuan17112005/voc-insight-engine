// Nâng cấp bởi: Minh_Trung
const customerState = {
  schema: "service_case_feedback",
  rating: "",
  history: [],
  lastTrackingId: "",
};

function setMode(schema) {
  customerState.schema = schema;
  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === schema);
  });
  const isSurvey = schema === "survey_response";
  document.getElementById("survey-rating-group").classList.toggle("hidden", !isSurvey);
  document.getElementById("case-extra-group").classList.toggle("hidden", isSurvey);
  if (!isSurvey) {
    setRating("");
  }
}

function setRating(val) {
  customerState.rating = String(val);
  document.querySelectorAll(".rating-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.rating === customerState.rating);
  });
}

function initRatingPicker() {
  const picker = document.getElementById("rating-picker");
  const buttons = [];
  for (let i = 0; i <= 10; i++) {
    buttons.push(`<button type="button" class="rating-btn" data-rating="${i}">${i}</button>`);
  }
  picker.innerHTML = buttons.join("");
  picker.querySelectorAll(".rating-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = customerState.rating === btn.dataset.rating ? "" : btn.dataset.rating;
      setRating(next);
    });
  });
}

function renderReceipt() {
  const receipt = document.getElementById("customer-receipt");
  if (!receipt || !customerState.lastTrackingId) return;
  receipt.innerHTML = `
    <strong>${tHtml("customer.receipt_title", null, true)}</strong><br>
    ${tHtml("customer.receipt_body", { id: escapeHtml(customerState.lastTrackingId) })}
  `;
  receipt.classList.remove("hidden");
}

function renderSubmittedHistory() {
  const container = document.getElementById("submitted-history");
  if (!customerState.history.length) {
    container.innerHTML = `<div class="empty-state">${tHtml("customer.history_empty")}</div>`;
    return;
  }
  container.innerHTML = customerState.history.map((entry) => `
    <article class="item-card">
      <div class="item-meta">
        <strong>${escapeHtml(entry.record_id)}</strong>
        <span>${escapeHtml(entry.time)}</span>
      </div>
      <div class="badge-row">
        <span class="badge">${escapeHtml(entry.schema === "survey_response" ? tText("customer.badge_survey") : tText("customer.badge_case"))}</span>
        ${entry.rating !== "" ? `<span class="badge badge-theme">${escapeHtml(tText("customer.badge_score", { n: entry.rating }))}</span>` : ""}
      </div>
      <div class="item-text" style="margin-bottom:0;">${escapeHtml(entry.text || tText("customer.rating_only_text", { n: entry.rating }))}</div>
    </article>
  `).join("");
}

function deriveCustomerKey(rawKey, rawName) {
  const cleanKey = (rawKey || "").trim();
  if (cleanKey) return cleanKey;
  const cleanName = (rawName || "").trim();
  if (!cleanName) return "";
  let hash = 0;
  for (let i = 0; i < cleanName.length; i++) {
    hash = ((hash << 5) - hash + cleanName.charCodeAt(i)) | 0;
  }
  return `CUST-${Math.abs(hash).toString(36).toUpperCase().slice(0, 6)}`;
}

document.querySelectorAll("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

document.getElementById("customer-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const textVal = document.getElementById("c-text").value.trim();
  if (!textVal && (customerState.schema !== "survey_response" || customerState.rating === "")) {
    showToast(tText("customer.toast_empty"), true);
    return;
  }

  const customerKey = deriveCustomerKey(
    document.getElementById("c-customer").value,
    document.getElementById("c-name").value
  );

  const payload = {
    schema: customerState.schema,
    customer_key: customerKey,
    case_key: document.getElementById("c-case").value.trim(),
    author_role: "customer",
    channel: document.getElementById("c-channel").value,
    product_id: document.getElementById("c-product").value.trim(),
    site: document.getElementById("c-site").value.trim(),
    rating: customerState.schema === "survey_response" ? customerState.rating : "",
    text: textVal,
  };

  try {
    const res = await fetch("/api/intake/single", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const intakeData = await res.json();
    if (!res.ok) throw new Error(intakeData.error || tText("customer.toast_failed"));

    const item = intakeData.created_items && intakeData.created_items[0];
    const trackingId = item ? item.record_id : intakeData.batch_id;
    customerState.lastTrackingId = trackingId;
    renderReceipt();

    customerState.history.unshift({
      record_id: trackingId,
      schema: customerState.schema,
      rating: payload.rating,
      text: textVal,
      time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    });
    renderSubmittedHistory();

    document.getElementById("c-text").value = "";
    document.getElementById("c-case").value = "";
    setRating("");
    showToast(tText("customer.toast_thanks", { id: trackingId }));
  } catch (err) {
    showToast(err.message, true);
  }
});

mountCustomerTopbar(() => {
  renderSubmittedHistory();
  renderReceipt();
});
initRatingPicker();
renderSubmittedHistory();
