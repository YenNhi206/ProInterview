"""Phân tích chi tiết CV + JD nhận tệp TXT / DOCX, không chỉ PDF (JD dán chữ ở So sánh CV gửi sang dạng jd.txt)."""
import io
import os
import sys
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

JD = "Senior Frontend Engineer (React/TypeScript)\r\nYêu cầu: React, TypeScript, Jest, Git."
CV_PDF = next((Path(__file__).resolve().parent / "fixtures").rglob("cv_frontend_en.pdf"))


def docx(text):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("word/document.xml", f"<w:document><w:body><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:body></w:document>")
    return buf.getvalue()


class TestAnalyzeUpload(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from fastapi.testclient import TestClient
        import main

        cls.client = TestClient(main.app)

    def analyze(self, resume, jd):
        return self.client.post("/analyze", files={"resume": resume, "jd": jd})

    def test_pdf_cv_with_txt_jd(self):
        res = self.analyze((CV_PDF.name, CV_PDF.read_bytes()), ("jd.txt", JD.encode("utf-8")))
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertIn("Yêu cầu: React", body["jd_text"])
        self.assertIn("react", [s.lower() for s in body["jd"]["skills"]])
        self.assertIn("match_score", body["match"])

    def test_docx_cv(self):
        res = self.analyze(("cv.docx", docx("Frontend: React, TypeScript")), ("jd.txt", JD.encode("utf-8")))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertIn("React", res.json()["resume_text"])

    def test_bad_files_explain_in_vietnamese(self):
        jd = ("jd.txt", JD.encode("utf-8"))
        self.assertIn("Tệp CV", self.analyze(("cv.doc", b"abc"), jd).json()["detail"])
        blank = self.analyze(("cv.txt", b"React"), ("jd.txt", b"   \n"))
        self.assertEqual(blank.status_code, 400)
        self.assertIn("Tệp JD không có chữ", blank.json()["detail"])

    def test_shared_key_blocks_strangers(self):
        files = {"resume": ("cv.txt", b"React"), "jd": ("jd.txt", JD.encode("utf-8"))}
        with patch.dict(os.environ, {"CV_ANALYZER_KEY": "khoa"}):
            self.assertEqual(self.client.post("/analyze", files=files).status_code, 401)
            self.assertEqual(self.client.post("/analyze", files=files, headers={"X-Analyzer-Key": "sai"}).status_code, 401)
            self.assertEqual(self.client.get("/docs").status_code, 401)
            self.assertEqual(self.client.get("/health").status_code, 200)
            self.assertEqual(self.client.post("/analyze", files=files, headers={"X-Analyzer-Key": "khoa"}).status_code, 200)


if __name__ == "__main__":
    unittest.main()
