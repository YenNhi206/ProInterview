# ProInterview — Project Brief for Completing the Final Report

> Purpose: give the chat assistant everything needed to finish `FA26SE210_NguyenThiCamHuong_FinalReport.docx`.
> Source of truth: the code on branch `main` (checked 26/11/2026). Where the current report disagrees with this brief, this brief follows the code.
> Diagrams are drawn by the coding agent (Claude Code), which has the repository. See section 0 for how to request them.

---

## 0. How we collaborate

**Chat assistant (you):** writes and edits report text, decides which diagrams are needed, and requests them.
**Coding agent:** reads the code and produces diagrams and code-verified facts.

### 0.1 Requesting a diagram

Send one request per diagram (or a numbered list) in this form:

```
DIAGRAM REQUEST
- Report location: e.g. "IV.3.28.2 Pay Learning Path - Sequence"
- Type: class | sequence | activity | state machine | ERD | use case | package | architecture | screen flow
- Scope: which function / use case / entities
- Notes: anything the text already says that the diagram must match
```

**What the coding agent returns:**
- A **PlantUML file** (`.puml`, editable) in `docs/detailed-design/v2/src/`, black and white, using the shared `_style_class.iuml` / `_style_seq.iuml`. Since 14/12/2026 the main flows are drawn this way (`docs/detailed-design/v2/README.md`); editable black-and-white draw.io copies of the same 36 main flows (one file per module, a Class page and a Sequence page per flow) are in `docs/detailed-design/v2/drawio/`; the old draw.io files are in `docs/detailed-design/archive/`.
- A **PNG** to paste into the report, where it can be rendered locally.
- A short legend that lists the class, method and route names used in the diagram, so the text can use the same names.

Class and method names in diagrams are the real names in the code (e.g. `learningPathsController.propose` → `learningPathService.proposePath` → `LearningPath`). The text should use the same names.

### 0.2 Requesting a fact check

Send a `FACT CHECK:` line followed by the question, e.g. "FACT CHECK: what happens when a candidate withdraws an application?"

---

## 1. Project facts

| Item | Value |
|:--|:--|
| Project name (EN) | ProInterview – AI-Powered Interview Coaching & Mentor Platform |
| Project name (VI) | ProInterview – Nền tảng luyện phỏng vấn xin việc ứng dụng AI |
| Project code / Group | GFA26SE160 / FA26SE210 |
| Supervisor | Nguyễn Thị Cẩm Hương |
| Software type | Web application (responsive) |
| Registration | V2 submitted 09/11/2026; V3 dated 23/11/2026 changed 9 lines (company questions per job post, two-tier approval of company questions, rubric scoring of company questions, consented company rubrics feeding AI learning). Report scope = V3. |

**Team and ownership**

| Member | Role | Main ownership |
|:--|:--|:--|
| Nguyễn Mai Tường Vy (SE181954) | Leader, AI | SHRM/DDI competency framework, AI question generation and scoring, company-rubric scoring, Learning from Reviews loop, competency profile, recommendations, course pre-screening, avatar pipeline, Platform Moderator AI screens, SRS/SDD |
| Trịnh Bích Trầm (SE181958) | Backend | Learning Path (model, money split, payment, scheduling, outcomes, earnings), Job Post, Applications, notifications, revenue analytics, SePay measurement |
| Phan Việt Văn (SE182018) | Backend + Frontend | Role migration, Companies and invites, company access control, Rubrics, Candidate Profile, CV portfolio, PDF export, load testing, demo seed data, admin/company/moderator screens |
| Võ Yến Nhi (SE181985) | Frontend | Candidate and mentor flows (learning path, profile, CV, jobs, applications), invite page, rubric editor, interview feedback HITL UI, manual testing |

**Size at `main` (26/11/2026):**
- 41 MongoDB collections (V4 thêm `CompanyPractice`, `CompanyPracticeRound`). Từ 03/12/2026: 40 model sau khi gỡ `MentorPeerReview`; 39 đang dùng (`Achievement` không còn route/service nào dùng).
- 36 route files, about 357 REST endpoints.
- 107 frontend pages.
- Activity since capstone planning (09/11): 447 commits and 103 merged pull requests.

---

## 2. Problem, solution and scope (registration V3)

**Problem.** Fresh graduates get little quality interview practice and feedback.
- Peer platforms (Pramp, Interviewing.io) are inconsistent and not localized for Vietnam.
- Mass courses (Udemy) are not personalized.
- One-on-one mentoring is sold session by session, with no learning path and no transparent evaluation.
- Each company evaluates candidates by its own criteria.

**Solution.** One web platform built around a single **Candidate Profile**, with five components:
1. **AI Avatar Interview Module**: an AI avatar asks questions. Follow-up questions adapt to the CV, the target job and the candidate's previous answers.
2. **Personalized Mentorship Program**: a free assessment session, then a session-by-session learning path. Each session is marked passed or not passed, and a not-passed session is retaught.
3. **Multi-CV Portfolio & JD Best-Fit Engine**: stores several CVs, ranks them against a JD, shows gaps, edits the CV and exports it as PDF.
4. **Video Course Library**: courses created by mentors.
5. **Enterprise Collaboration & Job Posts**: Company Moderators (HR) review or upload questions per job post, build rubrics and publish jobs. Approved company questions appear in candidates' AI interviews. Companies see rubric results only after the candidate applies and consents.

