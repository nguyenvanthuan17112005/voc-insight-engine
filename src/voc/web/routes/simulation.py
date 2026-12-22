"""Các route tạo dữ liệu giả để chạy thử. Chỉ mở ở chế độ demo, không bao giờ trên bản vận hành thật."""
from http import HTTPStatus

from ...ai_client import generate_sim_text_bank, load_ai_config
from ...auth import demo_accounts_enabled, external_calls_allowed
from ...schemas import SCHEMAS
from ...simulator import (
    SIM_FILE_PREFIX,
    generate_simulation_bundle,
    list_presets,
    load_sim_text_bank,
    save_sim_text_bank,
    summarize_sim_text_bank,
)

DEMO_ONLY_MESSAGE = "Chỉ tạo được dữ liệu giả khi hệ thống chạy ở chế độ demo."


def _demo_only(func):
    def wrapped(handler, payload, user):
        if not demo_accounts_enabled():
            handler._send_json(HTTPStatus.FORBIDDEN, {"error": DEMO_ONLY_MESSAGE})
            return
        func(handler, payload, user)

    return wrapped


def _ai_ready(config_dir):
    return external_calls_allowed() and bool(load_ai_config(config_dir)["colab_url"])


def handle_sim_presets(handler, query, user):
    store = handler.store
    handler._send_json(
        HTTPStatus.OK,
        {
            "enabled": demo_accounts_enabled(),
            "presets": list_presets(),
            "simulated_records": store.count_simulated_records(),
            "text_bank": summarize_sim_text_bank(load_sim_text_bank(store.config_dir)),
            "ai_ready": _ai_ready(store.config_dir),
        },
    )


@_demo_only
def handle_sim_preview(handler, body, user):
    bundle = generate_simulation_bundle(body, config_dir=handler.store.config_dir)
    handler._send_json(HTTPStatus.OK, {k: bundle[k] for k in ("config", "stats", "preview", "disclaimer")})


@_demo_only
def handle_sim_download(handler, query, user):
    params = {k: v[0] for k, v in query.items() if v}
    schema_name = params.pop("schema", "")
    if schema_name not in SCHEMAS:
        raise ValueError(f"Loại dữ liệu không hợp lệ: {schema_name}")
    bundle = generate_simulation_bundle(params, config_dir=handler.store.config_dir)
    handler._send_bytes(
        bundle["csvs"][schema_name].encode("utf-8-sig"),
        "text/csv; charset=utf-8",
        filename=f"{SIM_FILE_PREFIX}{bundle['config']['seed']}_{schema_name}.csv",
    )


@_demo_only
def handle_sim_inject(handler, body, user):
    store = handler.store
    bundle = generate_simulation_bundle(body, config_dir=store.config_dir)
    seed = bundle["config"]["seed"]
    results = [
        {
            "schema": schema_name,
            **store.ingest_csv_text(
                csv_text, schema_name, source_name=f"{SIM_FILE_PREFIX}{seed}_{schema_name}.csv", actor=user["username"]
            ),
        }
        for schema_name, csv_text in bundle["csvs"].items()
        if bundle["stats"]["by_schema"][schema_name]
    ]
    summary = {
        key: sum(int((r.get("manifest") or {}).get(key, 0) or 0) for r in results)
        for key in ("received", "accepted", "quarantined", "duplicate_retries")
    }
    store.audit(user["username"], user["role"], "sim.inject", "simulation", str(seed), 201, summary)
    handler._send_json(HTTPStatus.CREATED, {"config": bundle["config"], "results": results, "summary": summary})


def handle_sim_delete(handler, body, user):
    """Không giới hạn ở chế độ demo: lúc chuyển sang dùng thật chính là lúc cần dọn dữ liệu giả."""
    if body.get("confirm") != "XOA":
        raise ValueError('Cần gửi kèm confirm: "XOA" để xóa dữ liệu giả.')
    handler._send_json(HTTPStatus.OK, handler.store.delete_simulated_data(actor=user["username"], role=user["role"]))


@_demo_only
def handle_sim_generate_bank(handler, body, user):
    store = handler.store
    if not _ai_ready(store.config_dir):
        handler._send_json(HTTPStatus.CONFLICT, {"error": "Chưa kết nối AI để viết câu. Hệ thống vẫn dùng được các câu có sẵn."})
        return
    try:
        raw_bank = generate_sim_text_bank(
            store.config_dir, count_per_bucket=body.get("count_per_bucket") or 3, style_notes=body.get("style_notes") or ""
        )
    except Exception:
        handler._send_json(HTTPStatus.BAD_GATEWAY, {"error": "AI không trả lời. Kiểm tra máy chủ AI còn chạy rồi thử lại."})
        return
    _, summary = save_sim_text_bank(raw_bank, config_dir=store.config_dir)
    samples = summary.pop("samples")
    store.audit(user["username"], user["role"], "sim.generate_bank", "simulation", "text_bank", 201, {"added": summary["added"]})
    handler._send_json(HTTPStatus.CREATED, {"text_bank": summary, "samples": samples})