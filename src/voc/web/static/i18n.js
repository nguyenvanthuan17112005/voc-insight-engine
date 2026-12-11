// Nâng cấp bởi: Minh_Trung
(function () {
  const STORAGE_KEY = "voc_ui_lang";
  const VALID_LANGS = new Set(["en", "vi", "bi"]);
  const DEFAULT_LANG = "en";

  const VOC_I18N = {
    common: {
      brand_sub_customer: {
        en: "CUSTOMER FEEDBACK & SUPPORT PORTAL",
        vi: "CỔNG TIẾP NHẬN Ý KIẾN & HỖ TRỢ KHÁCH HÀNG",
      },
      no_text: {
        en: "(No text content)",
        vi: "(Không có nội dung văn bản)",
      },
      request_failed: {
        en: "Request failed.",
        vi: "Yêu cầu thất bại.",
      },
      unknown: {
        en: "Unknown",
        vi: "Chưa rõ",
      },
      internal: {
        en: "Internal",
        vi: "Nội bộ",
      },
      restricted: {
        en: "Restricted",
        vi: "Hạn chế",
      },
      read_only: {
        en: "Read-only",
        vi: "Chỉ đọc",
      },
      delete: {
        en: "Delete",
        vi: "Xóa",
      },
      add: {
        en: "Add",
        vi: "Thêm",
      },
      close: {
        en: "Close",
        vi: "Đóng",
      },
      empty_placeholder: {
        en: "Empty",
        vi: "Trống",
      },
    },

    auth: {
      modal_title: {
        en: "SYSTEM SIGN IN (SEC 01 / SEC 02)",
        vi: "ĐĂNG NHẬP HỆ THỐNG (SEC 01 / SEC 02)",
      },
      modal_default_msg: {
        en: "All internal APIs require a valid server-verified login session.",
        vi: "Mọi API nội bộ yêu cầu phiên đăng nhập hợp lệ được xác thực phía server.",
      },
      username_label: {
        en: "Username",
        vi: "Tên đăng nhập",
      },
      password_label: {
        en: "Password",
        vi: "Mật khẩu",
      },
      password_placeholder: {
        en: "Enter password...",
        vi: "Nhập mật khẩu...",
      },
      login_btn: {
        en: "Sign In",
        vi: "Đăng nhập",
      },
      demo_hint: {
        en: "Quick Demo Sign-In (disable via environment variable <code>VOC_DEMO_ACCOUNTS_ENABLED=false</code>):",
        vi: "Đăng nhập nhanh tài khoản Demo (tắt được bằng biến môi trường <code>VOC_DEMO_ACCOUNTS_ENABLED=false</code>):",
      },
      login_required: {
        en: "Valid sign-in required (SEC 01/02).",
        vi: "Yêu cầu đăng nhập hợp lệ (SEC 01/02).",
      },
      login_required_or_revoked: {
        en: "Valid sign-in required or session has been revoked.",
        vi: "Yêu cầu đăng nhập hợp lệ hoặc phiên đã bị thu hồi.",
      },
      login_failed: {
        en: "Sign-in failed.",
        vi: "Đăng nhập thất bại.",
      },
      login_success: {
        en: "Signed in: {username} ({role})",
        vi: "Đăng nhập thành công: {username} ({role})",
      },
      switch_account: {
        en: "Switch",
        vi: "Đổi TK",
      },
      logout: {
        en: "Sign Out",
        vi: "Thoát",
      },
      not_logged_in: {
        en: "NOT SIGNED IN",
        vi: "CHƯA ĐĂNG NHẬP",
      },
      switch_prompt: {
        en: "Sign in with another account to verify SEC 01 role permissions.",
        vi: "Đăng nhập bằng tài khoản khác để kiểm thử phân quyền SEC 01.",
      },
      logout_toast: {
        en: "Signed out and revoked current session (SEC 02).",
        vi: "Đã đăng xuất và thu hồi phiên hiện tại (SEC 02).",
      },
      logout_prompt: {
        en: "Session revoked. Please sign in again.",
        vi: "Phiên đã được thu hồi. Vui lòng đăng nhập lại.",
      },
      initial_prompt: {
        en: "Please sign in (or choose 1 of the 3 Demo accounts below).",
        vi: "Vui lòng đăng nhập (hoặc chọn 1 trong 3 tài khoản Demo bên dưới).",
      },
    },

    sec04: {
      c1_title: {
        en: "Threshold >= {k} customers",
        vi: "Ngưỡng >= {k} khách",
      },
      c1_detail_pass: {
        en: "{n} identified customers (PASS)",
        vi: "Hiện có {n} khách định danh (ĐẠT)",
      },
      c1_detail_block: {
        en: "{n} identified customers (SHARING BLOCKED)",
        vi: "Hiện có {n} khách định danh (CHẶN CHIA SẺ)",
      },
      c2_title: {
        en: "Complementary suppression",
        vi: "Ẩn ô bù trừ",
      },
      c2_applied: {
        en: "Next smallest cell also suppressed (server-side)",
        vi: "Đang ẩn thêm ô nhỏ kế tiếp (server-side)",
      },
      c2_ok: {
        en: "No single exposed cell",
        vi: "Không có ô lẻ đơn độc",
      },
      c3_title: {
        en: "Ranking & inference guard",
        vi: "Chặn xếp hạng & diễn giải",
      },
      c3_detail: {
        en: "{n} segments suppressed server-side",
        vi: "{n} phân khúc bị ẩn phía server",
      },
      c4_title: {
        en: "Period differencing guard",
        vi: "Chống suy luận chênh kỳ",
      },
      c4_safe: {
        en: "Multi-period comparison is safe",
        vi: "So sánh đa kỳ an toàn",
      },
      c4_block: {
        en: "Insufficient >= 5 customers per period/diff",
        vi: "Chưa đủ >= 5 khách cho mỗi kỳ/chênh lệch",
      },
      c5_title: {
        en: "Raw quote access control",
        vi: "Quyền xem trích dẫn gốc",
      },
      c5_allowed: {
        en: "Quote preview allowed (Reviewer/Admin)",
        vi: "Được phép xem trích dẫn (Reviewer/Admin)",
      },
      c5_blocked: {
        en: "Quotes & customer keys redacted server-side",
        vi: "Đã ẩn trích dẫn & mã khách phía server",
      },
    },

    themes: {
      response_time: { en: "Response Time", vi: "Thời gian phản hồi" },
      quotation_clarity: { en: "Quotation Clarity", vi: "Rõ ràng báo giá" },
      delivery_communication: { en: "Delivery Communication", vi: "Thông tin giao hàng" },
      product_documentation: { en: "Product Documentation", vi: "Tài liệu sản phẩm" },
      service_coordination: { en: "Service Coordination", vi: "Phối hợp dịch vụ" },
      reported_product_concern: { en: "Reported Product Concern", vi: "Vấn đề sản phẩm" },
      spam: { en: "SPAM / Junk", vi: "SPAM / Tin rác" },
    },

    sentiments: {
      negative: { en: "Negative", vi: "Tiêu cực" },
      positive: { en: "Positive", vi: "Tích cực" },
      mixed: { en: "Mixed", vi: "Hỗn hợp" },
      neutral: { en: "Neutral", vi: "Trung lập" },
    },

    portal: {
      page_title: {
        en: "VoC Insight Engine // SongNhat Portal",
        vi: "VoC Insight Engine // Cổng SongNhat",
      },
      subtitle: {
        en: "Choose a workspace: Internal workspace for SongNhat Employees or External Feedback Portal for Customers.",
        vi: "Chọn khu vực làm việc: Không gian nội bộ cho Nhân viên SongNhat hoặc Cổng gửi phản hồi dành cho Khách hàng.",
      },
      emp_title: {
        en: "Employee Workspace",
        vi: "Không gian Nhân viên (Employee Workspace)",
      },
      emp_sub: {
        en: "Full 5-step VoC workflow with server-side RBAC (<code>analyst / reviewer / admin</code>):",
        vi: "Toàn bộ 5 bước nghiệp vụ VoC có phân quyền phía server (<code>analyst / reviewer / admin</code>):",
      },
      emp_li1: {
        en: "<strong>01_INTAKE:</strong> CSV / single ingestion, manifest reconciliation, quarantine queue",
        vi: "<strong>01_INTAKE:</strong> Nạp CSV / bản ghi, đối soát manifest, hàng cách ly",
      },
      emp_li2: {
        en: "<strong>02_CLASSIFY:</strong> Theme classification, priority flags, reasoned label overrides (INS 08)",
        vi: "<strong>02_CLASSIFY:</strong> Phân loại chủ đề, cờ ưu tiên, sửa nhãn có lý do (INS 08)",
      },
      emp_li3: {
        en: "<strong>03_MEASURE:</strong> Deterministic unit-separated counting &amp; 5-layer SEC 04 controls",
        vi: "<strong>03_MEASURE:</strong> Đếm xác định tách đơn vị &amp; 5 lớp SEC 04",
      },
      emp_li4: {
        en: "<strong>04_REPORTS:</strong> Source-cited reports, approval workflow, MD/CSV/PDF export",
        vi: "<strong>04_REPORTS:</strong> Báo cáo trích dẫn nguồn, duyệt trạng thái, xuất MD/CSV/PDF",
      },
      emp_li5: {
        en: "<strong>05_REVIEW:</strong> Human review queue &amp; internal action proposals (INS 06/07)",
        vi: "<strong>05_REVIEW:</strong> Hàng đợi nhân viên duyệt &amp; sổ đề xuất hành động (INS 06/07)",
      },
      emp_btn: {
        en: "Enter Employee Workspace",
        vi: "Vào Không gian Nhân viên",
      },
      cust_title: {
        en: "Customer Feedback Portal",
        vi: "Cổng Phản Hồi Khách Hàng (Customer Portal)",
      },
      cust_sub: {
        en: "Completely isolated from the internal workspace; allows simulating customer support tickets or NPS surveys and observing real backend processing.",
        vi: "Giao diện tách biệt hoàn toàn với không gian nội bộ, cho phép mô phỏng khách hàng gửi phiếu phản ánh hoặc khảo sát NPS và quan sát luồng xử lý thực tế trên backend.",
      },
      cust_li1: {
        en: "4 sample scenarios: Safety incident, Late delivery, NPS 9/10 survey, Empty trap record",
        vi: "4 kịch bản mẫu: Sự cố an toàn, Giao trễ, Khảo sát NPS 9/10, Dữ liệu bẫy rỗng",
      },
      cust_li2: {
        en: "Real-time 5-stage tracking: Intake, Validator, Rules, Counting, Review Queue",
        vi: "Theo dõi 5 bước xử lý thời gian thực: Intake, Validator, Rules, Counting, Review Queue",
      },
      cust_li3: {
        en: "No internal navigation bar or employee role switcher exposed",
        vi: "Không hiển thị thanh điều hướng nội bộ hay bộ chuyển vai trò nhân viên",
      },
      cust_btn: {
        en: "Open Customer Portal",
        vi: "Mở Cổng Khách Hàng",
      },
    },

    intake: {
      page_title: {
        en: "01_INTAKE // Controlled Intake — VoC Insight Engine",
        vi: "01_INTAKE // Nạp Dữ Liệu — VoC Insight Engine",
      },
      h1: {
        en: "Controlled Data Intake &amp; Quarantine Queue",
        vi: "Nạp dữ liệu có kiểm soát &amp; Hàng cách ly (Quarantine)",
      },
      subtitle: {
        en: "Step 1: ingest CSV or single records, validate rows, and reconcile every row: <code>received = accepted + quarantined + duplicate_retries</code> (DAT 01–DAT 07).",
        vi: "Bước 1 của quy trình: nhận dữ liệu từ CSV hoặc nhập tay, kiểm tra hợp lệ và đối soát đủ số dòng: <code>received = accepted + quarantined + duplicate_retries</code> (DAT 01–DAT 07).",
      },
      btn_load_sample: {
        en: "Load 3 Sample CSVs",
        vi: "Nạp 3 file CSV mẫu",
      },
      btn_reset: {
        en: "Reset Data (Admin)",
        vi: "Xóa dữ liệu (Admin)",
      },
      reset_title_admin: {
        en: "Clear all data in the current session",
        vi: "Xóa toàn bộ dữ liệu phiên hiện tại",
      },
      reset_title_locked: {
        en: "Only Admin role can reset data",
        vi: "Chỉ vai trò Admin được phép xóa dữ liệu",
      },
      kpi_received: { en: "1. Total Received", vi: "1. Tổng dòng nhận (Received)" },
      kpi_received_title: { en: "Total rows read from input sources", vi: "Tổng số dòng đọc từ nguồn đầu vào" },
      kpi_batches_sub: { en: "{n} batches ingested", vi: "{n} batch đã nạp" },
      kpi_accepted: { en: "2. Accepted (Visible)", vi: "2. Hợp lệ được xem (Accepted)" },
      kpi_accepted_title: { en: "Valid rows visible to the current role", vi: "Số dòng hợp lệ và được phép xem theo quyền tài khoản" },
      kpi_quarantined: { en: "3. Quarantined", vi: "3. Hàng cách ly (Quarantined)" },
      kpi_quarantined_title: { en: "Invalid/oversized rows held for review, never silently dropped", vi: "Dòng lỗi/quá dài bị giữ riêng để kiểm tra, không bị xóa âm thầm" },
      kpi_dup_sub: { en: "Duplicate retries: {n}", vi: "Retry trùng lặp: {n}" },
      kpi_priority: { en: "4. Priority Flags (Rule-based)", vi: "4. Cờ ưu tiên (Rule-based)" },
      kpi_priority_title: { en: "Feedback triggering safety/downtime rules", vi: "Số phản hồi có từ khóa an toàn/dừng máy được gắn cờ tự động" },
      kpi_priority_sub: { en: "Scans 100% of visible set", vi: "Quét 100% tập được phép" },
      kpi_unknown_date: { en: "5. Unknown Date", vi: "5. Ngày chưa rõ (Unknown Date)" },
      kpi_unknown_date_title: { en: "Records with missing/invalid event_time; ingestion date is never substituted", vi: "Bản ghi chưa rõ ngày sự kiện (event_time), không tự lấy ngày nạp thay thế" },
      kpi_unknown_date_sub: { en: "Never substitutes upload date", vi: "Không tự gán ngày nhập" },
      tab_csv: { en: "1. Upload CSV (UTF-8)", vi: "1. Nạp CSV (UTF-8)" },
      tab_single: { en: "2. Quick Single Entry", vi: "2. Nhập nhanh 1 bản ghi" },
      tab_batches: { en: "3. Batch History & Manifest", vi: "3. Lịch sử Batch & Manifest" },
      tab_quarantine: { en: "4. Quarantine Queue", vi: "4. Hàng cách ly" },
      csv_h2: { en: "Method 1: Upload CSV File (UTF-8)", vi: "Cách 1: Tải lên file CSV (UTF-8)" },
      csv_sub: { en: "Select the exact schema before uploading to validate required columns.", vi: "Chọn đúng loại schema của file trước khi nạp để đối soát cột." },
      csv_schema_label: { en: "Input Schema", vi: "Schema đầu vào" },
      opt_service: { en: "service_case_feedback (Service Case Feedback)", vi: "service_case_feedback (Phản hồi ca dịch vụ)" },
      opt_survey: { en: "survey_response (NPS / CSAT Survey)", vi: "survey_response (Khảo sát NPS / CSAT)" },
      opt_gform: { en: "Google Form CSV -> survey_response (Auto-convert)", vi: "Google Form CSV -> survey_response (Tự chuyển đổi)" },
      opt_corr: { en: "curated_correspondence (Email / Correspondence)", vi: "curated_correspondence (Email / Thư từ)" },
      csv_file_label: { en: "CSV File", vi: "Tệp CSV" },
      csv_submit: { en: "Validate & Ingest Batch", vi: "Kiểm tra & Nạp Batch" },
      bundle_h3: { en: "Ingest Multiple CSV Files Together (Auto Schema)", vi: "Nạp nhiều file CSV cùng lúc (Tự nhận diện Schema)" },
      bundle_sub: {
        en: "Select 1–9 UTF-8 CSV files in one picker; the system auto-detects each file's schema from its header columns.",
        vi: "Chọn cùng lúc 1–9 file CSV (UTF-8) trong một lần chọn; hệ thống tự động nhận diện schema theo tiêu đề cột của từng file.",
      },
      bundle_files_label: { en: "Choose CSV Files (1–9 files)", vi: "Chọn các tệp CSV (1–9 file)" },
      bundle_submit: { en: "Validate & Ingest Selected Files", vi: "Kiểm tra & Nạp các file đã chọn" },
      bundle_submitting: { en: "Ingesting files...", vi: "Đang nạp dữ liệu..." },
      toast_bundle_choose: { en: "Please select at least 1 CSV file.", vi: "Vui lòng chọn ít nhất 1 file CSV." },
      toast_bundle_done: {
        en: "Ingested {n} files: received={r}, accepted={a}, quarantined={q}.",
        vi: "Đã nạp {n} file: received={r}, accepted={a}, quarantined={q}.",
      },
      single_h2: { en: "Method 2: Quick Single Record Entry", vi: "Cách 2: Nhập nhanh 1 bản ghi" },
      single_sub: { en: "Quickly test validation, theme tagging, or safety priority flags.", vi: "Dùng để thử nghiệm nhanh luồng kiểm tra, tách nhãn hoặc cờ ưu tiên." },
      access_label: { en: "Access Label (Visibility)", vi: "Access Label (Phạm vi xem)" },
      opt_internal: { en: "internal (Internal)", vi: "internal (Nội bộ)" },
      opt_restricted: { en: "restricted (Restricted)", vi: "restricted (Hạn chế)" },
      text_label: { en: "Feedback Text", vi: "Nội dung phản hồi" },
      text_placeholder: { en: "Enter feedback text...", vi: "Nhập nội dung phản hồi tiếng Việt..." },
      single_submit: { en: "Ingest Record", vi: "Nạp bản ghi" },
      batches_h2: { en: "Batch History &amp; Manifest Reconciliation (DAT 02)", vi: "Lịch sử Batch &amp; Đối soát Manifest (DAT 02)" },
      batches_sub: { en: "Each ingestion creates 1 batch; <code>Accepted + Quarantined + Retries</code> always equals <code>Received</code>.", vi: "Mỗi lần nạp tạo 1 batch; tổng <code>Accepted + Quarantined + Retries</code> luôn khớp <code>Received</code>." },
      col_source: { en: "Source", vi: "Nguồn" },
      batches_empty: { en: "No batches yet. Click \"Load 3 Sample CSVs\" at the top right.", vi: "Chưa có batch nào. Bấm \"Nạp 3 file CSV mẫu\" ở góc trên." },
      quarantine_h2: { en: "Quarantine Queue (DAT 03)", vi: "Hàng cách ly (Quarantine Queue — DAT 03)" },
      quarantine_sub: { en: "Records missing IDs, exceeding 8,000 characters, having invalid roles, or empty are held here for inspection.", vi: "Các bản ghi thiếu ID, quá 8.000 ký tự, sai vai trò hoặc rỗng được giữ lại tại đây để kiểm tra." },
      quarantine_count: { en: "{n} records", vi: "{n} bản ghi" },
      quarantine_empty: { en: "No records currently in quarantine.", vi: "Không có bản ghi nào đang bị cách ly." },
      missing_id: { en: "(missing ID)", vi: "(thiếu ID)" },
      empty_text: { en: "SYSTEM: NO SOURCE TEXT", vi: "HỆ THỐNG: KHÔNG CÓ NỘI DUNG VĂN BẢN" },
      toast_sample_loaded: { en: "Loaded {n} sample CSV files.", vi: "Đã nạp {n} file CSV mẫu." },
      toast_reset_done: { en: "Cleared all session data.", vi: "Đã xóa toàn bộ dữ liệu phiên." },
      toast_choose_csv: { en: "Please select a CSV file.", vi: "Vui lòng chọn file CSV." },
      toast_batch_done: {
        en: "Batch {id}: received={r}, accepted={a}, quarantined={q}.",
        vi: "Batch {id}: received={r}, accepted={a}, quarantined={q}.",
      },
      toast_single_done: {
        en: "Record ingested (accepted={a}, quarantined={q}).",
        vi: "Đã nạp bản ghi (accepted={a}, quarantined={q}).",
      },
    },

    classify: {
      page_title: {
        en: "02_CLASSIFY // Classification & Evidence — VoC Insight Engine",
        vi: "02_CLASSIFY // Phân Loại & Bằng Chứng — VoC Insight Engine",
      },
      h1: {
        en: "Aspect Classification, Per-Theme Sentiment &amp; Evidence",
        vi: "Phân loại khía cạnh, Cảm xúc theo chủ đề &amp; Bằng chứng",
      },
      subtitle: {
        en: "Track label coverage (AT 01), per-theme sentiment (AT 02), priority flags (AT 03), and unresolved items needing adjudication.",
        vi: "Theo dõi độ phủ nhãn (AT 01), cảm xúc riêng từng chủ đề (AT 02), cờ ưu tiên (AT 03) và đánh dấu ca chưa chốt cần trọng tài.",
      },
      filter_theme_h2: { en: "Filter by Theme", vi: "Lọc theo chủ đề" },
      clear_filter: { en: "Clear", vi: "Bỏ lọc" },
      eval_h2: { en: "Quality Evaluation (AT 01 / AT 02)", vi: "Đánh giá chất lượng (AT 01 / AT 02)" },
      role_note_h2: { en: "Access Control Note (SEC 01)", vi: "Ghi chú phân quyền (SEC 01)" },
      tab_all: { en: "All Accepted", vi: "Tất cả hợp lệ" },
      tab_priority: { en: "Priority Flags Only", vi: "Chỉ cờ ưu tiên" },
      tab_abstention: { en: "Unassigned Theme", vi: "Chưa gán chủ đề" },
      tab_unresolved: { en: "Unresolved (Adjudication)", vi: "Chưa chốt (Trọng tài)" },
      search_placeholder: { en: "Search text, record ID, customer key...", vi: "Tìm văn bản, mã bản ghi, mã khách..." },
      eval_na: { en: "N/A (0 reviewed items)", vi: "N/A (0 ca đã chốt)" },
      eval_abstention: { en: "Unassigned theme (abstention):", vi: "Chưa gán chủ đề (bỏ sót):" },
      eval_unresolved: { en: "Unresolved (needs adjudication):", vi: "Chưa chốt (cần trọng tài):" },
      eval_reviewed_ratio: { en: "Reviewed / total live:", vi: "Đã kiểm duyệt / tổng live:" },
      eval_footnote: {
        en: "Measured only on live items reviewed/overridden by humans (never self-scored 1.0 on unreviewed items). Run independent AT 01-03 via <code>python -m voc.cli eval-at03</code> / <code>evaluate</code>.",
        vi: "Chỉ đo trên tập live đã được reviewer chốt/sửa (không tự chấm 1.0 trên ca chưa duyệt). Đánh giá độc lập AT 01-03 chạy qua <code>python -m voc.cli eval-at03</code> / <code>evaluate</code>.",
      },
      role_can_view: {
        en: "Role {role}: can view both restricted and internal records.",
        vi: "Vai trò {role}: được xem cả bản ghi hạn chế và nội bộ.",
      },
      role_hidden: {
        en: "Role {role}: restricted records are completely hidden server-side (including counts).",
        vi: "Vai trò {role}: bản ghi hạn chế đã bị ẩn hoàn toàn ở phía server (kể cả trong số đếm).",
      },
      empty_list: { en: "No records match the current filter.", vi: "Không có bản ghi nào khớp bộ lọc." },
      badge_abstention: { en: "Unassigned Theme (Needs Review)", vi: "Chưa gán chủ đề (Cần rà soát)" },
      badge_unresolved: { en: "Unresolved (Needs Adjudication)", vi: "Chưa chốt (Cần trọng tài)" },
      src_rules: { en: "Keyword Rules", vi: "Luật từ khóa" },
      no_evidence: { en: "No automatic keyword evidence spans matched.", vi: "Không có đoạn trích tự động khớp từ khóa." },
      last_override: { en: "Last override: {role} @ {at}", vi: "Lần sửa nhãn gần nhất: {role} @ {at}" },
      reason_prefix: { en: " — Reason: {reason}", vi: " — Lý do: {reason}" },
      meta_scope: { en: "Scope: {val}", vi: "Phạm vi: {val}" },
      meta_customer: { en: "Customer: {val}", vi: "Mã khách: {val}" },
      meta_case: { en: "Case: {val}", vi: "Mã vụ việc: {val}" },
      meta_sentiment: { en: "Overall Sentiment: {val}", vi: "Cảm xúc chung: {val}" },
      evidence_summary: { en: "View evidence spans ({n})", vi: "Xem chi tiết phạm vi trích đoạn ({n})" },
      overall_sentiment_title: { en: "Overall sentiment", vi: "Cảm xúc tổng thể" },
      overall_prefix: { en: "Overall: {val}", vi: "Chung: {val}" },
      reason_placeholder: { en: "Enter override reason (optional)...", vi: "Nhập lý do sửa nhãn (nếu có)..." },
      save_override_btn: { en: "Save Label Override", vi: "Lưu chỉnh sửa nhãn" },
      toast_saved: { en: "Updated labels & aspect sentiments for record #{id}.", vi: "Đã cập nhật nhãn & cảm xúc khía cạnh cho bản ghi #{id}." },
    },

    measure: {
      page_title: {
        en: "03_MEASURE // Measurement & SEC 04 — VoC Insight Engine",
        vi: "03_MEASURE // Đo Lường & SEC 04 — VoC Insight Engine",
      },
      h1: {
        en: "Deterministic Counting (DAT 06 / ANL 07) &amp; 5-Layer Disclosure Control (SEC 04)",
        vi: "Đếm xác định (DAT 06 / ANL 07) &amp; 5 lớp Kiểm soát Tiết lộ (SEC 04)",
      },
      subtitle: {
        en: "100% code-computed metrics; separates item / case / customer units; automatically enforces k >= 5 threshold and complementary suppression.",
        vi: "Code tính 100% số liệu; tách riêng item / case / customer; tự động áp dụng ngưỡng k >= 5 và ẩn ô bù trừ.",
      },
      shared_mode_toggle: {
        en: "Enable Shared Report Mode (enforce SEC 04)",
        vi: "Bật chế độ Báo cáo chia sẻ (áp dụng SEC 04)",
      },
      shared_mode_locked: {
        en: "SEC 04: Analyst role is always locked to shared mode server-side.",
        vi: "SEC 04: Vai trò Analyst luôn bị cưỡng chế chế độ chia sẻ ở phía server.",
      },
      view_mode_internal: {
        en: "INTERNAL VIEW ({role})",
        vi: "GÓC NHÌN NỘI BỘ ({role})",
      },
      view_mode_shared: {
        en: "SEC 04: SHARED MODE ({role})",
        vi: "SEC 04: CHẾ ĐỘ CHIA SẺ ({role})",
      },
      sec04_badge_shared_hidden: {
        en: "SUPPRESSED ({reason})",
        vi: "ĐANG ẨN ({reason})",
      },
      sec04_badge_internal_warn: {
        en: "HIDDEN WHEN SHARED ({reason})",
        vi: "ẨN KHI CHIA SẺ ({reason})",
      },
      sec04_badge_ok: {
        en: "OK",
        vi: "ĐẠT",
      },
      kpi_items: { en: "Accepted Items", vi: "Items hợp lệ" },
      kpi_items_sub: { en: "Feedback units", vi: "Đơn vị phản hồi" },
      kpi_cases: { en: "Identified Cases", vi: "Cases định danh" },
      kpi_customers: { en: "Known Customers", vi: "Khách định danh (Known Customers)" },
      kpi_nps: { en: "NPS (True 0–10 Rating)", vi: "NPS (Rating 0-10 thật)" },
      kpi_csat: { en: "CSAT (True 1–5 Rating)", vi: "CSAT (Rating 1-5 thật)" },
      kpi_csat_empty: { en: "No 1–5 survey ratings yet", vi: "Chưa có khảo sát 1-5" },
      kpi_csat_sub: {
        en: "Satisfied (>={min}): {sat}/{el} (scale {scale})",
        vi: "Hài lòng (>={min}): {sat}/{el} (scale {scale})",
      },
      kpi_priority: { en: "Priority Flags (Rule)", vi: "Cờ ưu tiên (Rule)" },
      kpi_priority_sub: { en: "Never suppressed by confidence", vi: "Không bị tắt bởi confidence" },
      chart_theme_h2: { en: "Theme Distribution &amp; Sentiment Breakdown (6 Standard Themes)", vi: "Phân bổ Chủ đề &amp; Cảm xúc (6 Chủ đề chuẩn)" },
      lg_lock: { en: "SEC 04 Locked (&lt; 5 customers)", vi: "Khóa SEC 04 (&lt; 5 khách)" },
      chart_channel_h2: { en: "Channel Mix &amp; Survey NPS Breakdown", vi: "Cơ cấu Kênh tiếp nhận &amp; Khảo sát NPS" },
      table_theme_h2: { en: "Theme Breakdown &amp; Small-Cell Suppression (SEC 04.1 + 04.2)", vi: "Phân bổ chủ đề &amp; Kiểm soát ô nhỏ (SEC 04.1 + 04.2)" },
      col_theme: { en: "Theme", vi: "Chủ đề" },
      col_count: { en: "Count", vi: "Số lượng" },
      col_share: { en: "Share (%)", vi: "Tỷ lệ (%)" },
      col_customers: { en: "Known Customers", vi: "Khách định danh" },
      col_sec04: { en: "SEC 04 Status", vi: "Trạng thái SEC 04" },
      table_period_h2: { en: "Multi-Period Differencing Control (SEC 04.4)", vi: "Kiểm soát chênh lệch đa kỳ (SEC 04.4 Period Differencing)" },
      col_period: { en: "Period (YYYY-MM)", vi: "Kỳ (YYYY-MM)" },
      col_k5: { en: "Threshold k >= 5", vi: "Ngưỡng k >= 5" },
      col_diff: { en: "Vs. Previous Period", vi: "Chênh lệch kỳ trước" },
      period_empty: { en: "No records with valid event dates and identified customers yet.", vi: "Chưa có bản ghi nào có ngày hợp lệ và mã khách định danh." },
      trends_h2: { en: "Same-Period Trends &amp; Series Break Alerts (ANL 06)", vi: "Xu hướng cùng kỳ &amp; Cảnh báo Series Break (ANL 06)" },
      trends_meta: {
        en: "Unknown dates excluded: {n} | Series break: {sb}",
        vi: "Loại trừ ngày không rõ: {n} | Series break: {sb}",
      },
      trends_sb_yes: { en: "YES (do not compare rates directly)", vi: "CÓ (không so sánh thẳng tỷ lệ)" },
      trends_sb_no: { en: "NO", vi: "KHÔNG" },
      trends_empty: { en: "No valid monthly time series yet.", vi: "Chưa có chuỗi thời gian theo tháng hợp lệ." },
      trends_vs_prev: { en: "{val}% vs prev period", vi: "{val}% vs kỳ trước" },
      trends_base: { en: "Base / Hidden", vi: "Kỳ gốc / Ẩn" },
      trends_channels: { en: "Channels: {c} | Schemas: {s}", vi: "Kênh: {c} | Schema: {s}" },
      groups_h2: { en: "Forwarded / Repeated Grouping (DAT 05)", vi: "Gom nhóm chuyển tiếp / Lặp lại (DAT 05)" },
      groups_sub: { en: "Suggestions only — never auto-merged; Reviewer/Admin can confirm or reverse anytime.", vi: "Chỉ gợi ý — không tự gộp; Reviewer/Admin xác nhận hoặc hoàn tác (reversal) bất kỳ lúc nào." },
      groups_sug_title: { en: "Grouping Suggestions ({n}):", vi: "Gợi ý gom nhóm ({n}):" },
      groups_confirm_btn: { en: "Confirm Grouping", vi: "Xác nhận gom nhóm" },
      groups_approved_title: { en: "Approved Groups / Reversal History ({n}):", vi: "Nhóm đã duyệt / lịch sử hoàn tác ({n}):" },
      groups_members: { en: "Members: {m} | Reason: {r}", vi: "Thành viên: {m} | Lý do: {r}" },
      groups_reverse_btn: { en: "Reverse", vi: "Hoàn tác (Reverse)" },
      groups_empty: { en: "No forwarded/repeated groups detected yet.", vi: "Chưa có nhóm chuyển tiếp/lặp lại nào được phát hiện." },
      groups_toast_ok: { en: "Confirmed grouping and superseded stale reports if any (DAT 05/08).", vi: "Đã xác nhận gom nhóm và vô hiệu hóa báo cáo cũ nếu có (DAT 05/08)." },
      groups_toast_rev: { en: "Reversed group {id}.", vi: "Đã hoàn tác nhóm {id}." },
      theme_bars_empty: { en: "No classified theme data yet.", vi: "Chưa có dữ liệu phân loại chủ đề." },
      channel_bars_empty: { en: "No channel data yet.", vi: "Chưa có dữ liệu kênh tiếp nhận." },
      nps_bars_empty: { en: "No survey records with valid 0–10 ratings yet (ANL 07).", vi: "Chưa có bản ghi khảo sát nào có điểm rating 0–10 hợp lệ (ANL 07)." },
      locked_tip: { en: "SEC 04: Segment suppressed server-side (< 5 customers or complementary suppression)", vi: "SEC 04: Phân khúc bị ẩn phía server do dưới 5 khách định danh hoặc ẩn ô bù trừ" },
    },

    reports: {
      page_title: {
        en: "04_REPORTS // Source-Cited Reports — VoC Insight Engine",
        vi: "04_REPORTS // Báo Cáo Trích Dẫn — VoC Insight Engine",
      },
      h1: {
        en: "Source-Cited Reports (INS 01 / INS 02 / INS 05 / SEC 04)",
        vi: "Báo cáo có trích dẫn nguồn (INS 01 / INS 02 / INS 05 / SEC 04)",
      },
      subtitle: {
        en: "Generated from the active role's authorized scope; automatically checks all 5 SEC 04 layers and redacts raw quotes without case access.",
        vi: "Báo cáo được tạo từ đúng tập quyền của vai trò hiện tại; tự động kiểm tra đủ 5 lớp SEC 04 và ẩn trích dẫn gốc nếu không có quyền case.",
      },
      new_h2: { en: "Create New Report Draft", vi: "Tạo bản nháp báo cáo mới" },
      title_label: { en: "Report Title", vi: "Tiêu đề báo cáo" },
      title_placeholder: { en: "e.g., VoC Report Week 48 - SongNhat", vi: "VD: Báo cáo VoC Tuần 48 - SongNhat" },
      notes_label: { en: "Analyst Notes / Hypotheses (separated from observed facts)", vi: "Ghi chú / Giả thuyết của Analyst (tách biệt với số liệu quan sát)" },
      notes_placeholder: { en: "e.g., Need to investigate delivery delay root cause at Site A...", vi: "VD: Cần kiểm tra thêm nguyên nhân trễ lịch giao tại Site A..." },
      submit_btn: { en: "Generate Report (Draft)", vi: "Sinh Báo cáo (Draft)" },
      rules_h2: { en: "Report Approval Rules (INS 05)", vi: "Quy tắc duyệt báo cáo (INS 05)" },
      rules_body: {
        en: "- <strong>Analyst</strong> creates drafts and submits to <code>under_review</code>; raw quotes are redacted per SEC 04.5.<br>- <strong>Reviewer / Admin</strong> can approve (<code>approved</code>) or reject (<code>rejected</code>).",
        vi: "- <strong>Analyst</strong> tạo bản nháp và chuyển sang <code>under_review</code>; trích dẫn gốc bị ẩn theo SEC 04.5.<br>- <strong>Reviewer / Admin</strong> có quyền phê duyệt (<code>approved</code>) hoặc từ chối (<code>rejected</code>).",
      },
      list_h2: { en: "Reports &amp; Citation Appendix", vi: "Danh sách Báo cáo &amp; Phụ lục Trích dẫn" },
      empty_list: { en: "No reports yet. Enter a title on the left and click \"Generate Report (Draft)\".", vi: "Chưa có báo cáo nào. Nhập tiêu đề ở cột trái và bấm \"Sinh Báo cáo (Draft)\"." },
      created_by: { en: "Created by: {role}", vi: "Tạo bởi: {role}" },
      superseded_default: { en: "Source data or labels changed (DAT 08 / INS 05)", vi: "Dữ liệu nguồn/nhãn đã thay đổi (DAT 08 / INS 05)" },
      overflow_preserved: { en: "{n} priority items preserved", vi: "{n} ca ưu tiên được bảo toàn" },
      counter_evidence: { en: "Has counter-evidence", vi: "Có đối chứng trái chiều" },
      sec_facts: { en: "1. Observed Facts (100% deterministic counts)", vi: "1. Sự kiện quan sát (Observed Facts)" },
      sec_allegations: { en: "2. Customer Allegations", vi: "2. Phản ánh khách hàng (Allegations)" },
      sec_hypotheses: { en: "3. Internal Analyst Hypotheses", vi: "3. Giả thuyết nội bộ (Hypotheses)" },
      no_citations: { en: "No citations.", vi: "Không có trích dẫn." },
      btn_submit_review: { en: "Submit for Review", vi: "Gửi duyệt" },
      btn_approve: { en: "Approve (Reviewer)", vi: "Phê duyệt (Reviewer)" },
      btn_reject: { en: "Reject", vi: "Từ chối" },
      approve_title: { en: "Only Reviewer/Admin can approve under_review reports", vi: "Chỉ Reviewer/Admin phê duyệt báo cáo ở trạng thái under_review" },
      reject_title: { en: "Only Reviewer/Admin can reject under_review reports", vi: "Chỉ Reviewer/Admin từ chối báo cáo ở trạng thái under_review" },
      btn_md: { en: "Download Markdown", vi: "Tải Markdown" },
      btn_csv: { en: "Download CSV", vi: "Tải CSV" },
      btn_pdf: { en: "Print / Save PDF", vi: "In / Lưu PDF" },
      toast_status: { en: "Updated report #{id} -> {status}.", vi: "Đã chuyển báo cáo #{id} -> {status}." },
      toast_created: { en: "Created report #{id} ({status}).", vi: "Đã tạo báo cáo #{id} ({status})." },
      md_meta: { en: "- Status: {status} | Created by: {role} | Date: {at}", vi: "- Trạng thái: {status} | Vai trò tạo: {role} | Ngày: {at}" },
      md_sec04: { en: "- SEC 04 (k>=5): {state} ({n} known customers)", vi: "- SEC 04 (k>=5): {state} ({n} khách định danh)" },
      md_overflow: { en: "- CONTEXT OVERFLOW WARNING (INS 03): {note}", vi: "- CẢNH BÁO TRÀN NGỮ CẢNH (INS 03): {note}" },
      md_h_facts: { en: "## 1. Observed Facts (100% deterministic metrics)", vi: "## 1. Sự kiện quan sát (Observed Facts — 100% số liệu xác định)" },
      md_h_allegations: { en: "## 2. Customer Allegations by Theme (INS 01/02)", vi: "## 2. Phản ánh & Cáo buộc khách hàng theo chủ đề (Customer Allegations — INS 01/02)" },
      md_evidence: { en: "Evidence", vi: "Bằng chứng" },
      md_counter: { en: "Counter-example", vi: "Đối chứng trái chiều" },
      md_h_hypotheses: { en: "## 3. Internal Analyst Hypotheses (Not verified root cause)", vi: "## 3. Giả thuyết phân tích nội bộ (Analyst Hypotheses — Chưa phải kết luận nguyên nhân gốc)" },
      md_h_priority: { en: "## 4. Complete Priority Issue List (INS 03)", vi: "## 4. Danh sách đầy đủ vụ việc ưu tiên (Priority Issue List — INS 03)" },
      md_h_citations: { en: "## Source Citation Appendix", vi: "## Phụ lục trích dẫn nguồn" },
    },

    review: {
      page_title: {
        en: "05_REVIEW // Human Review & Actions — VoC Insight Engine",
        vi: "05_REVIEW // Duyệt & Hành Động — VoC Insight Engine",
      },
      h1: {
        en: "Human Review Queue &amp; Internal Action Proposals (INS 06)",
        vi: "Hàng đợi Nhân viên Duyệt &amp; Đề xuất Hành động Nội bộ (INS 06)",
      },
      subtitle: {
        en: "The system never auto-sends emails or writes to CRM; all record approvals and internal actions require Reviewer/Admin confirmation.",
        vi: "Hệ thống không tự gửi email hay ghi CRM; mọi quyết định duyệt bản ghi và hành động nội bộ đều do Reviewer/Admin xác nhận.",
      },
      queue_h2: { en: "Record Review Queue", vi: "Hàng đợi duyệt bản ghi" },
      queue_empty: { en: "No records in \"{tab}\" status.", vi: "Không có bản ghi ở trạng thái \"{tab}\"." },
      note_placeholder: { en: "Review note...", vi: "Ghi chú duyệt..." },
      btn_approve: { en: "Approve", vi: "Duyệt" },
      btn_reject: { en: "Reject", vi: "Từ chối" },
      only_reviewer: { en: "Only Reviewer/Admin can perform this action", vi: "Chỉ Reviewer/Admin được thực hiện" },
      toast_item_updated: { en: "Updated record #{id} -> {status}.", vi: "Đã cập nhật bản ghi #{id} -> {status}." },
      action_h2: { en: "Create Internal Action Proposal (INS 06)", vi: "Tạo Đề xuất Hành động Nội bộ (INS 06)" },
      action_title_label: { en: "Proposed Action Title", vi: "Nội dung đề xuất hành động" },
      action_title_placeholder: { en: "e.g., Audit delivery delay notification workflow at Site A", vi: "VD: Rà soát quy trình báo lịch giao trễ tại Site A" },
      action_theme_label: { en: "Related Theme", vi: "Chủ đề liên quan" },
      action_owner_label: { en: "Owner", vi: "Người phụ trách (Owner)" },
      action_due_label: { en: "Review Date", vi: "Ngày rà soát" },
      action_ref_label: { en: "Evidence Record IDs", vi: "Mã bằng chứng (Record IDs)" },
      action_submit: { en: "Save Action Proposal", vi: "Lưu Đề xuất Hành động" },
      actions_list_h2: { en: "Internal Action Proposals", vi: "Danh sách Đề xuất Hành động" },
      actions_empty: { en: "No internal action proposals yet.", vi: "Chưa có đề xuất hành động nội bộ nào." },
      due_unset: { en: "unset", vi: "chưa đặt" },
      outcome_label: { en: "Outcome Evidence (INS 07): {note}", vi: "Bằng chứng kết quả (INS 07): {note}" },
      outcome_placeholder: { en: "Execution outcome evidence (INS 07)...", vi: "Bằng chứng kết quả thực hiện (INS 07)..." },
      btn_complete: { en: "Complete", vi: "Hoàn tất" },
      toast_action_updated: { en: "Updated action #{id} -> {status}.", vi: "Đã cập nhật hành động #{id} -> {status}." },
      toast_action_created: { en: "Created internal action proposal.", vi: "Đã tạo đề xuất hành động nội bộ." },
    },

    lexicon: {
      page_title: {
        en: "06_LEXICON // Keyword Library — VoC Insight Engine",
        vi: "06_LEXICON // Thư Viện Từ Ngữ Hệ Thống",
      },
      h1: { en: "System Keyword Library Configuration", vi: "Cấu Hình Thư Viện Từ Ngữ Hệ Thống" },
      subtitle: {
        en: "Manage keywords for priority flags, 6 theme groups, and sentiment hints. Applies immediately to new analyses.",
        vi: "Quản lý từ khóa nhận diện cờ ưu tiên, 6 nhóm chủ đề và gợi ý cảm xúc tiếng Việt. Áp dụng ngay cho các lần phân tích mới.",
      },
      btn_save: { en: "Save Lexicon Config", vi: "Lưu cấu hình thư viện" },
      save_title_ok: { en: "Save keyword library configuration", vi: "Lưu cấu hình thư viện từ ngữ" },
      save_title_locked: { en: "Only Reviewer or Admin can save", vi: "Chỉ Reviewer hoặc Admin được phép lưu" },
      ai_h2: { en: "Google Colab Pro AI Connection (Optional + Auto Fallback)", vi: "Kết nối AI từ Google Colab Pro (Tùy chọn + Tự động Fallback)" },
      ai_checking: { en: "Checking...", vi: "Đang kiểm tra..." },
      ai_sub: {
        en: "Text is always PII-masked (Phone, Email, National ID — SEC 03) before sending to Colab Pro. If Colab disconnects, the system automatically falls back to the keyword library below.",
        vi: "Văn bản luôn được che thông tin cá nhân (SĐT, Email, CCCD - SEC 03) trước khi gửi lên Colab Pro. Nếu Colab ngắt phiên, hệ thống tự chạy bằng thư viện từ ngữ bên dưới.",
      },
      ai_token_keep: { en: "Leave blank to keep existing token", vi: "Để trống nếu giữ nguyên token cũ" },
      ai_token_saved: { en: "Token saved ({masked}) — enter to replace", vi: "Đã lưu token ({masked}) — nhập để đổi" },
      ai_token_enter: { en: "Enter secret VOC_AI_TOKEN", vi: "Nhập mã bí mật VOC_AI_TOKEN" },
      ai_enable_label: { en: "Enable hybrid Colab Pro AI analysis", vi: "Bật phân tích kết hợp Colab Pro AI" },
      ai_save_btn: { en: "Save AI Config", vi: "Lưu cấu hình AI" },
      ai_check_btn: { en: "Check Connection", vi: "Kiểm tra kết nối" },
      ai_badge_on: { en: "COLAB AI ENABLED", vi: "ĐANG BẬT COLAB AI" },
      ai_badge_off: { en: "RULES ONLY", vi: "CHỈ DÙNG LUẬT TỪ KHÓA" },
      ai_badge_offline: { en: "OFFLINE (USING FALLBACK)", vi: "OFFLINE (DÙNG FALLBACK)" },
      ai_toast_saved: { en: "Saved Google Colab Pro connection settings.", vi: "Đã lưu cấu hình kết nối Google Colab Pro." },
      ai_toast_ok: { en: "Connected to Google Colab Pro successfully.", vi: "Kết nối Google Colab Pro thành công." },
      test_h2: { en: "Quick Feedback Sentence Tester", vi: "Kiểm thử nhanh câu phản hồi" },
      test_sub: {
        en: "Enter a sample sentence to see which keywords and rules match (works before or after saving).",
        vi: "Nhập thử một câu phản hồi tiếng Việt để kiểm tra hệ thống bắt từ khóa nào (kể cả khi chưa bấm lưu hoặc sau khi lưu).",
      },
      test_placeholder: { en: "e.g., Motor overheating, late delivery, and unclear quotation...", vi: "VD: Motor nóng bất thường, giao hàng trễ và báo giá chưa rõ ràng..." },
      test_btn: { en: "Run Test", vi: "Chạy kiểm thử" },
      test_empty_toast: { en: "Please enter a sentence to test.", vi: "Vui lòng nhập câu cần kiểm thử." },
      test_no_theme: { en: "No theme matched", vi: "Chưa khớp chủ đề" },
      test_sentiment: { en: "Sentiment hint: {val}", vi: "Cảm xúc gợi ý: {val}" },
      test_mode_rules: { en: "Mode: Keyword Rules", vi: "Chế độ: Luật từ khóa" },
      test_mode_fallback: { en: "AI error -> Rule fallback ({err})", vi: "AI lỗi -> Fallback luật ({err})" },
      themes_h2: { en: "Keywords for 6 Themes", vi: "Từ khóa theo 6 Chủ đề" },
      priority_h2: { en: "Priority Flag Keywords (Safety &amp; Service Interruption)", vi: "Từ khóa Cờ ưu tiên (An toàn &amp; Ngừng sản xuất)" },
      p_id_placeholder: { en: "ID (P13)", vi: "Mã (P13)" },
      p_group_safety: { en: "Safety (safety)", vi: "An toàn (safety)" },
      p_group_interruption: { en: "Service Interruption", vi: "Ngừng sản xuất" },
      p_kw_placeholder: { en: "New priority keyword...", vi: "Từ khóa ưu tiên mới..." },
      p_add_btn: { en: "Add Rule", vi: "Thêm luật" },
      p_empty_toast: { en: "Please enter a priority keyword.", vi: "Vui lòng nhập từ khóa ưu tiên." },
      col_rule_id: { en: "Rule ID", vi: "Mã luật" },
      col_group: { en: "Group", vi: "Nhóm" },
      col_keyword: { en: "Keyword", vi: "Từ khóa" },
      col_action: { en: "Action", vi: "Thao tác" },
      p_empty_table: { en: "No priority rules configured.", vi: "Chưa có luật ưu tiên nào." },
      sentiment_h2: { en: "Sentiment Hint Keywords", vi: "Từ khóa gợi ý Cảm xúc" },
      neg_hints_title: { en: "Negative Keywords", vi: "Từ khóa Tiêu cực" },
      pos_hints_title: { en: "Positive Keywords", vi: "Từ khóa Tích cực" },
      kw_count: { en: "{n} keywords", vi: "{n} từ khóa" },
      no_keywords: { en: "No keywords yet.", vi: "Chưa có từ khóa nào." },
      del_kw_title: { en: "Remove keyword", vi: "Xóa từ khóa" },
      add_kw_for: { en: "Add keyword for \"{name}\"...", vi: "Thêm từ khóa cho \"{name}\"..." },
      toast_lex_saved: { en: "Saved keyword library configuration.", vi: "Đã lưu cấu hình thư viện từ ngữ vào hệ thống." },
    },

    customer: {
      page_title: {
        en: "Customer Feedback Portal // SongNhat Vietnam",
        vi: "Cổng Tiếp Nhận Phản Hồi Khách Hàng // SongNhat Vietnam",
      },
      tag: { en: "SONGNHAT VIETNAM // SUPPORT & SURVEY", vi: "SONGNHAT VIETNAM // HỖ TRỢ & KHẢO SÁT" },
      h1: { en: "Submit Feedback &amp; Service Rating", vi: "Gửi Phản Hồi &amp; Đánh Giá Dịch Vụ" },
      subtitle: {
        en: "Your feedback helps SongNhat improve product quality, delivery schedules, and technical support.",
        vi: "Ý kiến của Quý khách giúp SongNhat nâng cao chất lượng sản phẩm, tiến độ giao hàng và dịch vụ kỹ thuật.",
      },
      form_h2: { en: "Feedback Details", vi: "Thông tin phản hồi" },
      tab_case: { en: "Support Request / Issue", vi: "Phản ánh / Yêu cầu hỗ trợ" },
      tab_survey: { en: "Satisfaction Survey (NPS)", vi: "Khảo sát mức độ hài lòng (NPS)" },
      name_label: { en: "Customer / Company Name", vi: "Tên khách hàng / Doanh nghiệp" },
      name_placeholder: { en: "e.g., Minh Phat Mechanical Co., Ltd.", vi: "VD: Công ty TNHH Cơ Khí Minh Phát" },
      cust_id_label: { en: "Customer ID (optional)", vi: "Mã khách hàng (nếu có)" },
      case_id_label: { en: "Order / Support Ticket ID", vi: "Mã đơn hàng / Phiếu hỗ trợ" },
      channel_label: { en: "Contact Channel", vi: "Kênh liên hệ" },
      ch_portal: { en: "Customer Portal (Web)", vi: "Cổng khách hàng (Web)" },
      ch_email: { en: "Support Email", vi: "Email hỗ trợ" },
      ch_hotline: { en: "Customer Care Hotline", vi: "Tổng đài CSKH" },
      product_label: { en: "Product / Equipment ID", vi: "Sản phẩm / Mã thiết bị" },
      site_label: { en: "Location / Plant (Site)", vi: "Địa điểm / Nhà máy (Site)" },
      site_placeholder: { en: "e.g., VSIP Binh Duong Industrial Park", vi: "VD: KCN VSIP Bình Dương" },
      nps_question: {
        en: "How likely are you to recommend SongNhat to a partner? (0 = Not likely, 10 = Very likely)",
        vi: "Quý khách có sẵn sàng giới thiệu SongNhat cho đối tác khác? (0 = Không, 10 = Rất sẵn sàng)",
      },
      details_label: { en: "Detailed Description", vi: "Nội dung chi tiết" },
      details_placeholder: {
        en: "Describe equipment condition, delivery timeline, quotation clarity, or your service experience...",
        vi: "Mô tả tình trạng thiết bị, tiến độ giao hàng, chất lượng báo giá hoặc trải nghiệm dịch vụ của Quý khách...",
      },
      submit_btn: { en: "Submit Feedback", vi: "Gửi phản hồi" },
      commit_h2: { en: "Service Commitment", vi: "Cam kết tiếp nhận" },
      commit_li1: {
        en: "Every submission receives a unique tracking ID immediately.",
        vi: "Mọi phản ánh được cấp mã theo dõi riêng ngay sau khi gửi.",
      },
      commit_li2: {
        en: "Operational or equipment safety issues are prioritized for engineering review.",
        vi: "Các vấn đề liên quan đến vận hành hoặc an toàn thiết bị được chuyển ưu tiên đến bộ phận kỹ thuật.",
      },
      commit_li3: {
        en: "Your personal details and identifiers are protected under internal data policies.",
        vi: "Thông tin cá nhân và mã định danh của Quý khách được bảo mật theo chính sách dữ liệu nội bộ.",
      },
      history_h2: { en: "Submitted in This Session", vi: "Phiếu đã gửi trong phiên" },
      history_empty: { en: "No feedback submitted yet.", vi: "Chưa có phản hồi nào được gửi." },
      badge_survey: { en: "NPS Survey", vi: "Khảo sát NPS" },
      badge_case: { en: "Support Ticket", vi: "Phiếu hỗ trợ" },
      badge_score: { en: "Score: {n}/10", vi: "Điểm: {n}/10" },
      toast_empty: { en: "Please enter your feedback.", vi: "Vui lòng nhập nội dung phản hồi." },
      toast_failed: { en: "Failed to submit feedback.", vi: "Gửi phản hồi thất bại." },
      toast_thanks: { en: "Thank you! Tracking ID: {id}", vi: "Cảm ơn Quý khách! Mã tiếp nhận: {id}" },
      receipt_title: { en: "Feedback received successfully", vi: "Đã tiếp nhận phản hồi thành công" },
      receipt_body: {
        en: "Your tracking ID: <span class=\"mono\">{id}</span>. Thank you for sharing your feedback with SongNhat Vietnam.",
        vi: "Mã theo dõi của Quý khách: <span class=\"mono\">{id}</span>. Cảm ơn Quý khách đã gửi ý kiến tới SongNhat Việt Nam.",
      },
      rating_only_text: { en: "(Rating {n}/10)", vi: "(Đánh giá {n}/10)" },
    },
  };

  function resolveEntry(key) {
    const parts = String(key || "").split(".");
    let cur = VOC_I18N;
    for (const p of parts) {
      if (!cur || typeof cur !== "object") return null;
      cur = cur[p];
    }
    return cur && typeof cur === "object" && "en" in cur && "vi" in cur ? cur : null;
  }

  function interpolate(str, params) {
    if (!params) return str;
    return String(str).replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
  }

  function getLang() {
    const attr = document.documentElement.getAttribute("data-lang");
    if (VALID_LANGS.has(attr)) return attr;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (VALID_LANGS.has(saved)) return saved;
    } catch (_) {}
    return DEFAULT_LANG;
  }

  function biText(en, vi) {
    const mode = getLang();
    if (mode === "en") return en;
    if (mode === "vi") return vi;
    return `${en} / ${vi}`;
  }

  function biHtml(en, vi, inline = false) {
    if (inline) {
      return `<span class="t-inline"><span class="t-en">${en}</span><span class="t-vi">${vi}</span></span>`;
    }
    return `<span class="t-en">${en}</span><span class="t-vi">${vi}</span>`;
  }

  function tText(key, params) {
    const entry = resolveEntry(key);
    if (!entry) return key;
    return biText(interpolate(entry.en, params), interpolate(entry.vi, params));
  }

  function tHtml(key, params, inline = false) {
    const entry = resolveEntry(key);
    if (!entry) return key;
    return biHtml(interpolate(entry.en, params), interpolate(entry.vi, params), inline);
  }

  function renderLangSwitcherHtml() {
    const cur = getLang();
    return `
      <select class="lang-select" data-lang-select aria-label="Language mode">
        <option value="en" ${cur === "en" ? "selected" : ""}>1. EN</option>
        <option value="vi" ${cur === "vi" ? "selected" : ""}>2. VI</option>
        <option value="bi" ${cur === "bi" ? "selected" : ""}>3. EN / VI</option>
      </select>
    `;
  }

  function syncSwitcherButtons() {
    const cur = getLang();
    document.querySelectorAll("[data-lang-select]").forEach((sel) => {
      if (sel.value !== cur) sel.value = cur;
    });
    document.querySelectorAll("[data-set-lang]").forEach((btn) => {
      const active = btn.dataset.setLang === cur;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function bindLangSwitchers(root = document) {
    root.querySelectorAll("[data-lang-select]").forEach((sel) => {
      if (sel.dataset.langBound === "1") return;
      sel.dataset.langBound = "1";
      sel.addEventListener("change", () => setLang(sel.value));
    });
    root.querySelectorAll("[data-set-lang]").forEach((btn) => {
      if (btn.dataset.langBound === "1") return;
      btn.dataset.langBound = "1";
      btn.addEventListener("click", () => setLang(btn.dataset.setLang));
    });
    syncSwitcherButtons();
  }

  function applyI18n(root = document) {
    const titleKey = document.documentElement.getAttribute("data-i18n-page-title");
    if (titleKey) {
      document.title = tText(titleKey);
    }

    root.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      const inline = el.hasAttribute("data-i18n-inline");
      if (el.tagName === "OPTION") {
        el.textContent = tText(key);
      } else {
        el.innerHTML = tHtml(key, null, inline);
      }
    });

    root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.setAttribute("placeholder", tText(el.getAttribute("data-i18n-placeholder")));
    });

    root.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.setAttribute("title", tText(el.getAttribute("data-i18n-title")));
    });
  }

  function setLang(mode, silent = false) {
    const next = VALID_LANGS.has(mode) ? mode : DEFAULT_LANG;
    document.documentElement.setAttribute("data-lang", next);
    document.documentElement.setAttribute("lang", next === "vi" ? "vi" : "en");
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (_) {}
    syncSwitcherButtons();
    applyI18n(document);
    if (!silent) {
      window.dispatchEvent(new CustomEvent("voc:langchange", { detail: { lang: next } }));
    }
  }

  function onLangChange(cb) {
    if (typeof cb === "function") {
      window.addEventListener("voc:langchange", (e) => cb(e.detail && e.detail.lang));
    }
  }

  // Initialize immediately so CSS hides non-active language before first paint
  let initial = DEFAULT_LANG;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (VALID_LANGS.has(saved)) initial = saved;
  } catch (_) {}
  document.documentElement.setAttribute("data-lang", initial);
  document.documentElement.setAttribute("lang", initial === "vi" ? "vi" : "en");

  window.VOC_I18N = VOC_I18N;
  window.getLang = getLang;
  window.setLang = setLang;
  window.tText = tText;
  window.tHtml = tHtml;
  window.biText = biText;
  window.biHtml = biHtml;
  window.applyI18n = applyI18n;
  window.renderLangSwitcherHtml = renderLangSwitcherHtml;
  window.bindLangSwitchers = bindLangSwitchers;
  window.onLangChange = onLangChange;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      applyI18n(document);
      bindLangSwitchers(document);
    });
  } else {
    applyI18n(document);
    bindLangSwitchers(document);
  }
})();