**Differentiator.**
- Answers are scored against the SHRM/DDI competency frameworks, enriched by company rubrics.
- Human-in-the-loop (HITL) review happens in two tiers:
  - Platform Moderators review AI output.
  - Company questions need approval from both the Company Moderator and a Platform Moderator.
- Review decisions, plus approved company rubrics (anonymized, with the company's consent), are used to improve the prompts. The model is **never fine-tuned**.

**Requirement codes (45 in total).** The repository file `docs/plan/REQUIREMENTS.md` uses these codes:
- C-01..C-10: Candidate
- M-01..M-06: Mentor
- A-01..A-05: Admin
- PM-01..PM-06: Platform Moderator
- CM-01..CM-04: Company Moderator
- AIS-01..AIS-08: AI System
- NFR-01..NFR-06: non-functional requirements

All 39 functional requirements are implemented in code.

---

## 3. Architecture and technology

### 3.1 Services

| Service | Stack | Hosting |
|:--|:--|:--|
| Web frontend | React 18.3, Vite 6.3, Tailwind CSS 4.1, shadcn/ui, React Router 7 (`createBrowserRouter`), Recharts, MediaPipe Tasks Vision (in-browser face landmarks) | Vercel (rewrites `/api/*` to the backend) |
| Backend API | Node.js 22, Express 5 (ES modules), Mongoose 9, JWT, pdfkit, nodemailer, Sentry | Render (Singapore), health check `GET /api/health` |
| CV/JD matching service | Python FastAPI + Uvicorn, pdfplumber, PyMuPDF, rapidfuzz | Render/Heroku; the backend calls it via `CV_ANALYZER_URL` |
| Database | MongoDB (Atlas) | — |
| Cache / rate limit | Upstash Redis (mandatory in production; server refuses to start without it) | — |

### 3.2 Backend layering

```
Route → Controller → Service → Mongoose Model
```

- **Middleware chain:** helmet → hpp → key sanitizer → `/api` rate limit → CORS → per-route `authJwt` → `requireRole(...)` → audit log.
- **Response shape:** `{ success: true, <key>: data }`, or `{ success: false, error: "<Vietnamese message>" }`.
- **Background jobs (6):**

| Job | What it does |
|:--|:--|
| `bookingReminderJob` | Sends session reminders |
| `bookingStaleSweepJob` (every 20 min) | Cancels unpaid bookings whose start time has passed; flags paid bookings that ended without completion; closes expired job posts; marks interview sessions left `in_progress` for over 24h as `abandoned` |
| `earningsClearanceJob` | Moves mentor earnings from clearing to available after 3 days |
| `ttsCleanupJob` | Cleans up generated audio |
| `aiImprovementMinerJob` (daily) | Builds AI improvement proposals and backtests them |
| Payment expiry handling | A transfer order waits 15 minutes before it expires |

### 3.3 External services

| Service | Used for | When it fails |
|:--|:--|:--|
| LLM (OpenAI-compatible, Anthropic, Gemini or Ollama, auto-detected from `LLM_BASE_URL`; default `gpt-4o-mini`) | Question generation, answer evaluation, rubric scoring, course pre-screening, CV validation tie-break | Retry once; incomplete evaluation goes to the moderation queue |
| ElevenLabs TTS | Interviewer voice (male/female) | D-ID's built-in Azure TTS |
| D-ID `/talks` (current default) / ElevenLabs video `creatify-aurora` (implemented, switch pending measurement) | Lip-sync avatar video | Circuit breaker opens after 3 consecutive failures for 5 min; final fallback is browser Web Speech + still image |
| Cloudinary | Mirrors avatar videos and stores uploads | Local `public/uploads` |
| Google Vision | Emotion detection from single frames (frame discarded after analysis) | Emotion metric skipped |
| Google Identity | Sign in with Google | Email login |
| SePay webhook | Automatic bank-transfer reconciliation | Admin confirms manually |
| Jitsi / JaaS | Mentor meeting room | Public meet.jit.si |
| Sentry, Slack webhook | Error tracking, cost and outage alerts | Log only |

### 3.4 Security

- **Tokens:**
  - Access JWT lasts 15 minutes and carries a `tv` claim that must match `User.tokenVersion`.
  - Refresh token is opaque (`sessionId:secret`), stored as a hash with a pepper; at most 10 sessions per user, each valid 30 days.
- **Logout or password change:** increments `tokenVersion` and revokes all sessions.
- **Brute force:** repeated wrong passwords lock the account (`lockUntil`).
- **Access control:** role-based (RBAC). Admin is deliberately **not** allowed into the moderator area, to separate operations from content quality review.
- **Company isolation:** every `/api/company/*` route filters by `companyId`. Cross-company access returns 403 (covered by integration tests).
- **Other protections:** a prompt-injection rate limiter on AI endpoints. Admin, Platform Moderator and Company Moderator write actions are written to an audit log (`SecurityLog`).

---

## 4. Actors and portals

| Actor (report name) | Code role | Portal |
|:--|:--|:--|
| Guest | — | Public pages |
| Candidate | `customer` | `/dashboard`, `/interview`, `/cv-analysis`, `/cvs`, `/jobs`, `/my-applications`, `/learning-paths`, `/my-courses`, `/my-bookings`, `/profile` |
| Mentor | `mentor` | `/mentor/*` (dashboard, schedule, requests, learning-paths, courses, finance, analytics, reviews) |
| Admin | `admin` | `/admin/*` (users, mentors, companies, bookings, finance, payouts, transfers, analytics, audit log, support, settings) |
| Platform Moderator | `moderator` | `/moderator/*` (queue, questions, company-questions, rubrics, job-reports, ai-improvements, quality, courses) |
| Company Moderator | `company_moderator` | `/company/*` (dashboard, questions, rubrics, jobs, applications) |
| AI System | — | Secondary actor |

The UI always shows the report name, never the raw code role (`roleLabel()`).

---

## 5. Functional modules (detail)

The numbering follows the report's SRS §3 and SDD §IV.3. Modules 3.1–3.21 existed before the capstone. Modules 3.22–3.28 are the capstone modules.

### 5.1 Authentication (3.1)
- Register with email (verification link), sign in, sign in with Google (ID token).
- Forgot and reset password, refresh access token, sign out, manage login sessions (list and revoke).

### 5.2 Account & profile (3.2)
- View and update the account.
- Camera consent for face analysis.
- Close account.

### 5.3 CV Analysis (3.3)

**Steps:**
1. Upload a CV, then analyze it against a JD or by field.
2. The Express backend proxies the call to the Python service.
3. A `CVAnalysis` record is opened as `processing` **before** Python is called, then set to `completed` (one quota unit charged) or `failed` (no charge).
4. Users can view history, view detail, delete, and rate an analysis.

**When Python is down:** field-based analysis falls back to built-in field data, and the record is flagged `fallbackTriggered`.

### 5.4 AI Mock Interview (3.4)

**Session composition:**
- **3 baseline questions:** fixed, all plans. Baseline 1 and 2 carry the competency keys `communication` and `problem_solving`.
- **2 follow-up questions:** Pro/Elite only, generated mid-session from the CV, the JD and the actual answers.
- **Up to 2 company questions:** all plans.
  - If the candidate picked a job post (from "jobs you viewed recently"), the questions come from that job.
  - Otherwise, a random company hiring for the same role category supplies them.

**Flow:**

| Step | Route |
|:--|:--|
| Create session | `POST /api/interviews/sessions` (optional `jobPostId`) |
| Submit each answer, with voice and face metrics | `PATCH /sessions/:id` |
| Generate follow-up questions (Pro) | `POST /sessions/:id/generate-followup-questions` |
| Complete | `POST /sessions/:id/complete` |
| Evaluate | `POST /sessions/:id/evaluate` |

**Evaluation output:**
- Each question gets an SHRM/DDI competency level (0–5) with evidence.
- Each company question also gets `rubricScores[] {criterion, score, evidence quote}`, saved so it is never re-scored.

**Behavioral metrics:**
- Voice: silence, loudness, latency (Web Audio).
- Gaze and head stability (MediaPipe in the browser).
- Emotion (Google Vision on single frames).
- **No face video or image is stored** (NFR-05).

**Other behavior:**
- **Trial interview:** 3 cached baseline questions with light scoring.
- **HITL:** the candidate can press "Report wrong score". The item then shows "Pending review", and the moderator's override score replaces the AI score.

### 5.5 Mentor Discovery, Booking, Mentorship Requests (3.5–3.8)

- **Discovery:** search mentors; view a mentor's profile, availability and reviews. Public URLs use `publicId`.
- **Single booking** (still supported):
  - Status flow: `pending → confirmed → in_progress → completed`, plus `cancelled` and `no_show`.
  - Payment status: `pending | paid | refund_pending | refunded | partial_refund | failed`.
  - The candidate cancels with `DELETE /api/bookings/:id`. The meeting room uses Jitsi.
  - Before creating or rescheduling, the system checks the candidate has no overlapping session with another mentor.
- **Mentorship request:**
  - Status flow: `open → selected → assessing → path_proposed → closed`.
  - The candidate posts a request (optionally linked to a job post, with a CV).
  - Mentors send offers; the candidate selects one; the selected mentor accepts with `accept-assessment`, which creates the free assessment booking.

### 5.6 Subscription, Course Learning, Cart, Reviews/Reports, Notifications, Mentor profile/courses/finance, Moderation, Admin (3.9–3.21)

- **Plans:** Free / Pro 99,000 VND per month / Elite 199,000 VND per month. Yearly price = monthly × 12.
- **Courses:**
  - Mentors create video courses, then submit them for review. Status flow: `draft → pending_review → published`, plus `pending_update` and `archived`.
  - AI pre-screening runs on submit (see §5.10).
  - Candidates buy a course alone or through the cart (one QR code for the whole order), then learn with saved progress.
- **Reviews and reports:** the candidate rates a mentor after a session and can report a mentor, a course, content or an AI result. Admin hides or shows reviews and handles abuse reports.
- **Notifications:** in-app (with a bell) and email, for every main event.
- **Mentor finance:** earnings move clearing → available (after 3 days). The mentor requests a payout; status flow `pending → approved → processing → paid`, or `rejected`.
- **Admin finance:**
  - Revenue split by source: booking, course, subscription, learning path.
  - Learning path bookings and free bookings are excluded from booking revenue, so nothing is counted twice.

### 5.7 Candidate Profile (3.22) — capstone
- A `CandidateProfile` is created automatically on first visit. It holds: headline, target roles, default CV, competencies.
- **Competency aggregation** (`competencyProfileService.recomputeCompetencyProfile`, event-driven):
  - **Sources:**
    - completed AI interviews (per question, using the moderator override when there is one);
    - mentor scores from finished learning-path sessions;
    - completed courses (shown as a source only; they do not change the level).
  - **Level calculation:** weighted average of the 5 latest AI scores (weight 1) and the 3 latest mentor scores (weight 2).
  - **No evidence:** if `evidenceCount = 0`, the profile shows "Not enough data", never a low level.
  - **Excluded:** abandoned interviews.
- **Endpoints:**
  - `GET/PATCH /api/profile/me`
  - `GET /api/profile/me/competencies` ("verified" competency cards that link to their sources)
  - `GET /api/profile/me/company-metrics[/:companyId]`

### 5.8 CV Portfolio (3.23) — capstone
- Many `CVDocument`s per user; exactly one is the default.
- Actions: duplicate, versioning, delete.
- **Upload validation:** the Python `/validate` endpoint checks the file is a CV (experience, education, skills and contact sections, with an LLM tie-break). Images and invoices are rejected with a Vietnamese error.
- **Best-fit:** `POST /api/cv/best-fit` ranks several CVs against one JD and gives reasons and gaps.
- **CV editor** (`/cvs/:id/edit`):
  - Extracts the PDF into structured sections, edits per section and applies AI bullet suggestions.
  - Exports a Vietnamese PDF from the backend (`POST /api/cvs/:id/export-pdf`, pdfkit + DejaVu font).

### 5.9 Partner Companies (3.25) — capstone
- **Admin:**
  - Creates, edits and suspends or reactivates a `Company` (status `active | suspended`).
  - A suspended company's moderators are blocked.
- **Invites:**
  - Admin invites the Company Moderator by email.
  - The token is stored as a hash and expires after 7 days. Invite status: `pending | accepted | revoked | expired`.
  - Accepting creates a new `company_moderator` account and lands on `/company`.
  - An email that already belongs to an account with another role is refused.
- **MVP limit:** one Company Moderator per company (the model allows several).

### 5.10 Company Evaluation: questions and rubrics (3.26) — capstone

**Company questions** (`QuestionBank` with `orgId = companyId`):
- **Two ways in:**
  - AI generates 8–12 draft questions per role category (SHRM/DDI-grounded, duplicates removed by text hash).
  - The company uploads questions per job post.
- **Approval:**
  - Tier 1: the Company Moderator approves, edits or rejects; approved questions move to `pending_platform_review`.
  - Tier 2: a Platform Moderator approves or rejects.
- **Status flow:** `draft → pending_review → pending_platform_review → approved | rejected`, plus `deprecated`.
- **Video:** approved questions get their avatar video pre-generated and cached.

**Company rubric** (`CompanyRubric`):
- **Content:** criteria with weights summing to 100%. Each criterion has:
  - one SHRM/DDI key (`shrmKey`);
  - a description for each level 0–5;
  - the questions it applies to.
- **Status flow:** `draft → pending_review → approved | rejected`; the previous approved version becomes `archived`.
- **Rule:** one approved rubric per (company, role category).
- **Review:** the Platform Moderator approves or rejects with a note. An AI review warns about wrong SHRM mapping and vague or overlapping level descriptions.

### 5.11 Job Posts & Applications (3.24) — capstone

**Job posts:**
- **Fields:** role category, level (`intern … lead`), employment type, work mode, required competencies (key + minimum level), required skills, optional approved rubric of the same company, `closesAt`.
- **Status flow:** `draft → published → closed`, or `hidden`. Expired jobs close automatically.
- **No pre-approval:** a reported job goes to the Platform Moderator, who can hide it.
- **Public endpoints:**
  - `GET /api/jobs` (filter by role, company, level)
  - `GET /api/jobs/:id` (records the last 5 viewed jobs)
  - `GET /api/jobs/recent`
  - `GET /api/jobs/:id/gap`: profile competencies vs required competencies, plus default CV vs required skills

**Candidate–company metrics:** per (candidate, company) the system tracks the number of company questions answered, the average score per rubric criterion, the latest date, and the sessions.

**Applications:**
- **Apply:** `POST /api/jobs/:id/apply` with a CV and **mandatory consent**. It stores a **snapshot** of the profile and the candidate–company metrics.
- **Status flow:** `submitted → viewed → shortlisted | rejected`.
- **Withdraw:** possible from `submitted` or `viewed`. After withdrawal the company sees only the name and "Withdrawn"; the snapshot is hidden.
- **Company side:** the company sees only consented, non-withdrawn applications of its own company: CV, competency cards, metrics, and answers with rubric scores. Each status change notifies the candidate.

### 5.12 AI Quality Loop (3.27) — capstone
- **Moderation queue** (`ModerationItem`):
  - Types: `question_report`, `evaluation_report`, `evaluation_incomplete` (interview HITL queue); `job_post_report` (separate screen); `course_prescreen` (not queued).
  - Status flow: `open → in_review → resolved | dismissed`.
  - Actions: dismiss, deprecate question, edit question, override score, hide job.
- **PromptVersion:** a registry of prompts (`eval-v1`, `followup-v1`, `companyq-v1`, `prescreen-v1`, `rubric-v1`, `rubricreview-v1`, `anchor-v1`). Exactly one version per key is active, and each result records which version produced it.
- **Learning from Reviews** (`aiImprovementMinerJob`, daily):
  1. Groups resolved moderation items. Once **5 or more** of the same kind exist, it creates an `AIImprovementProposal` with an inactive prompt version.
     - Proposal targets: `question_gen | evaluation`.
     - Proposal kinds: `few_shot | prompt_change | calibration | rubric_anchor`.
  2. **Rubric anchors:** approved rubric criteria from **3 or more companies that agreed to the terms**, with the same `shrmKey`, are anonymized into example anchors.
  3. **Backtest:** runs the proposal on the 20-answer human-graded benchmark (AI-01) plus 10 past answers and stores the before/after scores.
  4. The Platform Moderator approves (activates the new version), rejects, or rolls back to the previous version.
  - Proposal status flow: `proposed → approved | rejected → rolled_back`.
- **Quality Dashboard:**
  - AI–moderator agreement, pending items, rubrics waiting and review time.
  - Correction rate before and after each prompt version.
- **Cost monitoring:** each AI call writes a `CostEvent`; Slack alerts fire on daily thresholds (e.g. rubric scoring $2 or 300 calls per day; course pre-screen $1 or 50 calls per day).
- **Course pre-screening:** checks content completeness, video, description and violation signals; uses a cheaper model; the mentor sees warnings before submitting.

### 5.13 Learning Path (3.28) — capstone

Collections: `LearningPath` and `LearningPathSession`.

| Step | What happens |
|:--|:--|
| 1. Request | The candidate posts a mentorship request (optional job post, CV) |
| 2. Assessment | The selected mentor runs a **free assessment session** (`Booking.sessionType = assessment`, 0 VND) and scores each competency 0–5 |
| 3. Draft | The mentor drafts the path: sessions with goals, SHRM keys and one package price. The editor suggests missing competencies from the profile and the job's required competencies |
| 4. Propose | `propose` needs at least 1 session, a price, and a completed assessment |
| 5. Review | The candidate `accept`s or uses `request-revision` with a note; `version` increments on each resend |
| 6. Pay | The candidate pays the whole package once by bank transfer (`Payment.type = learning_path`, reference `PI…`); SePay confirms automatically, or the admin confirms manually |
| 7. Schedule | The candidate schedules sessions one by one; a session opens **only when the previous one is passed** |
| 8. Outcome | The mentor records `passed`/`not_passed` with per-competency scores and feedback |
| 9. Retake | First `not_passed` creates a free retake session. From the second retake on, the mentor proposes a paid supplementary session (`pending_payment`) |
| 10. Complete | When the last session passes, the path becomes `completed` and the competency profile is recalculated |

**Statuses:**
- Path: `draft → proposed → revision_requested → pending_payment → active → completed`, or `cancelled`.
- Session: `planned → scheduled → done`, plus `pending_payment` and `cancelled`; outcome `passed | not_passed`.
- Mentorship request: `open → selected → assessing → path_proposed → closed`.

**Assessment limits:** at most 1 unfinished free assessment at a time, and 2 per 30 days.
- A candidate no-show counts as used.
- A mentor no-show does not count.
- A cancelled assessment does not count.

**Money rules:**
- **Split:** `share_i = floor(T/n)`; the last session takes the remainder. Example: T = 1,000,000, n = 3 → 333,333 / 333,333 / 333,334.
- **Platform fee per session:** `round(share × rate)`.
- **Retake** share = 0.
- **Mentor earnings:** credited per finished session (`totalAmount − platformFee`) into clearing.
- **Cancellation** (admin): refund = T − sum of shares of finished original sessions.
- **Exempt from normal booking rules:** cancel, no-show and refund flows of single bookings are blocked for learning-path and assessment bookings (no per-session refund or credit).

### 5.14 Recommendations (part of 3.22)
`GET /api/recommendations/me` scores mentors, courses and open jobs with **weighted rules** (no LLM). Each item carries one reason line.

- **"Missing competency"** = a competency that has evidence and is below level 3.
- **Mentors:** strongly matched if they taught learning-path sessions on that key; also matched by keywords in their profile; plus their rating.
- **Courses:** keyword match; courses already enrolled are excluded.
- **Jobs:** share of required competencies already met, plus a bonus when the job matches the candidate's target role.

---

## 6. Data model (39 collections)

The tables group collections by module. Capstone collections are marked ★. The legacy `Achievement` model file still exists in `backend/src/models/` but no route or service uses it (the news feature was removed), so it is not listed.

| Group | Collections |
|:--|:--|
| Identity | `User` (role, plan, quotas, companyId, tokenVersion, authSessions), `SecurityLog`, `UserEvent`, `Activity` |
| Candidate | `CandidateProfile`★, `CVDocument`★, `CVAnalysis`, `InterviewSession` |
| Mentor | `Mentor`, `MentorKnowledge`, `PayoutRequest`, `Review` |
| Mentoring | `MentorshipRequest`, `Booking`, `LearningPath`★, `LearningPathSession`★ |
| Commerce | `Payment`, `Subscription`, `Course`, `Enrollment`, `Cart`, `CartOrder`, `Coupon`, `CourseQA`, `SepayWebhookEvent` |
| Company | `Company`★, `CompanyInvite`★, `CompanyRubric`★, `JobPost`★, `Application`★, `CompanyPractice`★ (V4), `CompanyPracticeRound`★ (V4) |
| AI and quality | `QuestionBank`, `ModerationItem`, `PromptVersion`★, `AIImprovementProposal`★, `CostEvent`, `Report`, `Notification` |

**Key relations:**
- `User 1–1 Mentor` (for role mentor); `User 1–1 CandidateProfile`; `User 1–N CVDocument`.
- `MentorshipRequest 1–1 LearningPath` (open one); `LearningPath 1–N LearningPathSession`; `LearningPathSession 1–1 Booking`.
- `Company 1–N User(company_moderator)`, `1–N JobPost`, `1–N CompanyRubric`, `1–N QuestionBank(orgId)`.
- `JobPost 1–N Application`; `Application N–1 CVDocument`.
- `InterviewSession.companyQuestions[] → QuestionBank, Company, JobPost, CompanyRubric`.
- `Payment.referenceModel ∈ {Booking, Subscription, Enrollment, LearningPath}`.

**Competency framework** (`config/competencies.json`, version `2026-11-v1`):
- 20 keys: problem_solving, communication, teamwork, leadership, adaptability, technical_learning, planning_execution, innovation, customer_focus, integrity, accountability, data_driven_decision, stakeholder_management, conflict_resolution, coaching_development, strategic_thinking, emotional_intelligence, results_orientation, risk_management, cross_functional_influence.
- 6-level scale: 0 Not demonstrated, 1 Weak, 2 Developing, 3 Proficient (**pass threshold**), 4 Strong, 5 Outstanding.
- AI calibration (`offset −1`, `maxLevel 4`) is still **provisional**.

**Role categories** (`config/roleCategories.json`, 17): software_engineer, frontend, backend, fullstack, mobile, devops, qa_tester, data_engineer, data_analyst, ai_ml, business_analyst, product_manager, project_manager, ui_ux_designer, marketing, sales, hr.

---

## 7. Business rules to quote

| Rule | Value |
|:--|:--|
| Free plan quota | 3 CV analyses, 1 interview (3 baseline questions) |
| Pro quota (99,000 VND/month) | 10 CV analyses, 3 interviews per month, 5 questions per interview (follow-ups), 5% off bookings and courses |
| Elite quota (199,000 VND/month) | 30 CV analyses, 8 interviews per month, 5 questions, 10% off |
| Plan discount | Paid by the platform; mentor income is not affected |
| Platform fee (defaults, configurable per mentor) | Booking 30% (20% for early mentors); course 35% (25% for early mentors) |
| Transfer order validity | 15 minutes |
| Mentor earnings hold | 3 days |
| Company invite validity | 7 days |
| Free assessment limit | 1 unfinished at a time, 2 per 30 days |
| Free retake | 1 per session; further retakes are paid supplementary sessions |
| Recently viewed jobs | Last 5 kept; 3 shown at interview setup |
| Company questions per interview | At most 2, after the 3 baseline questions |
| AI improvement proposal threshold | 5 or more reviews of the same kind (configurable) |
| Rubric anchors | Approved criteria from 3 or more consenting companies with the same `shrmKey` |
| Abandoned interview | `in_progress` for over 24h → `abandoned`, excluded from statistics and profile |
| Avatar video circuit breaker | Opens after 3 consecutive failures, resets after 5 min |
| Refresh sessions | At most 10 per user, 30 days each |

**Payment rail:** bank transfer is the only live channel.
1. The system creates a pending payment with a `PI…` reference.
2. The user transfers money using the QR code and confirms the transfer.
3. The SePay webhook (`POST /api/payments/webhook/sepay`) matches the reference, or the admin confirms manually.
4. Payment status becomes `success`, and the target (booking, course, cart, plan, learning path) is activated.

MoMo, ZaloPay and VNPay exist only as stubs and are disabled in production.

---

## 8. Non-functional requirements: status (be honest in the report)

| Code | Target | Status |
|:--|:--|:--|
| NFR-01 | CV/JD analysis ≤ 60 s | Timing is logged (`cv_analysis_timing`). **Not yet measured** (30 samples needed) |
| NFR-02 | New avatar video ≤ 130 s; cached video almost instant | Timing is logged (`avatar_video_timing`). **Not yet measured**. Threshold for "instant" not fixed |
| NFR-03 | Bank transfer reconciled within seconds | `SepayWebhookEvent.processingMs` recorded; measurement script ready. **Not yet measured** (20 real transfers needed); proposed threshold p95 ≤ 5 s |
| NFR-04 | 100 concurrent users | k6 script ready (`backend/tests/load/k6-load-100vus.js`); mock mode means the test makes no paid AI calls. **Not yet run on staging** |
| NFR-05 | No facial video stored | Met by design: frames are analyzed and discarded; only numeric metrics are kept |
| NFR-06 | Share data only after apply + consent | Met: consent is mandatory, a snapshot is taken, withdrawal hides it, cross-company access is blocked (integration test). Gap: Company Moderator **read** access is not yet audit-logged |

Earlier draft numbers for NFR-01, 02 and 04 were simulated and have been removed. **Do not reuse old figures.** Leave placeholders until the real measurements are added.

---

## 9. Testing facts (for report section V)

**Unit and integration tests (all passing on 25/11/2026):**

| Suite | Tool | Result |
|:--|:--|:--|
| Backend unit + integration | `node:test` | 961/961 pass |
| Backend DTO tests | Jest | 25/25 pass |
| Python CV service | `unittest` | 45/45 pass |
| Frontend utils | `node:test` | 209/209 pass |

- Integration tests use an in-memory MongoDB (`mongodb-memory-server`), so no real database is needed.
- **Notable integration tests:**
  - full learning-path flow from request to completed (LP-17);
  - consent, withdrawal, cross-company access and hidden jobs (JB-10);
  - company access isolation for every `/api/company/*` route;
  - mock AI mode writes no cost events.
- **AI benchmark (AI-01):** 20 reference answers, graded independently by team members on the 0–4 scale. Only 2 grade sheets are in so far (calibration still provisional).

**Manual system test:** a 7-step demo scenario (B1–B7) plus per-role scenarios (R1–R11) in `docs/report/qa-06-test-scenarios.md`. **Not yet executed on staging.**

**Load test:** k6 with 100 virtual users on staging (rate limits relaxed via `LOAD_TEST=true`, AI mocked). Pending.

**End-to-end demo scenario:**
1. Admin creates a company and invites the Company Moderator.
2. The Company Moderator approves questions and builds a rubric; the Platform Moderator approves the rubric; the Company Moderator publishes a job.
3. The candidate has 2 CVs, views the job and its gaps, practises an interview with the company's questions, and is scored on SHRM/DDI plus the company rubric.
4. The candidate requests a mentor for the job; the free assessment runs; the mentor proposes a 3-session path; the candidate pays by transfer and SePay confirms.
5. Session 2 is not passed, the retake is passed, and the competency profile updates.
6. The candidate applies with consent; the Company Moderator views CV, profile and rubric scores and shortlists.
7. The candidate reports a wrong score; the Platform Moderator re-scores; an AI improvement is proposed and approved.

**Tools:** node:test, Jest, mongodb-memory-server, Python unittest, k6, Postman (`POSTMAN_TESTING.md`), Sentry, GitHub pull requests with review.

---

## 10. Deployment and installation (for report section VI)

**Requirements:** Node.js 22, Python 3.12 (`runtime.txt`: 3.12.8), MongoDB, and Redis (Upstash) in production.

**Local run:** three terminals.

| Service | Commands | Port |
|:--|:--|:--|
| Backend | `cd backend && npm install && npm run dev` | 5000 |
| Frontend | `cd frontend && npm install && npm run dev` | 5173 (proxies `/api` to 5000) |
| CV service | `cd cv_jd_matching && pip install -r requirements.txt && python -m uvicorn main:app --port 8000` | 8000 |

**Environment variables:**
- Required: `MONGO_URI`, `LLM_API_KEY`, `LLM_BASE_URL`.
- Recommended: `JWT_SECRET`, `CORS_ORIGIN`, `GOOGLE_CLIENT_ID`, `CV_ANALYZER_URL`.
- Optional: ElevenLabs, D-ID, Cloudinary, Google Vision, JaaS, SePay, Sentry, mail, Slack.
- Production: `REFRESH_TOKEN_PEPPER` and Upstash Redis are mandatory.
- Frontend: `VITE_GOOGLE_CLIENT_ID`.

**Seed data:**
- `npm run seed:all` creates the dev accounts below, all with password `Dev123456`:
  - `customer@dev.local`
  - `mentor@dev.local`
  - `admin@dev.local`
  - `moderator@dev.local`
  - `enterprise@dev.local` (Company Moderator)
- `npm run seed:demo-staging` creates the demo scenario data.

**Production hosting:** backend on Render (`render.yaml`, Singapore); frontend on Vercel (`vercel.json` rewrites `/api` and `/uploads` to Render); CV service on Render/Heroku.

---

## 11. Known limitations (for report I.6.2 "Project Limitations")

1. **Unmeasured NFRs.** NFR-01 to NFR-04 had no measured results at the time of writing; logging and scripts are in place.
2. **Provisional calibration.** SHRM/DDI AI calibration is provisional: the benchmark has 2 of 4 grade sheets, and the AI level is capped at 4.
3. **Unproven learning loop.** "Learning from Reviews" is shown with seeded review data; there is not yet enough real moderator traffic to prove improvement. It changes prompts only, with no fine-tuning.
4. **Avatar limits.** The avatar is photo-based lip-sync (no body gestures). The move from D-ID to ElevenLabs video is implemented but not switched on yet. New follow-up videos take tens of seconds; without a working provider, the browser voice and a still image are used.
5. **Payments.** Bank transfer + SePay only; there is no card or e-wallet gateway.
6. **One Company Moderator per company** in the MVP.
7. **Rule-based recommendations** (no machine-learning ranking).
8. **Read access not logged.** Company Moderator read access to candidate data is not yet audit-logged; only write actions are.
9. **Large frontend bundle.** The main bundle is about 3.2 MB (831 KB gzip) with no route-level code splitting, so first load is slow on weak networks.
10. **Web only.** The product is a responsive web app; there is no mobile app.

---

## 12. Corrections needed in the current report draft

| Where | Current text | Should be |
|:--|:--|:--|
| UC-10 and elsewhere | "Premium" plan | Plans are **Free / Pro / Elite** |
| Learning path terminology, ERD entity `SESSION_ATTEMPT` | "Learning Plan", `SESSION_ATTEMPT` | Code uses **LearningPath** and **LearningPathSession** (a retake is a new `LearningPathSession` with `retakeOf`). Booking links via `learningPathId` / `learningPathSessionId`; the assessment is a `Booking` with `sessionType: assessment` |
| BR-28 | "further retakes require a plan revision that the candidate approves and pays for" | Second and later retakes: the mentor creates a **paid supplementary session** (`POST /learning-paths/:id/sessions/:sid/supplementary`, status `pending_payment`) |
| Other Requirements, row 4 | "Single mentor sessions outside a learning plan — replaced" | Single bookings **still exist**; the learning path reuses `Booking` for its sessions |
| IV.3.3 heading | "3.3 CV Analysis3.3.1 Upload & Analyze CV" (merged), and 3.3.2 / 3.3.3 have the same title | Split the heading; 3.3.3 should be "View CV Analysis Detail" |
| IV.3.9–3.21 | Headings only | Main flows: use the PNGs in `docs/detailed-design/v2/png/`; secondary operations get no diagram (see `docs/detailed-design/v2/README.md`) |
| IV.3.22–3.28 | Missing | Capstone modules; see section 13 |
| I.6.2 | "khi làm xong rồi mới viết" | Use section 11 |
| V, VI | Template text | Use sections 9 and 10 |
| Cover page | "October 2026" | Update to the submission month |
| Model count | Any mention of 28, 40 or 41 models | 39 collections in use (40 model files; `Achievement` is unused) |

---

## 13. Diagram inventory

| Report section | Existing source | State |
|:--|:--|:--|
| IV.3.1–3.30 class + sequence (main flows) | `docs/detailed-design/v2/` (36 use cases, PlantUML + PNG/SVG; draw.io copies in `v2/drawio/`, 17 files) | Redrawn 14/12/2026 from code; replaces `docs/detailed-design/archive/3.x_*.drawio` in the report |
| 3.22 Candidate Profile | `_archive/3.22_Candidate_Profile.drawio` (4 functions) | Drawn before implementation; needs re-check against the code (aggregation rules changed in PR-06) |
| 3.23 CV Portfolio | `_archive/3.23_CV_Portfolio.drawio` (3 functions) | Needs re-check |
| 3.24 Job Posts & Applications | `_archive/3.24_*.drawio` (6 functions) + Mermaid sequences in `docs/report/SDD.md` | The draw.io version is **outdated**: "Practice for Job Post" was replaced by company questions inside the AI interview. The Mermaid sequences match the code |
| 3.25 Partner Companies | `_archive/3.25_*.drawio` (3 functions) | Needs re-check |
| 3.26 Company Evaluation | `_archive/3.26_*.drawio` (4 functions) | Needs update for two-tier company-question approval and upload per job |
| 3.27 AI Quality Loop | `_archive/3.27_*.drawio` (4 functions) | Needs update for PromptVersion, backtest, rollback, rubric anchors |
| 3.28 Learning Path | Mermaid sequences in `docs/report/SDD.md` (5 sequences, match the code) | No class diagrams; no draw.io file |
| Use case diagram, screen flows, conceptual ERD, architecture, package diagrams | Already in the report as images; draw.io sources for context, conceptual and business flow in `docs/` | The ERD must add the capstone entities (§6); the use case diagram must cover the capstone UCs |
| State machines | Text only (`docs/STATE_MACHINES.md`) | Can be drawn for LearningPath, LearningPathSession, MentorshipRequest, QuestionBank, CompanyRubric, JobPost, Application, ModerationItem, AIImprovementProposal, Booking, Payment |
