"""Unit tests — đọc PDF giữ xuống dòng để tách bullet CV cho gợi ý viết lại (không gọi LLM)."""
import sys
import json
import tempfile
import threading
import unittest
from unittest import mock
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pdf_parser import clean_text, parse_pdf  # noqa: E402
import suggester  # noqa: E402
from suggester import extract_bullets_from_text, rewrite_bullets  # noqa: E402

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


class TestNoBulletGlyphs(unittest.TestCase):
    """PDF vẽ chấm đầu dòng bằng đồ họa: chữ đọc ra không có ký hiệu, trước đây ra 0 gợi ý viết lại."""

    TEXT = (
        "Giới thiệu\nFrontend Developer với 3 năm kinh nghiệm xây dựng ứng dụng web bằng React.\n\n"
        "Kỹ năng\nFramework\nReact, Next.js, Redux Toolkit, TanStack Query, Vite, Jest, Sass, Git\n\n"
        "Kinh nghiệm làm việc\n\nFrontend Developer Công ty ABC\n07/2023 - Hiện tại\n\n"
        "Phát triển các màn hình quản lý đơn hàng bằng React, phục vụ 20.000 người dùng\nmỗi tháng.\n\n"
        "Xây dựng bộ component dùng chung, áp dụng cho 3 dự án.\n\n"
        "Dự án\n\nWebsite thương mại điện tử\ngithub.com/ten/shop\n\nNext.js, TypeScript, Tailwind CSS, Stripe (test mode)\n\n"
        "Đạt điểm Lighthouse Performance 95/100.\n\n"
        "Học vấn\nTốt nghiệp loại giỏi ngành Công nghệ thông tin năm 2023.\n"
    )

    def test_sentences_in_experience_and_projects_become_bullets(self):
        got = [(b["section"], b["original"]) for b in extract_bullets_from_text(self.TEXT)]
        self.assertEqual(got, [
            ("Experience", "Phát triển các màn hình quản lý đơn hàng bằng React, phục vụ 20.000 người dùng mỗi tháng."),
            ("Experience", "Xây dựng bộ component dùng chung, áp dụng cho 3 dự án."),
            ("Projects", "Đạt điểm Lighthouse Performance 95/100."),
        ])

    def test_marked_bullets_still_win(self):
        text = self.TEXT.replace("Xây dựng bộ", "- Xây dựng bộ")
        got = [b["original"] for b in extract_bullets_from_text(text)]
        self.assertEqual(got, ["Xây dựng bộ component dùng chung, áp dụng cho 3 dự án."])


class TestSections(unittest.TestCase):
    def test_vietnamese_headers_set_section(self):
        text = (
            "HỌC VẤN\n- Chuyên ngành: Kỹ thuật phần mềm\n"
            "KINH NGHIỆM LÀM VIỆC & DỰ ÁN\n- Xây dựng trang khóa học bằng React\n"
            "DANH HIỆU VÀ GIẢI THƯỞNG\n- Top 30% nhóm khởi nghiệp FPT\n"
        )
        got = [(b["section"], b["original"]) for b in extract_bullets_from_text(text)]
        self.assertEqual(got, [
            ("Education", "Chuyên ngành: Kỹ thuật phần mềm"),
            ("Experience", "Xây dựng trang khóa học bằng React"),
            ("Awards", "Top 30% nhóm khởi nghiệp FPT"),
        ])

    def test_short_bullet_mentioning_section_word_is_not_a_header(self):
        text = "KINH NGHIỆM\n- Rèn kỹ năng giao tiếp nhóm\n- Viết API thanh toán cho đơn hàng"
        sections = {b["section"] for b in extract_bullets_from_text(text)}
        self.assertEqual(sections, {"Experience"})


def _fake_llm(dropped_ids=()):
    """LLM giả: viết lại mọi bullet trong prompt, trừ id trong dropped_ids (bỏ trường rewritten)."""
    calls = []
    lock = threading.Lock()

    def fake(_system, prompt, **_kw):
        block = prompt.split("=== CÁC BULLET CẦN VIẾT LẠI ===")[1].split("Trả lời CHỈ")[0]
        bullets = json.loads(block.strip())
        with lock:
            calls.append([b["id"] for b in bullets])
        out = []
        for b in bullets:
            item = {"id": b["id"], "original": b["original"] + " (model chép sai)", "changes_made": ["x"]}
            if b["id"] not in dropped_ids:
                item["rewritten"] = "Viết lại: " + b["original"]
            out.append(item)
        return json.dumps({"rewritten_bullets": out}, ensure_ascii=False)

    return fake, calls


class TestRewriteBullets(unittest.TestCase):
    def bullets(self, n, section="Experience"):
        return [{"id": f"b{i:03d}", "original": f"Câu gốc số {i} mô tả công việc", "section": section} for i in range(n)]

    def test_splits_into_small_calls_and_keeps_order(self):
        fake, calls = _fake_llm()
        with mock.patch.object(suggester, "call_llm", side_effect=fake):
            out = rewrite_bullets(self.bullets(17), [], {}, "JD")["rewritten_bullets"]
        self.assertEqual(sorted(len(c) for c in calls), [5, 6, 6])
        self.assertEqual([b["id"] for b in out], [f"b{i:03d}" for i in range(17)])
        # Câu gốc lấy từ CV, không lấy bản model chép lại.
        self.assertEqual(out[0]["original"], "Câu gốc số 0 mô tả công việc")

    def test_drops_items_without_rewritten(self):
        fake, _ = _fake_llm(dropped_ids={"b001", "b002"})
        with mock.patch.object(suggester, "call_llm", side_effect=fake):
            out = rewrite_bullets(self.bullets(4), [], {}, "JD")["rewritten_bullets"]
        self.assertEqual([b["id"] for b in out], ["b000", "b003"])

    def test_empty_reply_is_retried_once(self):
        fake, _ = _fake_llm()
        with mock.patch.object(suggester, "call_llm") as llm:
            llm.side_effect = lambda *a, **k: "" if llm.call_count == 1 else fake(*a, **k)
            out = rewrite_bullets(self.bullets(2), [], {}, "JD")["rewritten_bullets"]
        self.assertEqual((len(out), llm.call_count), (2, 2))

    def test_only_experience_and_project_bullets_are_rewritten(self):
        fake, calls = _fake_llm()
        bullets = self.bullets(2, "Education") + self.bullets(1, "Projects") + self.bullets(1, "Awards")
        with mock.patch.object(suggester, "call_llm", side_effect=fake):
            out = rewrite_bullets(bullets, [], {}, "JD")["rewritten_bullets"]
        self.assertEqual(len(calls), 1)
        self.assertEqual(len(out), 1)

    def test_no_target_bullets_skips_llm(self):
        with mock.patch.object(suggester, "call_llm") as llm:
            out = rewrite_bullets(self.bullets(3, "Skills"), [], {}, "JD")
        llm.assert_not_called()
        self.assertEqual(out, {"rewritten_bullets": []})


if __name__ == "__main__":
    unittest.main()
