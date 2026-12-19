from __future__ import annotations
import base64
import fitz  # PyMuPDF
import pdfplumber
import re
from pathlib import Path

from llm_client import call_llm_vision

_OCR_SYSTEM = (
    "Bạn là công cụ OCR. Nhiệm vụ: đọc TOÀN BỘ nội dung chữ nhìn thấy trong (các) ảnh CV được cung cấp, "
    "giữ nguyên thứ tự đọc tự nhiên (trên xuống dưới, trái sang phải), giữ nguyên xuống dòng giữa các mục. "
    "CHỈ trả về văn bản đã trích xuất, KHÔNG thêm giải thích, KHÔNG thêm markdown, KHÔNG tóm tắt."
)


# Ký hiệu đầu dòng hay gặp trong CV (cả glyph riêng của font Symbol/Wingdings trong Word) → "-",
# để `suggester.extract_bullets_from_text` nhận ra bullet sau khi lọc ký tự lạ.
_BULLET_GLYPHS = re.compile(r"[•●▪◦‣▸►➢➤■□◆◇♦✓✔\uf0a7\uf0b7\uf076\uf0d8\uf0fc]")


def clean_text(text: str) -> str:
    """Loại bỏ ký tự rác, chuẩn hoá khoảng trắng. Giữ xuống dòng: tách bullet dựa vào từng dòng."""
    text = _BULLET_GLYPHS.sub("-", text)
    text = re.sub(r"(?m)^[^\S\n]*·", "-", text)    # "·" chỉ là bullet khi đứng đầu dòng
    text = re.sub(r"[–—]", "-", text)
    text = re.sub(r"[^\S\n]+", " ", text)          # mọi khoảng trắng (cả \xa0) → 1 space, trừ \n
    text = re.sub(r"[^\x20-\x7E\nÀ-ỹ]", "", text)  # giữ ASCII + tiếng Việt
    text = re.sub(r" {2,}", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"(?m)^-\n(?=\S)", "- ", text)   # ký hiệu bullet tách riêng một dòng
    text = re.sub(r"\n{3,}", "\n\n", text)         # nhiều dòng trống → 2
    return text.strip()


def extract_with_pymupdf(pdf_path: str) -> str:
    """
    Nhanh, tốt cho CV single-column.
    Giữ được thứ tự đọc tự nhiên theo block.
    """
    doc = fitz.open(pdf_path)
    pages_text = []

    for page in doc:
        # sort=True: sắp xếp text theo thứ tự đọc (trái→phải, trên→dưới)
        blocks = page.get_text("blocks", sort=True)
        page_text = "\n".join(
            b[4] for b in blocks if b[6] == 0  # b[6]==0 là text block (không phải ảnh)
        )
        pages_text.append(page_text)

    doc.close()
    return clean_text("\n\n".join(pages_text))


def extract_with_pdfplumber(pdf_path: str) -> str:
    """
    Chậm hơn nhưng xử lý tốt CV 2 cột, bảng biểu.
    """
    pages_text = []

    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            text = page.extract_text(
                x_tolerance=2,    # tolerance ngang (gộp chữ gần nhau)
                y_tolerance=3     # tolerance dọc (gộp dòng gần nhau)
            )
            if text:
                pages_text.append(text)

    return clean_text("\n\n".join(pages_text))


def is_scanned_pdf(pdf_path: str, threshold: int = 50) -> bool:
    """
    Phát hiện PDF scan (ảnh chụp, không có text layer).
    Nếu số ký tự < threshold/trang → khả năng cao là scan.
    """
    doc = fitz.open(pdf_path)
    total_chars = sum(len(page.get_text()) for page in doc)
    avg_chars = total_chars / max(len(doc), 1)
    doc.close()
    return avg_chars < threshold


