"""Flask application for SongNhat Voice of Customer Insight Engine."""

from __future__ import annotations

import csv
import io
import json
import os
from pathlib import Path
from typing import Optional

from flask import Flask, Response, jsonify, request, send_from_directory

from voc_app.service import VocService


def create_app(project_root: Optional[Path] = None) -> Flask:
    static_dir = Path(__file__).resolve().parent / "static"
    app = Flask(__name__, static_folder=str(static_dir), static_url_path="/static")
    app.json.ensure_ascii = False
    svc = VocService(project_root=project_root)

    def current_role() -> str:
        return request.headers.get("X-Voc-Role") or request.args.get("role", "admin")

    @app.get("/")
    def index() -> Response:
        return send_from_directory(str(static_dir), "index.html")

    @app.get("/api/health")
    def health() -> Response:
        return jsonify({"status": "ok", "service": "songnhat-voc-insight-engine"})

    @app.get("/api/overview")
    def api_overview() -> Response:
        data = svc.get_overview(
            role=current_role(),
            channel=request.args.get("channel", "all"),
            site=request.args.get("site", "all"),
            product_id=request.args.get("product_id", "all"),
            period=request.args.get("period", "all"),
        )
        return jsonify(data)

    @app.get("/api/explorer")
    def api_explorer() -> Response:
        data = svc.search_explorer(
            role=current_role(),
            channel=request.args.get("channel", "all"),
            site=request.args.get("site", "all"),
            product_id=request.args.get("product_id", "all"),
            theme_id=request.args.get("theme_id", "all"),
            sentiment=request.args.get("sentiment", "all"),
            period=request.args.get("period", "all"),
            priority_only=request.args.get("priority_only", "false").lower() == "true",
            needs_review_only=request.args.get("needs_review_only", "false").lower() == "true",
            q=request.args.get("q", ""),
            page=max(1, int(request.args.get("page", 1))),
            page_size=min(100, max(1, int(request.args.get("page_size", 25)))),
        )
        return jsonify(data)

    @app.get("/api/item/<record_id>")
    def api_item_detail(record_id: str) -> Response:
        item = svc.get_item_detail(record_id, role=current_role())
        if item is None:
            return jsonify({"error": "Record not found or access denied"}), 404
        return jsonify(item)

    @app.delete("/api/item/<record_id>")
    def api_item_delete(record_id: str) -> Response:
        try:
            return jsonify(svc.delete_record(record_id, role=current_role()))
        except PermissionError as exc:
            return jsonify({"error": str(exc)}), 403
        except KeyError as exc:
            return jsonify({"error": str(exc)}), 404

    @app.get("/api/review/queue")
    def api_review_queue() -> Response:
        mode = request.args.get("mode", "needs_review")
        limit = min(200, max(1, int(request.args.get("limit", 50))))
        return jsonify(svc.get_review_queue(role=current_role(), filter_mode=mode, limit=limit))

    @app.post("/api/review/decision")
    def api_review_decision() -> Response:
        body = request.get_json(silent=True) or {}
        try:
            res = svc.submit_review_decision(
                record_id=str(body.get("record_id", "")),
                decision=str(body.get("decision", "")),
                reviewer=str(body.get("reviewer", "VoC_Staff")),
                new_theme_id=body.get("new_theme_id"),
                new_sentiment=body.get("new_sentiment"),
                reason=str(body.get("reason", "")),
                role=current_role(),
            )
            return jsonify(res)
        except PermissionError as exc:
            return jsonify({"error": str(exc)}), 403
        except KeyError as exc:
            return jsonify({"error": str(exc)}), 404
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

    @app.get("/api/intake")
    def api_intake() -> Response:
        return jsonify(svc.get_intake_status())

    @app.post("/api/intake/validate")
    def api_intake_validate() -> Response:
        schema_name = request.form.get("schema") or (request.get_json(silent=True) or {}).get("schema", "service_case_feedback")
        if "file" in request.files:
            csv_text = request.files["file"].read().decode("utf-8", errors="replace")
        else:
            body = request.get_json(silent=True) or {}
            csv_text = str(body.get("csv_text", ""))
        if not csv_text.strip():
            return jsonify({"error": "CSV content is empty"}), 400
        try:
            return jsonify(svc.validate_uploaded_csv(csv_text, schema_name))
        except Exception as exc:
            return jsonify({"error": str(exc)}), 400

    @app.get("/api/reports")
    def api_reports() -> Response:
        return jsonify(svc.get_reports())

    @app.post("/api/reports/generate")
    def api_reports_generate() -> Response:
        try:
            return jsonify(svc.generate_new_report(role=current_role()))
        except PermissionError as exc:
            return jsonify({"error": str(exc)}), 403

    @app.post("/api/reports/<report_id>/transition")
    def api_report_transition(report_id: str) -> Response:
        body = request.get_json(silent=True) or {}
        try:
            entry = svc.transition_report(
                report_id=report_id,
                new_status=str(body.get("status", "")),
                named_owner=str(body.get("named_owner", "")),
                reason=str(body.get("reason", "")),
                role=current_role(),
            )
            return jsonify(entry)
        except PermissionError as exc:
            return jsonify({"error": str(exc)}), 403
        except KeyError as exc:
            return jsonify({"error": str(exc)}), 404
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

    @app.get("/api/reports/export")
    def api_reports_export() -> Response:
        fmt = request.args.get("format", "json").lower()
        data = svc.get_reports()
        bundle = data.get("latest_bundle", {})
        if fmt == "md":
            md_path = svc.workspace_dir / "draft_report.md"
            content = md_path.read_text(encoding="utf-8") if md_path.exists() else "# No report"
            return Response(
                content,
                mimetype="text/markdown; charset=utf-8",
                headers={"Content-Disposition": "attachment; filename=songnhat_voc_report.md"},
            )
        if fmt == "csv":
            out = io.StringIO()
            writer = csv.writer(out)
            writer.writerow(["claim_id", "claim_type", "statement", "evidence_record_ids"])
            for c in bundle.get("claims", []):
                ev_ids = ";".join(e.get("record_id", "") for e in c.get("evidence_links", []))
                writer.writerow([c.get("claim_id"), c.get("claim_type"), c.get("statement"), ev_ids])
            return Response(
                out.getvalue(),
                mimetype="text/csv; charset=utf-8",
                headers={"Content-Disposition": "attachment; filename=songnhat_voc_claims.csv"},
            )
        return Response(
            json.dumps(bundle, ensure_ascii=False, indent=2),
            mimetype="application/json; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=songnhat_voc_report.json"},
        )

    @app.get("/api/actions")
    def api_actions() -> Response:
        return jsonify({"actions": svc.get_actions()})

    @app.post("/api/actions")
    def api_actions_create() -> Response:
        body = request.get_json(silent=True) or {}
        try:
            act = svc.create_action(
                theme_id=str(body.get("theme_id", "")),
                proposal=str(body.get("proposal", "")),
                owner=str(body.get("owner", "")),
                evidence_record_id=str(body.get("evidence_record_id", "")),
                role=current_role(),
            )
            return jsonify(act), 201
        except PermissionError as exc:
            return jsonify({"error": str(exc)}), 403

    @app.patch("/api/actions/<action_id>")
    def api_actions_update(action_id: str) -> Response:
        body = request.get_json(silent=True) or {}
        try:
            act = svc.update_action(
                action_id=action_id,
                decision=str(body.get("decision", "")),
                outcome_note=str(body.get("outcome_note", "")),
                role=current_role(),
            )
            return jsonify(act)
        except PermissionError as exc:
            return jsonify({"error": str(exc)}), 403
        except (KeyError, ValueError) as exc:
            return jsonify({"error": str(exc)}), 400

    @app.get("/api/governance")
    def api_governance() -> Response:
        return jsonify(svc.get_governance_info())

    @app.get("/api/ai/providers")
    def api_ai_providers() -> Response:
        return jsonify({"providers": svc.get_ai_providers()})

    @app.post("/api/copilot/ask")
    def api_copilot_ask() -> Response:
        from voc_app.copilot import answer_copilot_query

        body = request.get_json(silent=True) or {}
        try:
            return jsonify(
                answer_copilot_query(
                    str(body.get("question", "")),
                    svc,
                    role=current_role(),
                    history=body.get("history") if isinstance(body.get("history"), list) else None,
                )
            )
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

    @app.get("/api/intelligence/summary")
    def api_intelligence_summary() -> Response:
        from voc_app.copilot import get_intelligence_summary

        return jsonify(get_intelligence_summary(svc, role=current_role()))

    @app.post("/api/ai/analyze")
    def api_ai_analyze() -> Response:
        body = request.get_json(silent=True) or {}
        try:
            res = svc.analyze_text_live(
                text=str(body.get("text", "")),
                provider_id=str(body.get("provider_id", "lexicon_baseline")),
            )
            return jsonify(res)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except RuntimeError as exc:
            return jsonify({"error": str(exc)}), 503

    @app.post("/api/intake/ingest")
    def api_intake_ingest() -> Response:
        schema_name = request.form.get("schema") or (request.get_json(silent=True) or {}).get("schema", "service_case_feedback")
        provider_id = request.form.get("provider_id") or (request.get_json(silent=True) or {}).get("provider_id", "lexicon_baseline")
        if "file" in request.files:
            csv_text = request.files["file"].read().decode("utf-8", errors="replace")
        else:
            body = request.get_json(silent=True) or {}
            csv_text = str(body.get("csv_text", ""))
        if not csv_text.strip():
            return jsonify({"error": "CSV content is empty"}), 400
        try:
            return jsonify(
                svc.ingest_csv_batch(
                    csv_text=csv_text,
                    schema_name=schema_name,
                    provider_id=provider_id,
                    role=current_role(),
                )
            )
        except PermissionError as exc:
            return jsonify({"error": str(exc)}), 403
        except Exception as exc:
            return jsonify({"error": str(exc)}), 400

    return app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5050"))
    app = create_app()
    app.run(host="127.0.0.1", port=port, debug=False)
