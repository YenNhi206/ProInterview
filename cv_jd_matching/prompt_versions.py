"""
Dấu vân tay prompt của service phân tích CV (đề xuất bd, REQ AIS-05).

Prompt Python viết thẳng trong các module dưới đây, chưa có bảng phiên bản như backend Node (AI-02).
Mỗi module có lời gọi LLM được băm SHA-256 theo nội dung file (chuẩn hóa xuống dòng), gộp thành một chuỗi
`cvp-<12 ký tự hex>`. Sửa bất kỳ chữ nào trong prompt thì dấu vân tay đổi, nên mỗi lượt phân tích CV
(`CVAnalysis.meta.promptVersion`) cho biết đã chạy bản prompt nào, và trang Kiểm soát AI thấy được lần đổi.

Thêm module mới có gọi LLM thì thêm tên vào `PROMPT_MODULES`.
"""

import hashlib
from functools import lru_cache
from pathlib import Path

_HERE = Path(__file__).parent

PROMPT_MODULES = (
    "best_fit",
    "cv_content_extractor",
    "cv_parser",
    "cv_validator",
    "field_analyzer",
    "llm_client",
    "scorer",
    "semantic_matcher",
    "suggester",
)

HEADER_NAME = "X-Prompt-Version"


def _module_hash(name: str) -> str:
    path = _HERE / f"{name}.py"
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return "missing"
    normalized = text.replace("\r\n", "\n").encode("utf-8")
    return hashlib.sha256(normalized).hexdigest()[:12]


@lru_cache(maxsize=1)
def prompt_versions() -> dict:
    """{"fingerprint": "cvp-…", "modules": {tên module: hash 12 ký tự}}; tính 1 lần mỗi tiến trình."""
    modules = {name: _module_hash(name) for name in PROMPT_MODULES}
    joined = "|".join(f"{k}:{v}" for k, v in sorted(modules.items()))
    fingerprint = "cvp-" + hashlib.sha256(joined.encode("utf-8")).hexdigest()[:12]
    return {"fingerprint": fingerprint, "modules": modules}


def fingerprint() -> str:
    return prompt_versions()["fingerprint"]
