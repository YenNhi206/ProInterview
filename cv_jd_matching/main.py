"""
FastAPI backend — Day 1 + Day 2 + Day 3 endpoints.

Cách chạy:
    cd resume_analyzer/backend
    uvicorn main:app --reload

Docs: http://localhost:8000/docs
"""

import hmac
import sys
import tempfile
import os
from pathlib import Path
from dotenv import load_dotenv

_here = Path(__file__).parent
load_dotenv(_here / ".env")                      # cv_jd_matching/.env (ưu tiên)
load_dotenv(_here.parent / "backend" / ".env")   # backend/.env làm fallback

sys.path.insert(0, str(Path(__file__).parent))

import json
from typing import List, Optional

from fastapi import FastAPI, UploadFile, File, HTTPException, Query, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from pdf_parser import parse_pdf
from skill_extractor import extract_skills
from matcher import compute_match
from semantic_matcher import semantic_match
from scorer import score_resume
from suggester import generate_suggestions, extract_bullets_from_text
from llm_client import check_llm_health
from field_analyzer import analyze_cv_by_field
from best_fit import rank_cvs, docx_text, MIN_CVS, MAX_CVS
from cv_validator import validate_cv_text
from cv_content_extractor import extract_cv_content, file_lines_text
import cache as cv_cache
from cache import md5_of_bytes
from prompt_versions import prompt_versions, fingerprint as prompt_fingerprint, HEADER_NAME as PROMPT_VERSION_HEADER

