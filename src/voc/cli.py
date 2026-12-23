"""CLI cho VoC Insight Engine.

Dùng:
    python -m voc.cli validate <csv_path> <schema_name>
    python -m voc.cli eval-at03 [--fixtures <jsonl_path>]
    python -m voc.cli evaluate --gold <jsonl_path> [--use-ai]
    python -m voc.cli label-sheet [--n 300] --out <file.csv> [--seed 42]
    python -m voc.cli label-check <file.csv>
    python -m voc.cli eval-human <file.csv> [--out <report.md>] [--bootstrap 200] [--holdout-retrain | --use-production-model] [--exclude-note "..."]
    python -m voc.cli retention [--raw-days 90] [--corpus-days 365] [--dry-run]
    python -m voc.cli review-rescan --db <db_path>
    python -m voc.cli backup --out <backup_dir>
    python -m voc.cli restore --backup <db_path> --target <db_path> [--ledger <json_path>]
    python -m voc.cli export-exit --out <output_dir>
    python -m voc.cli create-user --username <tên> --role analyst|reviewer|admin [--display-name "..."] [--db <db_path>] [--reset-password]
        (mật khẩu được hỏi khi chạy, hoặc lấy từ biến môi trường VOC_NEW_PASSWORD; không nhập trên dòng lệnh)
"""
import argparse
import getpass
import json
import os
import sqlite3
import sys

from .ai.label_tools import check_label_sheet, evaluate_human_labels, generate_label_sheet
from .auth import create_user, reset_password
from .counting import count_units
from .evaluation import evaluate_holdout_records, load_jsonl, run_default_at03_suite
from .operations import apply_retention, create_backup, export_portable_exit, restore_backup
from .store import VocStore
from .validator import validate_file


MIN_CLI_PASSWORD = 10


