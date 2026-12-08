# Báo cáo tái hiện, phân tích nguyên nhân gốc & khắc phục lỗi Test Flaky (`docs/evidence/flaky-fix.md`)

## 1. Tái hiện lỗi trong Stress Test 20 lần (trước sửa)
- Trong lần chạy stress test 20 lần đầu tiên (`docs/evidence/flaky-stress-20.log`), **RUN 1 PASS** và **RUN 2 FAIL** (`exit=1`, `52.41s`):
```text
FAIL: test_vn02_all_40_local_scenarios (test_evaluation_at.IndependentEvaluationTests.test_vn02_all_40_local_scenarios)
  File "C:\Users\maido\Downloads\voc-insight-engine-merged\tests\test_evaluation_at.py", line 110, in test_vn02_all_40_local_scenarios
    self.assertEqual(r2["manifest"]["duplicate_retries"], 1)
AssertionError: 0 != 1
```

## 2. Nguyên nhân gốc đã chứng minh
1. `ingest_single_feedback` trong `src/voc/store.py` (dòng 1086) tự động gán `"event_time": (payload.get("event_time") if "event_time" in payload else now) or ""` với `now = _utc_now()` (độ phân giải 1 giây, `timespec="seconds"`).
2. Hàm `compute_content_hash(row)` trong `src/voc/intake_controls.py` băm trường `"event_time"`.
3. Khi `test_vn02_all_40_local_scenarios` chạy kịch bản `idempotent_retry` (`r1 = store.ingest_single_feedback(sc)` rồi `r2 = store.ingest_single_feedback(sc)` với `sc` không có `event_time`), nếu đồng hồ hệ thống nhảy sang giây mới giữa `r1` và `r2`, `r1` và `r2` nhận 2 `event_time` khác nhau -> `content_hash` khác nhau -> `r2` bị phân loại nhầm thành `conflicting_duplicate_key` thay vì `duplicate_retries = 1` (gây `AssertionError: 0 != 1`). Đồng thời hành vi tự gán `now` vào `event_time` cũng vi phạm `DAT 07` ("ngày không rõ KHÔNG gán ngày nhập").
4. Ngoài ra, đã bổ sung tie-breaker `, rowid DESC` cho các truy vấn `ORDER BY created_at DESC` trong `src/voc/store.py` (`list_groups`, `batches`) và `self.thread.join(timeout=2)` trong `tests/test_merged_rfp_compliance.py`.

## 3. Khắc phục tận gốc
- Sửa `src/voc/store.py` dòng 1086 thành:
  `"event_time": (payload.get("event_time") or "").strip(),`
  (không tự gán `now` khi payload không cung cấp `event_time`).

## 4. Kết quả kiểm chứng 20 lần liên tiếp sau sửa (`POST-FIX 20-RUN VERIFICATION`)
Ghi chi tiết trong `docs/evidence/flaky-stress-20.log` (`Ran 54 tests` mỗi lần):
- Run 1–5: PASS (`54.94s`, `51.18s`, `53.95s`, `53.81s`, `52.74s`)
- Run 6–10: PASS (`55.44s`, `54.32s`, `54.7s`, `51.7s`, `54.04s`)
- Run 11–15: PASS (`52.48s`, `52.55s`, `55.37s`, `53.84s`, `52.61s`)
- Run 16–20: PASS (`55.52s`, `53.99s`, `52.83s`, `58.31s`, `57.1s`)

**Kết luận**: **Đã khắc phục tận gốc — 20/20 lần chạy liên tiếp PASS (`failed=0`)**.