app = FastAPI(title="Resume Analyzer API", version="0.4.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


_PUBLIC_PATHS = {"/", "/health"}  # Render và backend gọi để kiểm tra / đánh thức

if not os.getenv("CV_ANALYZER_KEY", "").strip():
    print("[security] CV_ANALYZER_KEY is not set: anyone who knows this URL can call the service.")


@app.middleware("http")
async def require_key(request, call_next):
    """Chỉ backend Node được gọi: header X-Analyzer-Key phải khớp CV_ANALYZER_KEY. Chưa đặt biến thì không chặn (dev)."""
    expected = os.getenv("CV_ANALYZER_KEY", "").strip()
    if expected and request.url.path not in _PUBLIC_PATHS:
        sent = request.headers.get("x-analyzer-key", "")
        if not hmac.compare_digest(sent.encode("utf-8"), expected.encode("utf-8")):
            return JSONResponse({"detail": "Không có quyền gọi dịch vụ phân tích CV."}, status_code=401)
    return await call_next(request)


@app.middleware("http")
async def add_prompt_version_header(request, call_next):
    """Đề xuất bd: mọi phản hồi kèm dấu vân tay prompt; backend Node ghi vào `CVAnalysis.meta.promptVersion`."""
    response = await call_next(request)
    response.headers[PROMPT_VERSION_HEADER] = prompt_fingerprint()
    return response


# v2: clean_text giữ xuống dòng và ký hiệu bullet; kết quả đọc PDF cũ (một dòng) không dùng lại.
PDF_PARSE_CACHE = "pdf_parse_v2"


_UPLOAD_LABELS = {"resume": "CV", "jd": "JD", "file": "tải lên"}


# ── Helper ────────────────────────────────────────────────────────────────────

async def _process_upload(label: str, upload: UploadFile) -> dict:
    """CV hoặc JD tải lên: PDF, DOCX, TXT (JD dán chữ ở trang So sánh CV gửi sang dạng jd.txt)."""
    name = _UPLOAD_LABELS.get(label, label)
    file_bytes = await upload.read()
    if len(file_bytes) == 0:
        raise HTTPException(400, f"Tệp {name} rỗng.")

    try:
        text = _file_text(upload.filename, file_bytes)
    except ValueError as e:
        raise HTTPException(400, f"Tệp {name}: {e}")
    if not text.strip():
        raise HTTPException(400, f"Tệp {name} không có chữ đọc được.")

    # _file_text đã cache PDF kèm kỹ năng và số trang
    if (upload.filename or "").lower().endswith(".pdf"):
        cached = cv_cache.get(PDF_PARSE_CACHE, md5_of_bytes(file_bytes))
        if cached:
            return cached
    return {"text": text, "page_count": 1, "skills": extract_skills(text)}


# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/")
@app.get("/health")
def health():
    """Render / load balancer — tránh 404 trên GET / (service bị coi là down)."""
    llm = check_llm_health()
    return {
        "ok": True,
        "service": "resume-analyzer",
        "version": "0.3.0",
        "llm_mode": llm.get("mode"),
        "llm_ready": bool(llm.get("running")),
    }


@app.get("/prompt-versions")
def get_prompt_versions():
    """Dấu vân tay prompt đang chạy và hash từng module có gọi LLM."""
    return prompt_versions()


@app.get("/health/ollama")
def ollama_health():
    """Kiểm tra LLM provider (cloud hoặc Ollama) đang khả dụng."""
    return check_llm_health()


@app.post("/analyze")
async def analyze(
    resume: UploadFile = File(...),
    jd:     UploadFile = File(...),
):
    """Day 1+2 light: skill matching/missing. Không gọi LLM."""
    resume_data = await _process_upload("resume", resume)
    jd_data     = await _process_upload("jd", jd)

    match = compute_match(
        cv_skills=resume_data["skills"]["skills"],
        jd_skills=jd_data["skills"]["skills"],
    )

    return {
        "resume":      resume_data["skills"],
        "jd":          jd_data["skills"],
        "match":       match,
        "resume_text": resume_data["text"],
        "jd_text":     jd_data["text"],
    }


@app.post("/analyze/full")
async def analyze_full(
    resume: UploadFile = File(...),
    jd:     UploadFile = File(...),
    model:  str = Query(default="mistral:7b", description="Ollama model name"),
):
    """
    Semantic matching + scoring 4 dimensions.
    LLM đọc nguyên văn CV+JD, hiểu kỹ năng ẩn và chuyển đổi — không chỉ so từ khóa.
    """
    resume_data = await _process_upload("resume", resume)
    jd_data     = await _process_upload("jd", jd)

    # cached = cv_cache.get("analyze/full", resume_data["text"], jd_data["text"])
    # if cached:
    #     # return cached
    #     pass

    try:
        match = semantic_match(
            cv_text=resume_data["text"],
            jd_text=jd_data["text"],
            model=model,
        )
    except (ConnectionError, TimeoutError):
        # Fallback về heuristic nếu mạng/timeout
        match = compute_match(
            cv_skills=resume_data["skills"]["skills"],
            jd_skills=jd_data["skills"]["skills"],
        )
    except RuntimeError as e:
        raise HTTPException(502, str(e))

    try:
        scores = score_resume(
            cv_text=resume_data["text"],
            jd_text=jd_data["text"],
            matching=match["matching"],
            missing=match["missing"],
            model=model,
        )
    except ConnectionError as e:
        raise HTTPException(503, f"Ollama không khả dụng: {e}")
    except TimeoutError as e:
        raise HTTPException(504, f"Ollama timeout: {e}")
    except RuntimeError as e:
        raise HTTPException(502, str(e))

    result = {
        "resume":      resume_data["skills"],
        "jd":          jd_data["skills"],
        "match":       match,
        "scores":      scores,
        "resume_text": resume_data["text"],
        "jd_text":     jd_data["text"],
    }
    cv_cache.set(result, "analyze/full", resume_data["text"], jd_data["text"])
    return result


@app.post("/analyze/suggestions")
async def analyze_suggestions(
    resume: UploadFile = File(...),
    jd:     UploadFile = File(...),
    model:  str = Query(default="mistral:7b", description="Ollama model name"),
):
    """
    Day 3: Toàn bộ pipeline — match + score + suggestions.

    Pipeline:
      parse PDF → extract skills → match → score (Day 2) → suggest (Day 3)

    Lưu ý thời gian: mỗi LLM call ~15-40s trên CPU.
    Tổng: ~60-120s tùy model và độ dài CV.

    Response:
    {
      "match":   { matching, missing, match_score },
      "scores":  { clarity, structure, relevance, credibility, overall, summary },
      "suggestions": {
        "rewritten_bullets":         [...],
        "missing_skill_suggestions": [...],
        "executive_summary":         "..."
      }
    }
    """
    resume_data = await _process_upload("resume", resume)
    jd_data     = await _process_upload("jd", jd)

    # cached = cv_cache.get("analyze/suggestions", resume_data["text"], jd_data["text"])
    # if cached:
    #     # return cached
    #     pass

    # ── Step 1: Semantic match (LLM hiểu ngữ nghĩa, không chỉ từ khóa) ──
    try:
        match = semantic_match(
            cv_text=resume_data["text"],
            jd_text=jd_data["text"],
            model=model,
        )
    except (ConnectionError, TimeoutError):
        match = compute_match(
            cv_skills=resume_data["skills"]["skills"],
            jd_skills=jd_data["skills"]["skills"],
        )
    except RuntimeError as e:
        raise HTTPException(502, str(e))

    # ── Step 2: Score — Day 2 ─────────────────────────────────────────────
    try:
        scores = score_resume(
            cv_text=resume_data["text"],
            jd_text=jd_data["text"],
            matching=match["matching"],
            missing=match["missing"],
            model=model,
        )
    except ConnectionError as e:
        raise HTTPException(503, f"Ollama không khả dụng: {e}")
    except TimeoutError as e:
        raise HTTPException(504, f"Ollama timeout (scoring): {e}")
    except RuntimeError as e:
        raise HTTPException(502, str(e))

    # ── Step 3: Extract bullets from CV text ──────────────────────────────
    # Dùng heuristic extractor; thay bằng structured extractor nếu có
    cv_bullets = extract_bullets_from_text(resume_data["text"])

    # ── Step 4: Suggest — Day 3 ───────────────────────────────────────────
    try:
        suggestions = generate_suggestions(
            cv_text=resume_data["text"],
            jd_text=jd_data["text"],
            cv_bullets=cv_bullets,
            matching=match["matching"],
            missing=match["missing"],
            scores=scores,
            model=model,
        )
    except ConnectionError as e:
        raise HTTPException(503, f"Ollama không khả dụng: {e}")
    except TimeoutError as e:
        raise HTTPException(504, f"Ollama timeout (suggestions): {e}")
    except RuntimeError as e:
        raise HTTPException(502, str(e))

    result = {
        "match":       match,
        "scores":      scores,
        "suggestions": suggestions,
        "resume_text": resume_data["text"],
        "jd_text":     jd_data["text"],
    }
    cv_cache.set(result, "analyze/suggestions", resume_data["text"], jd_data["text"])
    return result


@app.post("/analyze/field")
async def analyze_field(
    resume: UploadFile = File(...),
    field:  str = Form(default="IT / Công nghệ"),
    model:  str = Query(default="mistral:7b", description="Ollama model name"),
):
    """
    Phân tích CV theo ngành nghề — không cần file JD.
    Dùng LLM (LLM_API_KEY) hoặc Ollama; fallback heuristic nếu LLM lỗi parse.
    """
    resume_data = await _process_upload("resume", resume)

    # cached = cv_cache.get("analyze/field", resume_data["text"], field)
    # if cached:
    #     # return cached
    #     pass

    result = analyze_cv_by_field(
        cv_text=resume_data["text"],
        cv_skills=resume_data["skills"]["skills"],
        field=field,
        model=model,
    )

    response = {
        "resume":      resume_data["skills"],
        "match":       result["match"],
        "scores":      result["scores"],
        "suggestions": result["suggestions"],
        "resume_text": result["resume_text"],
        "jd_text":     "",
        "field":       result.get("field", field),
        "analysis_mode": "field",
        "fallback":    bool(result.get("_fallback")),
    }
    if not result.get("_fallback"):
        cv_cache.set(response, "analyze/field", resume_data["text"], field)
    return response


@app.post("/extract-text")
async def extract_text(
    file: UploadFile = File(...),
):
    """
    Trích xuất text thuần từ PDF.
    Dùng bởi backend Express (interviewsController) để chuẩn bị prompt LLM sinh câu hỏi.
    """
    data = await _process_upload("file", file)
    return {"text": data["text"], "page_count": data["page_count"]}

# ── PR-05: best-fit nhiều CV với một JD ───────────────────────────────────────

def _file_text(upload_name: str, data: bytes) -> str:
    """Chữ trong file CV: PDF (parse_pdf, có cache), DOCX, TXT. Định dạng khác → ValueError."""
    name = (upload_name or "").lower()
    if name.endswith(".pdf"):
        file_hash = md5_of_bytes(data)
        cached = cv_cache.get(PDF_PARSE_CACHE, file_hash)
        if cached:
            return cached["text"]
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
            tmp.write(data)
            tmp_path = tmp.name
        try:
            parsed = parse_pdf(tmp_path)
        finally:
            os.unlink(tmp_path)
        if parsed["error"]:
            raise ValueError(f"Không đọc được PDF: {parsed['error']}")
        cv_cache.set({"text": parsed["text"], "page_count": parsed["page_count"], "skills": extract_skills(parsed["text"])},
                     PDF_PARSE_CACHE, file_hash)
        return parsed["text"]
    if name.endswith(".docx"):
        try:
            return docx_text(data)
        except Exception as e:  # zip hỏng, thiếu document.xml
            raise ValueError("Không đọc được file DOCX.") from e
    if name.endswith(".txt"):
        return data.decode("utf-8-sig", errors="ignore").replace("\r\n", "\n")
    raise ValueError("Định dạng file chưa hỗ trợ so khớp (chỉ PDF, DOCX, TXT).")


# ── PR-03: kiểm tra file có phải CV ───────────────────────────────────────────

_IMAGE_EXTS =(".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".heic")


def _is_image(name: str, data: bytes) -> bool:
    if (name or "").lower().endswith(_IMAGE_EXTS):
        return True
    head = data[:12]
    return (
        head.startswith(b"\x89PNG")
        or head.startswith(b"\xff\xd8\xff")
        or head.startswith(b"GIF8")
        or (head.startswith(b"RIFF") and head[8:12] == b"WEBP")
    )


@app.post("/validate")
async def validate_cv(
    file:    Optional[UploadFile] = File(default=None),
    text:    Optional[str] = Form(default=None),
    use_llm: bool = Form(default=True),
):
    """
    PR-03: file (PDF / DOCX / TXT) hoặc `text` có phải CV không.
    Luật đếm mục Kinh nghiệm, Học vấn, Kỹ năng, Liên hệ và dấu hiệu giấy tờ khác;
    chỉ gọi LLM khi luật không chắc. Luôn trả 200 kèm `is_cv` và `reason` tiếng Việt,
    trừ khi request thiếu cả file lẫn text.
    """
    if file is None and not (text or "").strip():
        raise HTTPException(400, "Cần gửi file CV hoặc nội dung text.")

    if file is not None:
        data = await file.read()
        if not data:
            raise HTTPException(400, "File rỗng.")
        if _is_image(file.filename, data):
            return {
                "is_cv": False, "confidence": 0.95, "method": "file_type", "doc_type": "image",
                "reason": "Tệp là hình ảnh, không phải CV. Vui lòng tải lên CV dạng PDF, DOCX hoặc TXT.",
                "signals": None, "missing_sections": [],
            }
        try:
            body = _file_text(file.filename, data)
        except ValueError as e:
            return {
                "is_cv": False, "confidence": 0.9, "method": "file_type", "doc_type": "unreadable",
                "reason": str(e), "signals": None, "missing_sections": [],
            }
    else:
        body = text

    return validate_cv_text(body, use_llm=use_llm)


@app.post("/best-fit")
async def best_fit(
    jd_text: str = Form(...),
    items:   str = Form(..., description='JSON [{"id", "title", "text"?, "file_index"?}]'),
    files:   Optional[List[UploadFile]] = File(default=None),
    use_llm: bool = Form(default=True),
):
    """
    PR-05: xếp hạng 2–5 CV với một JD. Mỗi item có `text` (CV soạn trong editor) hoặc `file_index`
    trỏ vào `files` (PDF / DOCX / TXT). Một lượt LLM cho cả bộ; LLM lỗi thì xếp theo kỹ năng.
    """
    if len(jd_text.strip()) < 30:
        raise HTTPException(400, "Mô tả công việc quá ngắn (tối thiểu 30 ký tự).")
    try:
        raw_items = json.loads(items)
    except json.JSONDecodeError:
        raise HTTPException(400, "items không phải JSON hợp lệ.")
    if not isinstance(raw_items, list) or not (MIN_CVS <= len(raw_items) <= MAX_CVS):
        raise HTTPException(400, f"Cần từ {MIN_CVS} đến {MAX_CVS} CV.")

    uploads = files or []
    cvs = []
    seen = set()
    for it in raw_items:
        if not isinstance(it, dict) or not str(it.get("id", "")).strip():
            raise HTTPException(400, "Mỗi CV cần có id.")
        cid = str(it["id"])
        if cid in seen:
            raise HTTPException(400, f"CV {cid} bị trùng.")
        seen.add(cid)
        cv = {"id": cid, "title": str(it.get("title") or ""), "text": str(it.get("text") or ""), "error": None}
        idx = it.get("file_index")
        if not cv["text"].strip() and isinstance(idx, int) and 0 <= idx < len(uploads):
            up = uploads[idx]
            try:
                cv["text"] = _file_text(up.filename, await up.read())
            except ValueError as e:
                cv["error"] = str(e)
        cvs.append(cv)

    return rank_cvs(jd_text, cvs, use_llm=use_llm)


# ── PR-08: tách file CV thành content JSON cho editor ─────────────────────────

@app.post("/extract-content")
async def extract_content(
    file:    UploadFile = File(...),
    use_llm: bool = Form(default=True),
):
    """
    PR-08: file CV (PDF / DOCX / TXT) → `content` theo shape CVDocument.content
    (personalInfo, summary, experiences, educations, skills, projects, certifications).
    Một lượt LLM; LLM lỗi hoặc trả rỗng thì tách theo tiêu đề mục (`method: "rules"`).
    """
    data = await file.read()
    if not data:
        raise HTTPException(400, "File rỗng.")
    try:
        text = file_lines_text(file.filename, data)
    except ValueError as e:
        raise HTTPException(400, str(e))

    cache_key = md5_of_bytes(data)
    if use_llm:
        cached = cv_cache.get("extract-content", cache_key)
        if cached:
            return {**cached, "cached": True}
    try:
        result = extract_cv_content(text, use_llm=use_llm)
    except ValueError as e:
        raise HTTPException(400, str(e))
    response = {**result, "text_chars": len(text)}
    if result["method"] == "llm":
        cv_cache.set(response, "extract-content", cache_key)
    return response