def _create_user_command(argv):
    parser = argparse.ArgumentParser(prog="voc.cli create-user")
    parser.add_argument("--username", required=True)
    parser.add_argument("--role", choices=["analyst", "reviewer", "admin"], default="analyst")
    parser.add_argument("--display-name", default="")
    parser.add_argument("--db", default=None)
    parser.add_argument("--reset-password", action="store_true", help="đặt lại mật khẩu cho tài khoản đã có")
    args = parser.parse_args(argv)
    password = os.environ.get("VOC_NEW_PASSWORD") or ""
    if not password:
        password = getpass.getpass("Mật khẩu mới: ")
        if getpass.getpass("Nhập lại: ") != password:
            print("Hai lần nhập không khớp.")
            return 1
    if len(password) < MIN_CLI_PASSWORD:
        print(f"Mật khẩu phải có ít nhất {MIN_CLI_PASSWORD} ký tự.")
        return 1
    store = VocStore(db_path=args.db) if args.db else VocStore()
    try:
        with store._connect() as conn:
            if args.reset_password:
                reset_password(conn, args.username, password)
            else:
                create_user(conn, args.username, password, args.role, args.display_name)
    except sqlite3.IntegrityError:
        print("Tài khoản đã có. Thêm --reset-password để đặt lại mật khẩu.")
        return 1
    except ValueError as exc:
        print(exc)
        return 1
    print("Đã đặt lại mật khẩu." if args.reset_password else f"Đã tạo tài khoản {args.username} ({args.role}).")
    return 0


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if not argv:
        print(__doc__)
        return 2

    cmd = argv[0]
    if cmd == "create-user":
        return _create_user_command(argv[1:])

    if cmd == "validate":
        if len(argv) != 3:
            print("Dùng: python -m voc.cli validate <csv_path> <schema_name>")
            return 2
        m = validate_file(argv[1], argv[2])
        print(json.dumps(m.summary(), ensure_ascii=False, indent=2))
        print(json.dumps(count_units(m.accepted_rows), ensure_ascii=False, indent=2))
        return 0 if m.reconcile() else 1

    if cmd == "eval-at03":
        parser = argparse.ArgumentParser(prog="voc.cli eval-at03")
        parser.add_argument("--fixtures", default=None)
        args = parser.parse_args(argv[1:])
        res = run_default_at03_suite(path=args.fixtures)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res.get("passed") else 1

    if cmd == "evaluate":
        parser = argparse.ArgumentParser(prog="voc.cli evaluate")
        parser.add_argument("--gold", required=True)
        parser.add_argument("--use-ai", action="store_true")
        args = parser.parse_args(argv[1:])
        records = load_jsonl(args.gold)
        res = evaluate_holdout_records(records, use_ai=args.use_ai)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if (res["at01"]["passed"] and res["at02"]["passed"]) else 1

    if cmd == "review-rescan":
        parser = argparse.ArgumentParser(prog="voc.cli review-rescan")
        parser.add_argument("--db", required=True)
        args = parser.parse_args(argv[1:])
        print(json.dumps(VocStore(db_path=args.db).rescan_review_queue(), ensure_ascii=False, indent=2))
        return 0

    if cmd == "label-sheet":
        parser = argparse.ArgumentParser(prog="voc.cli label-sheet")
        parser.add_argument("--n", type=int, default=300)
        parser.add_argument("--out", default="data/training/phieu_gan_nhan_300.csv")
        parser.add_argument("--seed", type=int, default=42)
        parser.add_argument("--db", default=None)
        args = parser.parse_args(argv[1:])
        res = generate_label_sheet(args.out, n=args.n, seed=args.seed, db_path=args.db)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    if cmd == "label-check":
        parser = argparse.ArgumentParser(prog="voc.cli label-check")
        parser.add_argument("csv_path")
        args = parser.parse_args(argv[1:])
        res = check_label_sheet(args.csv_path)
        leak = res.get("leakage") or {}
        print(
            f"Rò rỉ tập test: {leak.get('leaked_test_count', 0)}/{leak.get('total_test', 0)} "
            "câu trùng nguồn huấn luyện"
        )
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res["valid"] else 1

    if cmd == "eval-human":
        parser = argparse.ArgumentParser(prog="voc.cli eval-human")
        parser.add_argument("csv_path")
        parser.add_argument("--out", default=None)
        parser.add_argument("--bootstrap", type=int, default=200)
        mode_grp = parser.add_mutually_exclusive_group()
        mode_grp.add_argument("--holdout-retrain", dest="holdout_retrain", action="store_true", default=True)
        mode_grp.add_argument("--use-production-model", dest="holdout_retrain", action="store_false")
        parser.add_argument("--exclude-note", default="câu do nhân viên viết")
        parser.add_argument("--split", choices=["train", "test"], default="test")
        args = parser.parse_args(argv[1:])
        res = evaluate_human_labels(
            args.csv_path,
            out_path=args.out,
            n_bootstrap=args.bootstrap,
            holdout_retrain=args.holdout_retrain,
            exclude_note=args.exclude_note,
            split=args.split,
        )
        if res.get("production_warning"):
            print(f"CẢNH BÁO MÔ HÌNH: {res['production_warning']}")
        if res.get("warning"):
            print(f"CẢNH BÁO: {res['warning']}")
        print(json.dumps({k: v for k, v in res.items() if k != "modes"}, ensure_ascii=False, indent=2))
        print(json.dumps({
            m: {
                "theme_macro_f1": res["modes"][m]["theme_macro_f1"],
                "theme_min_f1": res["modes"][m]["theme_min_f1"],
                "aspect_sentiment_e2e_macro_f1": res["modes"][m]["aspect_sentiment_e2e_macro_f1"],
                "ci_95": res["modes"][m]["ci_95"],
            }
            for m in ("rules_only", "model_only", "hybrid")
        }, ensure_ascii=False, indent=2))
        return 0

    if cmd == "retention":
        parser = argparse.ArgumentParser(prog="voc.cli retention")
        parser.add_argument("--db", default=None)
        parser.add_argument("--raw-days", type=int, default=90)
        parser.add_argument("--corpus-days", type=int, default=365)
        parser.add_argument("--dry-run", action="store_true")
        args = parser.parse_args(argv[1:])
        store = VocStore(db_path=args.db)
        res = apply_retention(store, raw_days=args.raw_days, corpus_days=args.corpus_days, dry_run=args.dry_run, actor="cli_admin")
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    if cmd == "backup":
        parser = argparse.ArgumentParser(prog="voc.cli backup")
        parser.add_argument("--db", default=None)
        parser.add_argument("--out", required=True)
        args = parser.parse_args(argv[1:])
        store = VocStore(db_path=args.db)
        res = create_backup(store, backup_dir=args.out, actor="cli_admin")
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    if cmd == "restore":
        parser = argparse.ArgumentParser(prog="voc.cli restore")
        parser.add_argument("--backup", required=True)
        parser.add_argument("--target", required=True)
        parser.add_argument("--ledger", default=None)
        args = parser.parse_args(argv[1:])
        res = restore_backup(args.backup, args.target, protected_ledger_path=args.ledger, actor="cli_admin")
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    if cmd == "export-exit":
        parser = argparse.ArgumentParser(prog="voc.cli export-exit")
        parser.add_argument("--db", default=None)
        parser.add_argument("--out", required=True)
        parser.add_argument("--no-zip", action="store_true")
        args = parser.parse_args(argv[1:])
        store = VocStore(db_path=args.db)
        res = export_portable_exit(store, output_dir=args.out, actor="cli_admin", create_zip=not args.no_zip)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    print(__doc__)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
