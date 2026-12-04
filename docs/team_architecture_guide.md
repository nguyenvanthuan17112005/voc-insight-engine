# Kiến trúc Mở rộng & Phân chia Module cho Đội ngũ AI-12

Tài liệu này hướng dẫn các thành viên nhóm (theo lộ trình 15 tuần / 8 vai trò trong RFP SongNhat) cách phát triển song song mà không xung đột mã nguồn.

## 1. Cấu trúc Module & Trách nhiệm

| Module / Thư mục | Vai trò phụ trách | Nhiệm vụ chính |
|---|---|---|
| `src/voc/` | Backend + AI/NLP M1 | Schema validator (`validator.py`), đếm đơn vị (`counting.py`), CLI. |
| `5_layer_core/1_controlled_intake/` | Backend + AI/NLP M1 | Gatekeeper 3 schemas, tách câu & che PII, hàng đợi quarantine. |
| `5_layer_core/2_nlp_classification/` | AI/NLP Eng M2 & M3 | Taxonomy v1, bộ phân loại baseline (`DeterministicLexiconClassifier`), benchmark AT-01/02/03. |
| `5_layer_core/3_measurement_service/` | Backend + AI/NLP M1 | SQLite `measurement_store.db`, truy vấn đếm xác định, tính NPS khảo sát (ANL-07). |
| `5_layer_core/4_insight_workspace/` | Backend + AI/NLP M2 | Tổng hợp `report_bundle.json`, liên kết ngược claim → evidence. |
| `5_layer_core/5_human_review_governance/` | Backend + QA Ops | `GovernanceEngine`: trạng thái báo cáo, Audit Trail (`reviewer_corrections.jsonl`), Action Register. |
| `src/voc_app/ai_providers.py` | AI/NLP Eng M2 & M3 | **Cổng tích hợp AI linh hoạt**: Local Lexicon, Ollama Local LLM, Colab Pro PhoBERT checkpoint (`models/phobert_voc/`), External OpenAI-compatible API. |
| `src/voc_app/service.py` & `app.py` | Backend Eng (BE1 & BE2) | REST API Flask, phân quyền RBAC 3 vai trò (`admin`, `reviewer`, `viewer`), điều phối batch ingest. |
| `src/voc_app/static/` | Frontend Eng | Giao diện chuẩn ByteVox Echo (`index.html`, `styles.css`, `app.js`). |
| `tests/` | QA & Review Ops | Unit tests lõi (12 tests) + API & Isolated Mutation regression tests (`test_voc_app.py`). |

## 2. Hướng dẫn Tích hợp Model Huấn luyện trên Colab Pro hoặc Local LLM

1. **Huấn luyện PhoBERT trên Colab Pro**:
   - Export mô hình (`config.json`, `model.safetensors` hoặc `pytorch_model.bin`, `tokenizer*`) về thư mục `models/phobert_voc/` ở gốc dự án.
   - `AIProviderRegistry` trong `src/voc_app/ai_providers.py` sẽ tự động phát hiện và chuyển trạng thái `phobert_colab` sang **ONLINE**.
2. **Chạy LLM Local bằng Ollama**:
   - Cài đặt và chạy Ollama tại `http://127.0.0.1:11434`, kéo model tiếng Việt (ví dụ `ollama pull qwen2.5:3b`).
   - Có thể đổi model qua biến môi trường `OLLAMA_MODEL`.
3. **Tích hợp AI API ngoài (tùy chọn)**:
   - Thiết lập `VOC_AI_API_URL`, `VOC_AI_API_KEY`, `VOC_AI_MODEL`.
   - Hệ thống tự động giới hạn `max_tokens: 600` theo đúng ràng buộc ngân sách token của RFP và **luôn giữ nguyên bộ quét cờ an toàn xác định (ANL-05)** độc lập với độ tự tin của mô hình.
