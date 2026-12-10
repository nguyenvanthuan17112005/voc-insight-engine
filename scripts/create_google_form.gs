/**
 * [RFP: DAT 01 / ANL 07 / SEC 05]
 * Google Apps Script tạo nhanh Google Form khảo sát Song Nhật chuẩn schema `survey_response`.
 *
 * Cách chạy (1 phút):
 * 1. Mở https://script.google.com -> Dự án mới (New project).
 * 2. Dán toàn bộ đoạn mã này -> bấm Run (Chạy) hàm `createSongNhatVoCForm`.
 * 3. Cấp quyền Google Forms + Sheets -> mở Execution Log để lấy link Form, link Edit và link Sheet.
 */
function createSongNhatVoCForm() {
  var form = FormApp.create("Song Nhật Việt Nam — Khảo sát Chất lượng Bán hàng & Dịch vụ");
  form.setDescription(
    "Ý kiến phản hồi của Quý khách chỉ được sử dụng cho mục đích cải thiện chất lượng dịch vụ nội bộ tại Song Nhật Việt Nam (SEC 05). " +
    "Vui lòng không nhập thông tin cá nhân nhạy cảm (CCCD, mật khẩu, tài khoản ngân hàng)."
  );

  // 1. Mã khách hàng (dùng Pre-filled link để gắn sẵn customer_key, DAT 04)
  form.addTextItem()
    .setTitle("Mã khách hàng")
    .setHelpText("Nếu hệ thống đã điền sẵn, Quý khách không cần sửa.")
    .setRequired(false);

  // 2. Mã sự vụ (dùng Pre-filled link để gắn sẵn case_key, DAT 04)
  form.addTextItem()
    .setTitle("Mã sự vụ")
    .setHelpText("Mã đơn hàng hoặc mã phiếu dịch vụ liên quan (nếu có).")
    .setRequired(false);

  // 3. Điểm NPS thật 0-10 (ANL 07)
  form.addScaleItem()
    .setTitle("Mức độ sẵn sàng giới thiệu Song Nhật (0-10)")
    .setBounds(0, 10)
    .setLabels("0 — Rất không hài lòng", "10 — Rất hài lòng")
    .setRequired(false);

  // 4. Ý kiến phản hồi chi tiết (có thể để trống nếu chỉ chấm điểm, AT 04)
  form.addParagraphTextItem()
    .setTitle("Ý kiến phản hồi chi tiết")
    .setHelpText("Góp ý về thời gian phản hồi, báo giá, giao hàng, tài liệu, kỹ thuật viên hoặc thiết bị.")
    .setRequired(false);

  // 5. Xác nhận đồng ý sử dụng nội bộ (SEC 05 / PDPL)
  form.addCheckboxItem()
    .setTitle("Xác nhận đồng ý sử dụng nội bộ")
    .setChoiceValues(["Đồng ý cho phép Song Nhật phân tích phản hồi này để cải thiện dịch vụ nội bộ"])
    .setRequired(true);

  // Tự động tạo Google Sheet liên kết để xuất CSV nạp thẳng vào 01_INTAKE
  var sheet = SpreadsheetApp.create("SongNhat_VoC_GoogleForm_Responses");
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  Logger.log("Form URL (gửi khách hàng): " + form.getPublishedUrl());
  Logger.log("Form Edit URL (chỉnh sửa): " + form.getEditUrl());
  Logger.log("Google Sheet URL (xuất CSV): " + sheet.getUrl());
}
