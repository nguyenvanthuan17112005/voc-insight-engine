/**
 * [RFP: DAT 01 / ANL 07 / SEC 05]
 * Google Apps Script đẩy phản hồi Google Form theo thời gian thực vào Render (/api/webhook).
 *
 * Cách cài đặt trên Google Sheet liên kết với Google Form:
 * 1. Mở Google Sheet -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Dán toàn bộ mã này vào Code.gs -> sửa WEBHOOK_URL thành URL Render của bạn.
 * 3. Chọn hàm `installWebhookTrigger` -> bấm Run (Chạy) và cấp quyền 1 lần duy nhất.
 * 4. (Tùy chọn) Chọn `testWebhookConnection` -> Run để kiểm tra kết nối ngay.
 */

var WEBHOOK_URL = "https://voc-insight-engine-ta55.onrender.com/api/webhook";
var WEBHOOK_TOKEN = ""; // Bắt buộc: điền giống biến VOC_WEBHOOK_TOKEN trên máy chủ, để trống thì máy chủ từ chối
var RATING_SCALE = "0-10"; // Đổi thành "1-5" nếu form dùng thang CSAT 1-5

function _pickNamedValue(namedValues, keywords) {
  if (!namedValues) return "";
  var keys = Object.keys(namedValues);
  for (var i = 0; i < keywords.length; i++) {
    var kw = keywords[i].toLowerCase();
    for (var j = 0; j < keys.length; j++) {
      if (keys[j].toLowerCase().indexOf(kw) !== -1) {
        var val = namedValues[keys[j]];
        if (Array.isArray(val)) {
          return val.length ? String(val[0]).trim() : "";
        }
        return val != null ? String(val).trim() : "";
      }
    }
  }
  return "";
}

function _namedValuesFromFormResponse(formResponse) {
  var map = {};
  var items = formResponse.getItemResponses();
  for (var i = 0; i < items.length; i++) {
    var title = items[i].getItem().getTitle();
    var resp = items[i].getResponse();
    map[title] = Array.isArray(resp) ? [resp.join(", ")] : [String(resp)];
  }
  return map;
}

function onFormSubmit(e) {
  var nv = {};
  var recordId = "";
  if (e && e.namedValues) {
    nv = e.namedValues;
    if (e.range && typeof e.range.getRow === "function") {
      recordId = "gsheet_row_" + e.range.getRow();
    }
  } else if (e && e.response && typeof e.response.getItemResponses === "function") {
    nv = _namedValuesFromFormResponse(e.response);
    if (typeof e.response.getId === "function") {
      recordId = "gform_" + e.response.getId();
    }
  }

  var customerKey = _pickNamedValue(nv, ["mã khách hàng", "customer_key", "customer"]);
  var caseKey = _pickNamedValue(nv, ["mã sự vụ", "mã vụ việc", "case_key", "case"]);
  var ratingRaw = _pickNamedValue(nv, ["mức độ", "điểm", "rating", "nps", "csat"]);
  var textVal = _pickNamedValue(nv, ["ý kiến", "phản hồi", "góp ý", "comment", "text"]);
  var nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  var payload = {
    schema: "survey_response",
    record_id: recordId,
    source_system: "google_forms_webhook",
    channel: "survey_google_form",
    customer_key: customerKey,
    case_key: caseKey,
    rating: ratingRaw,
    rating_scale: ratingRaw ? RATING_SCALE : "",
    text: textVal,
    event_time: nowIso
  };

  var headers = { "Content-Type": "application/json" };
  if (WEBHOOK_TOKEN) {
    headers["X-Webhook-Token"] = WEBHOOK_TOKEN;
  }

  var options = {
    method: "post",
    headers: headers,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  var resp = UrlFetchApp.fetch(WEBHOOK_URL, options);
  var code = resp.getResponseCode();
  if (code === 502 || code === 503 || code === 504) {
    Utilities.sleep(5000);
    resp = UrlFetchApp.fetch(WEBHOOK_URL, options);
    code = resp.getResponseCode();
  }

  var body = resp.getContentText();
  Logger.log("Webhook HTTP " + code + ": " + body);
  if (code < 200 || code >= 300) {
    throw new Error("Webhook failed (HTTP " + code + "): " + body);
  }
}

function installWebhookTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "onFormSubmit") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  var ss = SpreadsheetApp.getActive();
  if (ss) {
    ScriptApp.newTrigger("onFormSubmit")
      .forSpreadsheet(ss)
      .onFormSubmit()
      .create();
    Logger.log("Đã cài đặt trigger Google Sheet onFormSubmit thành công cho: " + WEBHOOK_URL);
    return;
  }

  var form = FormApp.getActiveForm();
  if (form) {
    ScriptApp.newTrigger("onFormSubmit")
      .forForm(form)
      .onFormSubmit()
      .create();
    Logger.log("Đã cài đặt trigger Google Form onFormSubmit thành công cho: " + WEBHOOK_URL);
    return;
  }

  throw new Error("Không tìm thấy Google Sheet hoặc Google Form đang mở.");
}

function testWebhookConnection() {
  onFormSubmit({
    namedValues: {
      "Mã khách hàng": ["C_GFORM_TEST"],
      "Mã sự vụ": ["CASE_GFORM_TEST"],
      "Mức độ sẵn sàng giới thiệu Song Nhật (0-10)": ["9"],
      "Ý kiến phản hồi chi tiết": ["Báo giá rõ ràng và kỹ thuật viên phản hồi rất nhanh."]
    }
  });
}
