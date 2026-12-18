"""Unit tests — đọc PDF giữ xuống dòng để tách bullet CV cho gợi ý viết lại (không gọi LLM)."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pdf_parser import clean_text, parse_pdf  # noqa: E402
from suggester import extract_bullets_from_text  # noqa: E402

SAMPLES = Path(__file__).resolve().parent / "fixtures" / "cv_content"


class TestCleanText(unittest.TestCase):
    def test_keeps_line_breaks(self):
        self.assertEqual(clean_text("Kinh nghiệm\n  Dòng   hai\t\tcó tab"), "Kinh nghiệm\nDòng hai có tab")

    def test_bullet_glyphs_become_dash(self):
        self.assertEqual(clean_text("• Một\n● Hai\n\uf0b7 Ba\n· Bốn"), "- Một\n- Hai\n- Ba\n- Bốn")

    def test_middle_dot_inside_line_is_not_a_bullet(self):
        self.assertEqual(clean_text("Email · SĐT"), "Email SĐT")

    def test_en_dash_kept_as_hyphen(self):
        # Trước đây "3–5+ years" thành "35+ years": ký tự "–" bị xóa hẳn.
        self.assertEqual(clean_text("3–5+ years"), "3-5+ years")

    def test_bullet_glyph_on_its_own_line(self):
        self.assertEqual(clean_text("•\nXây dựng trang khóa học"), "- Xây dựng trang khóa học")

    def test_collapses_blank_lines(self):
        self.assertEqual(clean_text("a\n\n\n\nb"), "a\n\nb")


class TestExtractBullets(unittest.TestCase):
    def test_bullets_from_cleaned_text(self):
        text = clean_text(
            "Trách nhiệm chính:\n"
            "• Phân tích yêu cầu giao diện và thiết kế UI/UX.\n"
            "• Học tập và làm chủ nền tảng UiPath để cấu hình robot tự động\n"
            "\n"
            "hóa quy trình nghiệp vụ.\n"
            "05/2025 – 09/2025\n"
        )
        got = [b["original"] for b in extract_bullets_from_text(text)]
        self.assertEqual(got, [
            "Phân tích yêu cầu giao diện và thiết kế UI/UX.",
            "Học tập và làm chủ nền tảng UiPath để cấu hình robot tự động hóa quy trình nghiệp vụ.",
        ])

    def test_uppercase_line_after_bullet_is_not_joined(self):
        text = "- Xây dựng trang quản trị bằng React\nVai trò: Frontend Developer"
        got = [b["original"] for b in extract_bullets_from_text(text)]
        self.assertEqual(got, ["Xây dựng trang quản trị bằng React"])

    def test_pdf_with_bullet_glyphs_yields_bullets(self):
        # Trước đây clean_text gộp cả CV thành một dòng và xóa "•" nên PDF nào cũng ra 0 bullet.
        import fitz
        doc = fitz.open()
        page = doc.new_page()
        lines = [
            "KINH NGHIEM LAM VIEC",
            "\u2022 Xay dung 12 man hinh quan tri bang React",
            "\u2022 Tich hop REST API va xac thuc JWT cho he thong",
            "HOC VAN",
        ]
        for i, line in enumerate(lines):
            page.insert_text((72, 72 + 18 * i), line, fontname="helv", fontsize=11)
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "cv.pdf"
            doc.save(str(path))
            doc.close()
            parsed = parse_pdf(str(path))
        self.assertFalse(parsed["error"])
        got = [b["original"] for b in extract_bullets_from_text(parsed["text"])]
        self.assertEqual(got, [
            "Xay dung 12 man hinh quan tri bang React",
            "Tich hop REST API va xac thuc JWT cho he thong",
        ])

    def test_sample_pdfs_keep_lines_and_spaces(self):
        for p in sorted(SAMPLES.glob("*.pdf")):
            text = parse_pdf(str(p))["text"]
            self.assertGreater(len(text.splitlines()), 5, p.name)
            self.assertIn(" ", text.splitlines()[0], p.name)  # khoảng trắng \xa0 không bị xóa dính chữ


if __name__ == "__main__":
    unittest.main()
