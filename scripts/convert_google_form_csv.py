"""[RFP: DAT 01 / ANL 07] CLI wrapper to convert Google Forms CSV export into VoC `survey_response` schema."""
import argparse
from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parents[1]
SRC_DIR = ROOT_DIR / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from voc.google_forms import convert_google_form_csv_text  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description="Convert Google Forms CSV export to VoC survey_response CSV.")
    parser.add_argument("--input", required=True, help="Path to CSV exported from Google Forms/Sheets")
    parser.add_argument("--output", required=True, help="Path to output VoC survey_response CSV")
    parser.add_argument("--scale", default="0-10", choices=["0-10", "1-5"], help="Rating scale (0-10 NPS or 1-5 CSAT)")
    parser.add_argument("--question-id", default="Q_NPS_01", help="Question ID for survey_response schema")
    args = parser.parse_args()

    raw = Path(args.input).read_text(encoding="utf-8-sig")
    out_csv, count = convert_google_form_csv_text(raw, rating_scale=args.scale, question_id=args.question_id)
    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(out_csv, encoding="utf-8")
    print(f"Converted {count} Google Form rows -> {args.output} (schema: survey_response, scale: {args.scale})")


if __name__ == "__main__":
    main()
