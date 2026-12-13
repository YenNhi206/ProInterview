import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import prompt_versions as pv  # noqa: E402


class PromptVersionsTest(unittest.TestCase):
    def tearDown(self):
        pv.prompt_versions.cache_clear()

    def test_fingerprint_shape_and_modules(self):
        data = pv.prompt_versions()
        self.assertRegex(data["fingerprint"], r"^cvp-[0-9a-f]{12}$")
        self.assertEqual(set(data["modules"]), set(pv.PROMPT_MODULES))
        self.assertNotIn("missing", data["modules"].values())

    def test_fingerprint_changes_with_module_text(self):
        original = pv._HERE
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            for name in pv.PROMPT_MODULES:
                (tmp_path / f"{name}.py").write_text("PROMPT = 'a'\n", encoding="utf-8")
            pv._HERE = tmp_path
            try:
                pv.prompt_versions.cache_clear()
                first = pv.prompt_versions()["fingerprint"]

                (tmp_path / "scorer.py").write_text("PROMPT = 'b'\n", encoding="utf-8")
                pv.prompt_versions.cache_clear()
                second = pv.prompt_versions()["fingerprint"]
                self.assertNotEqual(first, second)

                # Xuống dòng Windows không đổi dấu vân tay.
                (tmp_path / "scorer.py").write_bytes(b"PROMPT = 'b'\r\n")
                pv.prompt_versions.cache_clear()
                self.assertEqual(pv.prompt_versions()["fingerprint"], second)
            finally:
                pv._HERE = original


if __name__ == "__main__":
    unittest.main()
