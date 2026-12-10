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

var WEBHOOK_URL = "https://songnhat-voc-workspace.onrender.com/api/webhook";
var WEBHOOK_TOKEN = ""; // Điền giống biến VOC_WEBHOOK_TOKEN trên Render nếu có đặt bảo vệ
var RATING_SCALE = "0-10"; // Đổi thành "1-5" nếu form dùng thang CSAT 1-5

function _pickNamedValue(namedValues, keywords) {
  if (!namedValues) return "";
  var keys = Object.keys(namedValues);
  for (var i = 0; i < keywords.length; i++) {
    var kw = keywords[i].toLowerCase();
    for (var j = 0; j < keys.length; j++) {
      if (keys[j].toLowerCase().indexOf(kw) !== -1) {
        var arr = namedValues[keys[j]];
        return arr && arr.length ? String(arr[0]).trim() : "";
      }
    }
  }
  return "";
}

function onFormSubmit(e) {
  var nv = (e && e.namedValues) ? e.namedValues : {};
  var customerKey = _pickNamedValue(nv, ["mã khách hàng", "customer_key", "customer"]);
  var caseKey = _pickNamedValue(nv, ["mã sự vụ", "mã vụ việc", "case_key", "case"]);
  var ratingRaw = _pickNamedValue(nv, ["mức độ", "điểm", "rating", "nps", "csat"]);
  var textVal = _pickNamedValue(nv, ["ý kiến", "phản hồi", "góp ý", "comment", "text"]);
  var nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  var payload = {
    schema: "survey_response",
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

  var resp = UrlFetchApp.fetch(WEBHOOK_URL, {
    method: "post",
    headers: headers,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  Logger.log("Webhook HTTP " + resp.getResponseCode() + ": " + resp.getContentText());
}

function installWebhookTrigger() {
  var ss = SpreadsheetApp.getActive();
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "onFormSubmit") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("onFormSubmit")
    .forSpreadsheet(ss)
    .onFormSubmit()
    .create();
  Logger.log("Đã cài đặt trigger onFormSubmit thành công cho: " + WEBHOOK_URL);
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
