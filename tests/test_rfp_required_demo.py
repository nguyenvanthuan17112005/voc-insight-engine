"""RFP section 13 "Required demonstration": every scenario must hold on the demo data set."""

import shutil
import tempfile
import unittest
from pathlib import Path

from voc.demo_rfp import format_checks, run_required_demo
from voc.store import VocStore

ROOT = Path(__file__).resolve().parents[1]


class RfpRequiredDemoTests(unittest.TestCase):
    def test_all_required_demonstration_scenarios_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = Path(tmp) / "configs"
            cfg.mkdir()
            for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
                shutil.copy(ROOT / "configs" / fname, cfg / fname)
            store = VocStore(db_path=Path(tmp) / "demo.db", config_dir=cfg)
            checks = run_required_demo(store)
            self.assertEqual(len(checks), 13)
            failed = [c for c in checks if not c.passed]
            self.assertFalse(failed, format_checks(checks))


if __name__ == "__main__":
    unittest.main()