def _ocr_via_vision(pdf_path: str, max_pages: int = 2, dpi: int = 120) -> str:
    """
    OCR CV dạng ảnh qua Gemini Vision (chỉ chạy khi LLM_API_KEY được cấu hình).
    DPI/max_pages giữ thấp có chủ đích — Render Starter chỉ có 512MB RAM, ảnh PDF
    200 DPI x 3 trang từng gây OOM crash server thật (xem log "Ran out of memory").
    Giải phóng pixmap ngay sau khi encode, không giữ cả list Pixmap trong bộ nhớ cùng lúc.
    """
    doc = fitz.open(pdf_path)
    images_b64 = []
    for i, page in enumerate(doc):
        if i >= max_pages:
            break
        pix = page.get_pixmap(dpi=dpi)
        images_b64.append(base64.b64encode(pix.tobytes("jpeg", jpg_quality=70)).decode("ascii"))
        pix = None  # giải phóng ngay, tránh giữ nhiều Pixmap cùng lúc trong bộ nhớ
    doc.close()

    if not images_b64:
        return ""

    raw = call_llm_vision(
        system_prompt=_OCR_SYSTEM,
        user_prompt="Trích xuất toàn bộ nội dung chữ từ CV trong (các) ảnh sau.",
        image_base64_list=images_b64,
        max_tokens=4096,
        temperature=0.0,
    )
    return clean_text(raw or "")


def parse_pdf(pdf_path: str) -> dict:
    """
    Entry point chính. Tự chọn parser phù hợp.
    Trả về dict gồm text và metadata.
    """
    path = Path(pdf_path)
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy file: {pdf_path}")

    if is_scanned_pdf(pdf_path):
        # PDF dạng ảnh/scan — thử OCR qua Gemini Vision trước khi báo lỗi hẳn.
        # Không có key hoặc OCR lỗi → fallback về báo lỗi cũ (graceful degradation),
        # nhưng GIỮ LẠI lý do thật (không nuốt lỗi) để chẩn đoán được khi key đã cấu hình
        # mà vẫn fail (rate limit, model sai, network...) — khác với trường hợp chưa có key.
        ocr_text = ""
        ocr_error = None
        try:
            ocr_text = _ocr_via_vision(pdf_path)
        except Exception as e:
            ocr_error = str(e)
            print(f"  [pdf_parser] OCR vision thất bại: {e}")

        if len(ocr_text) >= 50:
            doc = fitz.open(pdf_path)
            page_count = len(doc)
            doc.close()
            return {
                "text": ocr_text,
                "is_scanned": True,
                "error": None,
                "page_count": page_count,
                "char_count": len(ocr_text),
                "ocr_used": True,
            }

        base_msg = "PDF dạng scan (ảnh). Vui lòng upload PDF có text hoặc dùng OCR."
        detail = f" [OCR fallback: {ocr_error}]" if ocr_error else ""
        return {
            "text": "",
            "is_scanned": True,
            "error": base_msg + detail,
            "page_count": 0,
        }

    # Thử PyMuPDF trước (nhanh hơn)
    text = extract_with_pymupdf(pdf_path)

    # Nếu text quá ngắn, fallback sang pdfplumber (CV 2 cột)
    if len(text) < 200:
        text = extract_with_pdfplumber(pdf_path)

    doc = fitz.open(pdf_path)
    page_count = len(doc)
    doc.close()

    return {
        "text": text,
        "is_scanned": False,
        "error": None,
        "page_count": page_count,
        "char_count": len(text),
    }


# ── Test nhanh ──────────────────────────────────────────────
if __name__ == "__main__":
    import sys
    if len(sys.argv) < 2:
        print("Usage: python pdf_parser.py <path_to_pdf>")
        sys.exit(1)

    result = parse_pdf(sys.argv[1])
    if result["error"]:
        print(f"[ERROR] {result['error']}")
    else:
        print(f"[OK] {result['page_count']} trang, {result['char_count']} ký tự")
        print("─" * 60)
        print(result["text"][:500], "...")
