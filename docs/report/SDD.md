# Software Design Description

> Extracted without changes from the capstone report `FA26SE210_NguyenThiCamHuong_FinalReport.docx` (saved 2026-11-09) for review BM02.
> Diagram figures are stored in `figures/`; screenshots and detailed-design images stay in the report. Editable diagrams: `docs/detailed-design/`.

[Provide final software design information follow the template as part II in the Report  4]

### 1. System Design

#### 1.1 System Architecture

![Figure 4.1.1.1 System Architecture](figures/image220.png)

*Figure 4.1.1.1 System Architecture*

#### 1.2 Package Diagram

##### 1.2.1. Backend Package Diagram

![Figure 4.1.2.1 Backend Package Diagram](figures/image126.png)

*Figure 4.1.2.1 Backend Package Diagram*

##### 1.2.2. Web Application Package Diagram

![Figure 4.1.2.2 Web Application Package Diagram](figures/image198.png)

*Figure 4.1.2.2 Web Application Package Diagram*

##### 1.2.3. AI Service Package Diagram

![Figure 4.1.2.3 AI Service Package Diagram](figures/image228.png)

*Figure 4.1.2.3 AI Service Package Diagram*

### 2. Database Design

Conceptual ERD

![Figure 4.2.1 : Conceptual ERD](figures/image61.png)

*Figure 4.2.1 : Conceptual ERD*

Logical ERD

![Figure 4.2.2 : Logical ERD](figures/image140.png)

*Figure 4.2.2 : Logical ERD*

Entities Description

Table 4.2 : Table Descriptions

| No | Table | Type | Description |
| --- | --- | --- | --- |
| 1 | USER | Collection | Stores every account (candidate, mentor, admin, platform moderator, company moderator) with login credentials (email, Google, Supabase), role, linked company, plan and expiry, usage quota, refresh sessions, verification and active status. |
| 2 | MENTOR | Collection | Stores the mentor profile linked to a user: public ID, title, specialties, hourly price, session types, weekly availability, finance balances and bank account, platform fee pricing, status, verification and the reviewing admin. |
| 3 | PAYOUT_REQUEST | Collection | Stores a withdrawal request from a mentor or a partner company: amount, payout bank account, status, requesting and reviewing user, transfer reference and paid date. |
| 4 | MENTOR_KNOWLEDGE | Collection | Stores the notes a mentor captures after one booking: questions asked, common mistakes and key insights, reused to enrich AI interviews. |
| 5 | MENTORSHIP_REQUEST | Collection | Stores a candidate's request for mentoring: title, target position and job post, session type, budget, uploaded CV and JD, status, selected mentor and the assessment booking. |
| 6 | MENTORSHIP_OFFER | Embedded in MENTORSHIP_REQUEST | Stores each mentor's offer on a request: message, availability, price estimate and status. |
| 7 | BOOKING | Collection | Stores every mentor meeting (regular session, assessment session or learning path session): date, time slot, duration, status, price, platform fee, VAT, coupon, bank-transfer payment state, reschedule history, cancellation and refund, rebook credit, mentor check-in and earnings clearance. |
| 8 | LEARNING_PATH | Collection | Stores the personalized learning path a mentor proposes from an accepted request: candidate, mentor, target job post, goal, version, revision note, total amount, payment reference and status from proposal to completion or cancellation. |
| 9 | LEARNING_PATH_SESSION | Collection | Stores each ordered session of a learning path: title, objectives, targeted SHRM/DDI competencies, revenue share, status, linked booking, attempt number and retaken session, outcome (passed or not passed) and per-competency feedback. |
| 10 | CANDIDATE_PROFILE | Collection | Stores the single competency profile of a candidate: headline, target roles, years of experience, default CV, competency levels aggregated from AI interviews, mentor sessions and company practice rounds, and recently viewed job posts. |
| 11 | COMPETENCY_SCORE | Embedded in CANDIDATE_PROFILE | Stores the candidate's level and score on one SHRM/DDI competency, the evidence count and the list of sources that produced it. |
| 12 | CV_DOCUMENT | Collection | Stores each CV in a candidate's portfolio: title, target role, uploaded file or structured content, skills, version and parent CV, default flag, validation result and the latest analysis. |
| 13 | CV_ANALYSIS | Collection | Stores each CV-JD analysis run: CV and JD text or files, mode, tier, result (skills, match score, quality scores, rewritten bullets and missing-skill suggestions), status, quota charge and processing metadata. |
| 14 | INTERVIEW_SESSION | Collection | Stores an AI mock interview: candidate, interviewer gender, plan at the time, questions served (baseline, follow-up and company questions), answers, behavioral summary, AI feedback, status and share link. |
| 15 | INTERVIEW_ANSWER | Embedded in INTERVIEW_SESSION | Stores one answer: question index, source question in the bank, question text, transcript, duration, company rubric scoring, moderator override, red flags, behavioral data and incomplete-evaluation flag. |
| 16 | ANSWER_SCORE | Embedded in INTERVIEW_ANSWER | Stores the score of one answer on one company rubric criterion: criterion key and name, mapped SHRM key, weight, score and quoted evidence. |
| 17 | APPLICATION | Collection | Stores a candidate's application to a job post: company, CV used, consent (time, scope, version), profile snapshot, status with history, and submitted, viewed, decided and withdrawn dates. |
| 18 | COMPANY_PRACTICE | Collection | Stores a candidate's purchase of a company interview practice package for one job post: CV, consent, snapshot of the rounds, total amount, payment reference and status. |
| 19 | COMPANY_PRACTICE_ROUND | Collection | Stores one practice round run by the company: order, name, duration, rubric, schedule (date, time slot), status, outcome, rubric scores, feedback, no-show, guest meeting link, revenue share and earnings clearance. |
| 20 | JOB_POST | Collection | Stores a job post of a partner company: title, role category, level, work mode, required skills, linked rubric, company practice program (price, rounds, schedule), status, closing date and hiding moderator. |
| 21 | JOB_REQUIREMENT | Embedded in JOB_POST | Stores each SHRM/DDI competency a job post requires with its minimum level. |
| 22 | COMPANY_RUBRIC | Collection | Stores a versioned scoring rubric a company builds for a role category: title, status, criteria, AI review result, platform moderator note and creator. |
| 23 | RUBRIC_CRITERION | Embedded in COMPANY_RUBRIC | Stores each rubric criterion: name, mapped SHRM key, weight, level descriptors and linked bank questions. |
| 24 | COMPANY | Collection | Stores partner companies: name, unique slug, industry, size, tax code, status, practice fee rate, payout account, finance balances and rubric sharing consent. |
| 25 | COMPANY_INVITE | Collection | Stores an invitation for a company moderator to join a company: email, token hash, status, expiry, accepted rubric terms and inviting user. |
| 26 | QUESTION_BANK | Collection | Stores interview questions by layer, seniority, competency and role category with STAR guidance, source (AI, platform or company), owning company and job post, review status, revision history, usage statistics and creator; text is unique per company. |
| 27 | AI_IMPROVEMENT_PROPOSAL | Collection | Stores an AI improvement proposal mined from resolved moderation items: target prompt, evidence (moderation items, rubrics, score deltas), prompt before and after, backtest result and the reviewing moderator. |
| 28 | PROMPT_VERSION | Collection | Stores each version of an AI prompt: key, version, template, few-shot examples, active flag, activation history and the activating user. |
| 29 | PAYMENT | Collection | Stores each payment by bank transfer (SePay) for a booking, course, subscription, learning path or company practice: reference to that record, amount, provider reference, status, refund and invoice details. |
| 30 | SUBSCRIPTION | Collection | Stores a user's Pro or Elite plan: billing cycle, start, expiry and cancellation dates, renewal history, discount and auto-renew flag. |
| 31 | CART | Collection | Stores the list of courses a candidate has added before checkout. |
| 32 | CART_ORDER | Collection | Stores a course checkout order: order reference (bank transfer content), total, coupon, status, payment expiry, fulfillment and the confirming admin. |
| 33 | CART_ORDER_ITEM | Embedded in CART_ORDER | Stores each course line in an order: course, created enrollment, title, original and final price, discounts and platform fee. |
| 34 | COUPON | Collection | Stores discount codes: type, value, applicable items, expiry, active flag and usage by user. |
| 35 | COURSE | Collection | Stores a video course authored by a mentor: title, level, topics, modules, price and discount, statistics, status, AI pre-screen result and the reviewing moderator. |
| 36 | MODULE | Embedded in COURSE | Stores a course section with its title and display order. |
| 37 | LESSON | Embedded in MODULE | Stores a lesson: type, video or document URL, duration, resources, order and free-preview flag. |
| 38 | ENROLLMENT | Collection | Stores a candidate's access to a course: originating cart order, completed lessons, progress, notes, certificate, price paid, platform fee, payment state and earnings clearance. |
| 39 | COURSE_QA | Collection | Stores a question a learner asks on a lesson with its answers (from learners or the mentor), upvotes and pinned flag. |
| 40 | REVIEW | Collection | Stores a candidate's rating and comment on a mentor or a course, the related booking, attachments, mentor reply and visibility. |
| 41 | REPORT | Collection | Stores user reports on a mentor, booking, review, course, AI interview question or evaluation, or job post: reason code, description, evidence, status, resolution and resolver. |
| 42 | MODERATION_ITEM | Collection | Stores a moderation queue item (from a report, an incomplete AI evaluation, a course pre-screen or a job post report): type, status, priority, references, content snapshot, assigned moderator and resolution. |
| 43 | NOTIFICATION | Collection | Stores in-app notifications per user with type, title, body, read flag and links to the related record. |
| 44 | ACTIVITY | Collection | Stores the activity feed shown on a user's dashboard: type, description and reference. |
| 45 | USER_EVENT | Collection | Stores page and action analytics events per user: route, action, duration and client session. |
| 46 | SECURITY_LOG | Collection | Stores security and audit events (prompt injection attempts, rate-limit hits, suspicious AI output, admin, moderator, company moderator and mentor actions): type, details, IP address and user agent. |
| 47 | COST_EVENT | Collection | Stores the cost ledger of paid AI and media calls: kind, model, cost in USD and VND and cache hit. |
| 48 | SEPAY_WEBHOOK_EVENT | Collection | Stores each SePay bank-transfer webhook received: SePay ID (unique), amount, order reference, matched record, processing status and timing. |
| 49 | ACHIEVEMENT | Collection | Stores the platform achievements and news published on the public achievements page. |

### 3. Detailed Design

#### 3.1 Authentication

##### 3.1.1 Sign Up

3.1.1.1 Sign Up - Class

![Figure 3.1.1.1 Class Diagram](../detailed-design/v2/png/3.1.1_SignUp_Class.png)

*Figure 3.1.1.1 Class Diagram*

3.1.1.2 Sign Up - Sequence

![Figure 3.1.1.2 Sequence Diagram](../detailed-design/v2/png/3.1.1_SignUp_Sequence.png)

*Figure 3.1.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.1.1_SignUp.md`](../detailed-design/v2/mapping/3.1.1_SignUp.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.1.1_SignUp_*.puml`.*

##### 3.1.2 Verify Email

*Thao tác phụ, không vẽ diagram riêng: thao tác xác thực phụ.*

##### 3.1.3 Sign In

3.1.3.1 Sign In - Class

![Figure 3.1.3.1 Class Diagram](../detailed-design/v2/png/3.1.3_SignIn_Class.png)

*Figure 3.1.3.1 Class Diagram*

3.1.3.2 Sign In - Sequence

![Figure 3.1.3.2 Sequence Diagram](../detailed-design/v2/png/3.1.3_SignIn_Sequence.png)

*Figure 3.1.3.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.1.3_SignIn.md`](../detailed-design/v2/mapping/3.1.3_SignIn.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.1.3_SignIn_*.puml`.*

##### 3.1.4 Sign In with Google

*Thao tác phụ, không vẽ diagram riêng: thao tác xác thực phụ.*

##### 3.1.5 Forgot & Reset Password

*Thao tác phụ, không vẽ diagram riêng: thao tác xác thực phụ.*

##### 3.1.6 Refresh Access Token

*Thao tác phụ, không vẽ diagram riêng: thao tác xác thực phụ.*

##### 3.1.7 Sign Out

*Thao tác phụ, không vẽ diagram riêng: thao tác xác thực phụ.*

##### 3.1.8 Manage Login Sessions

*Thao tác phụ, không vẽ diagram riêng: thao tác xác thực phụ.*

#### 3.2 Account Profile

##### 3.2.1 View Profile

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.2.2 Update Profile

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.2.3 Update Camera Consent

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.2.4 Close Account

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

#### 3.3 CV Analysis

##### 3.3.1 Upload & Analyze CV

3.3.1.1 Upload & Analyze CV - Class

![Figure 3.3.1.1 Class Diagram](../detailed-design/v2/png/3.3.1_UploadAnalyzeCV_Class.png)

*Figure 3.3.1.1 Class Diagram*

3.3.1.2 Upload & Analyze CV - Sequence

![Figure 3.3.1.2 Sequence Diagram](../detailed-design/v2/png/3.3.1_UploadAnalyzeCV_Sequence.png)

*Figure 3.3.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.3.1_UploadAnalyzeCV.md`](../detailed-design/v2/mapping/3.3.1_UploadAnalyzeCV.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.3.1_UploadAnalyzeCV_*.puml`.*

##### 3.3.2 View CV Analysis History

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.3.3 View CV Analysis Detail

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.3.4 Delete CV Analysis

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.3.5 Rate CV Analysis

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.3.6 Match CV with JD

3.3.6.1 Match CV with JD - Class

![Figure 3.3.6.1 Class Diagram](../detailed-design/v2/png/3.3.6_MatchCVWithJD_Class.png)

*Figure 3.3.6.1 Class Diagram*

3.3.6.2 Match CV with JD - Sequence

![Figure 3.3.6.2 Sequence Diagram](../detailed-design/v2/png/3.3.6_MatchCVWithJD_Sequence.png)

*Figure 3.3.6.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.3.6_MatchCVWithJD.md`](../detailed-design/v2/mapping/3.3.6_MatchCVWithJD.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.3.6_MatchCVWithJD_*.puml`.*

#### 3.4 AI Mock Interview

##### 3.4.1 Start Interview Session

3.4.1.1 Start Interview Session - Class

![Figure 3.4.1.1 Class Diagram](../detailed-design/v2/png/3.4.1_StartInterviewSession_Class.png)

*Figure 3.4.1.1 Class Diagram*

3.4.1.2 Start Interview Session - Sequence

![Figure 3.4.1.2 Sequence Diagram](../detailed-design/v2/png/3.4.1_StartInterviewSession_Sequence.png)

*Figure 3.4.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.4.1_StartInterviewSession.md`](../detailed-design/v2/mapping/3.4.1_StartInterviewSession.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.4.1_StartInterviewSession_*.puml`.*

##### 3.4.2 Answer Interview Question

3.4.2.1 Answer Interview Question - Class

![Figure 3.4.2.1 Class Diagram](../detailed-design/v2/png/3.4.2_AnswerInterviewQuestion_Class.png)

*Figure 3.4.2.1 Class Diagram*

3.4.2.2 Answer Interview Question - Sequence

![Figure 3.4.2.2 Sequence Diagram](../detailed-design/v2/png/3.4.2_AnswerInterviewQuestion_Sequence.png)

*Figure 3.4.2.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.4.2_AnswerInterviewQuestion.md`](../detailed-design/v2/mapping/3.4.2_AnswerInterviewQuestion.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.4.2_AnswerInterviewQuestion_*.puml`.*

##### 3.4.3 Complete Interview

*Thao tác phụ, không vẽ diagram riêng: thể hiện bằng 1 message trong 3.4.4 Evaluate Interview (luồng chính gửi `POST /complete` trước khi chấm).*

##### 3.4.4 Evaluate Interview

3.4.4.1 Evaluate Interview - Class

![Figure 3.4.4.1 Class Diagram](../detailed-design/v2/png/3.4.4_EvaluateInterview_Class.png)

*Figure 3.4.4.1 Class Diagram*

3.4.4.2 Evaluate Interview - Sequence

![Figure 3.4.4.2 Sequence Diagram](../detailed-design/v2/png/3.4.4_EvaluateInterview_Sequence.png)

*Figure 3.4.4.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.4.4_EvaluateInterview.md`](../detailed-design/v2/mapping/3.4.4_EvaluateInterview.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.4.4_EvaluateInterview_*.puml`.*

##### 3.4.5 View Interview History

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.4.6 View Interview Detail

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.4.7 Generate Follow-up Questions

> Retired in December 2026 (IV-09): both question-generation endpoints return 410 and no LLM call generates a question during a session. Kept for sessions created before the change. The scripted flow is in 3.4.10 to 3.4.14.

3.4.7.1 Generate Follow-up Questions - Class

![Figure 3.4.7.1 Class Diagram](../detailed-design/v2/png/3.4.7_GenerateFollowUpQuestions_Class.png)

*Figure 3.4.7.1 Class Diagram*

3.4.7.2 Generate Follow-up Questions - Sequence

![Figure 3.4.7.2 Sequence Diagram](../detailed-design/v2/png/3.4.7_GenerateFollowUpQuestions_Sequence.png)

*Figure 3.4.7.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.4.7_GenerateFollowUpQuestions.md`](../detailed-design/v2/mapping/3.4.7_GenerateFollowUpQuestions.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.4.7_GenerateFollowUpQuestions_*.puml`.*

##### 3.4.8 Analyze Face Frame

*Thao tác phụ, không vẽ diagram riêng: thể hiện bằng 1 message `analyze-face` trong 3.4.2 Answer Interview Question.*

##### 3.4.9 Pre-generate Avatar Video

*Thao tác phụ, không vẽ diagram riêng: frontend gọi riêng sau khi tạo buổi, thao tác kỹ thuật (xem ghi chú trong mapping của 3.4.1 và 3.4.7).*

##### 3.4.10 Plan and Start a Scripted Interview (IV-07, IV-08)

The interview follows an approved script for the role. The plan is built from approved questions only; no LLM call is made.

```mermaid
sequenceDiagram
    actor C as Candidate
    participant FE as Interview page
    participant IC as InterviewsController
    participant PS as interviewPlanService
    participant MS as interviewSkillMatchingService
    participant DB as MongoDB
    C->>FE: choose role, expected salary, CV / JD
    FE->>IC: POST /api/interviews/sessions/plan-preview
    IC->>PS: prepareInterviewSession(tier, roleCategory, …)
    PS->>MS: matchSkillsForInterview(CV, JD, job post)
    MS-->>PS: matched skills with priority A/B/C and evidence
    PS->>DB: approved InterviewScript, RoleSkillProfile, approved QuestionBank
    PS-->>IC: plan (skills to ask, question gaps) + questions
    IC-->>FE: preview (no quota used)
    C->>FE: start
    FE->>IC: POST /api/interviews/sessions {roleCategory, …}
    IC->>PS: prepareInterviewSession(...)
    IC->>DB: User quota.interviewUsed + 1 (atomic, 403 when used up)
    IC->>DB: InterviewSession.create(status in_progress, evaluationStatus awaiting_ai,<br/>plan + silence settings + probesEnabled (Pro), questions)
    IC-->>FE: 201 session
    FE->>IC: POST /api/ai/interview/pregenerate {sessionId, questionIndexes}
    Note over IC: videos come from the Redis cache after warmup (3.4.14)
    FE->>IC: GET /sessions/:id/room-config
    IC-->>FE: silence thresholds, approved prompt lines, probes {enabled, stages}
```

*Figure 3.4.10 Sequence Diagram*

##### 3.4.11 Answer, Silence Handling and Probe Question (IV-10, IV-15)

```mermaid
sequenceDiagram
    actor C as Candidate
    participant R as InterviewRoom (browser)
    participant IC as InterviewsController
    participant PR as interviewProbeService
    participant LLM as LLM provider
    participant DB as MongoDB
    R->>C: avatar video of question i (transition line read first)
    alt candidate silent past the threshold
        R->>C: approved prompt "Bạn có nghe rõ…", repeat question (≤ maxReprompts)
        R->>R: still silent → responseStatus no_response, move on
    else candidate answers
        R->>R: browser speech-to-text, face metrics
    end
    R->>IC: PATCH /sessions/:id {transcript, responseStatus, interactionEvents}
    IC->>DB: $set answers[i] fields
    opt Pro, stage cv_experience / technical / behavioral, answered ≥ 8 words
        R->>IC: POST /sessions/:id/probe {questionIndex, transcript}
        IC->>PR: selectProbeForAnswer
        PR->>LLM: probe_select prompt (choose one approved key or none)
        LLM-->>PR: {key, reason}
        PR->>PR: key outside the approved set → none; log interview_probe_selected
        PR->>DB: answers[i].probe {key, text, reason, promptVersion}
        IC-->>R: probe {key, text} or null
        R->>C: read the approved probe question, listen ≤ 120 s
        R->>IC: PATCH /sessions/:id/probe {transcript, durationSeconds}
    end
```

*Figure 3.4.11 Sequence Diagram*

##### 3.4.12 Complete Interview and AI Draft Evaluation (IV-11)

```mermaid
sequenceDiagram
    participant R as InterviewRoom
    participant IC as InterviewsController
    participant ES as interviewEvaluationService
    participant LLM as LLM provider
    participant RS as rubricScoringService
    participant DB as MongoDB
    R->>IC: POST /sessions/:id/complete
    IC->>DB: status completed
    IC-->>R: 200 (evaluationStatus awaiting_ai)
    IC-)ES: startDraftEvaluation (background)
    ES->>DB: claim feedbackGeneratedAt (only completed + awaiting_ai)
    ES->>ES: merge probe answers into the main answer
    par
        ES->>LLM: evaluation prompt per question
    and
        ES->>RS: scoreCompanyRubrics (company questions, JB-07)
    end
    alt LLM failed
        ES->>DB: release the claim, stay awaiting_ai (retried by /complete or /evaluate)
    else
        ES->>DB: aiDraftEvaluation, evaluationStatus pending_review
        ES->>DB: upsert ModerationItem type session_review (one per session)
    end
    R->>IC: POST /sessions/:id/evaluate
    IC-->>R: {evaluationStatus: pending_review, evaluation: null}
```

*Figure 3.4.12 Sequence Diagram*

##### 3.4.13 Review and Finalize Interview Result (IV-12, IV-13)

```mermaid
sequenceDiagram
    actor M as Platform Moderator
    participant MP as /moderator/session-reviews
    participant MC as ModeratorController
    participant SR as sessionReviewService
    participant DB as MongoDB
    participant N as notificationDeliveryService
    actor C as Candidate
    M->>MP: open the review list
    MP->>MC: GET /api/moderator/session-reviews
    M->>MP: open one session
    MP->>MC: PATCH /api/moderator/queue/:id/claim
    MP->>MC: GET /api/moderator/session-reviews/:id
    MC->>SR: getSessionReview
    SR-->>MP: questions, answer guide, transcripts, probe + AI reason,<br/>silence events, AI draft scores, rubric criteria (no candidate name)
    M->>MP: score 0–5 per scored question, comments (ai_assisted or manual)
    MP->>MC: POST /api/moderator/session-reviews/:id/finalize
    MC->>SR: finalizeSessionReview (holder of the claim only)
    SR->>DB: finalEvaluation, evaluationStatus finalized (only from pending_review)
    SR->>DB: ModerationItem resolved, action finalize_session
    SR->>N: interview_feedback_ready
    SR->>DB: scheduleCompetencyRecompute (PR-06)
    N-->>C: notification
    C->>MC: POST /api/interviews/sessions/:id/evaluate
    Note over C: result page shows the finalized evaluation and "Đã được chuyên gia duyệt"
```

*Figure 3.4.13 Sequence Diagram*

##### 3.4.14 Question Bank Drafts and Video Warmup (IV-03, IV-19)

```mermaid
sequenceDiagram
    actor M as Platform Moderator
    participant MC as ModeratorController
    participant BQ as bankQuestionGenService
    participant LLM as LLM provider
    participant DB as MongoDB
    actor O as Operator
    participant W as warmupInterviewBankVideos
    participant AV as avatarService
    participant V as Video provider (D-ID / ElevenLabs)
    M->>MC: POST /api/moderator/questions/generate {roleCategory, skillKey}
    MC->>BQ: generateBankQuestionDrafts
    BQ->>DB: check skill belongs to the role's skill profile
    BQ->>LLM: bank_question_gen prompt
    LLM-->>BQ: questions with type, difficulty, key points, red flags
    BQ->>DB: QuestionBank status pending_review (duplicates skipped)
    M->>MC: PATCH /api/moderator/questions/:id/approve
    Note over DB: only approved questions enter a session plan
    O->>W: npm run warmup:interview-videos:dry
    W->>AV: hasCachedVideo(text, gender) for approved bank questions + prompt lines
    W-->>O: videos to render, estimated cost
    O->>W: npm run warmup:interview-videos
    W->>AV: generateVideoForQuestion(persistVideo, videoScope interview_bank)
    AV->>V: render (TTS + lip-sync), mirror to Cloudinary, cache in Redis
```

*Figure 3.4.14 Sequence Diagram*

#### 3.5 Mentor Discovery

##### 3.5.1 Search Mentors

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.5.2 View Mentor Profile

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.5.3 View Mentor Availability

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.5.4 View Mentor Reviews

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

#### 3.6 Booking Customer

##### 3.6.1 Schedule Learning Path Session

*Thao tác phụ, không vẽ diagram riêng: trùng với 3.28.7 Schedule Learning Path Session.*

##### 3.6.2 Pay Learning Path by Bank Transfer

*Thao tác phụ, không vẽ diagram riêng: dùng chung đường thanh toán chuyển khoản đã vẽ ở 3.9.2 Upgrade Plan và 3.9.4 Confirm Payment via SePay Webhook.*

##### 3.6.3 View My Learning Path Sessions

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.6.4 Join Meeting Room

*Thao tác phụ, không vẽ diagram riêng: vào phòng họp Jitsi, thao tác kỹ thuật.*

##### 3.6.5 Report Mentor No-Show

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.6.6 Download Learning Path Invoice

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

#### 3.7 Booking Mentor

##### 3.7.1 View Mentor Learning Path Sessions

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.7.2 Propose Supplementary Session

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.7.3 Start & Check-in Meeting

*Thao tác phụ, không vẽ diagram riêng: vào phòng họp Jitsi, thao tác kỹ thuật.*

##### 3.7.4 Submit Session Feedback

*Thao tác phụ, không vẽ diagram riêng: nhận xét và điểm năng lực gửi chung body với 3.28.3 Record Session Outcome.*

##### 3.7.5 Save Mentor Knowledge

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.7.6 Reschedule Session by Mentor

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

#### 3.8 Mentorship Request

##### 3.8.1 Submit Mentorship Request

3.8.1.1 Submit Mentorship Request - Class

![Figure 3.8.1.1 Class Diagram](../detailed-design/v2/png/3.8.1_SubmitMentorshipRequest_Class.png)

*Figure 3.8.1.1 Class Diagram*

3.8.1.2 Submit Mentorship Request - Sequence

![Figure 3.8.1.2 Sequence Diagram](../detailed-design/v2/png/3.8.1_SubmitMentorshipRequest_Sequence.png)

*Figure 3.8.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.8.1_SubmitMentorshipRequest.md`](../detailed-design/v2/mapping/3.8.1_SubmitMentorshipRequest.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.8.1_SubmitMentorshipRequest_*.puml`.*

##### 3.8.2 View Mentorship Requests

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.8.3 Send Offer

3.8.3.1 Send Offer - Class

![Figure 3.8.3.1 Class Diagram](../detailed-design/v2/png/3.8.3_SendOffer_Class.png)

*Figure 3.8.3.1 Class Diagram*

3.8.3.2 Send Offer - Sequence

![Figure 3.8.3.2 Sequence Diagram](../detailed-design/v2/png/3.8.3_SendOffer_Sequence.png)

*Figure 3.8.3.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.8.3_SendOffer.md`](../detailed-design/v2/mapping/3.8.3_SendOffer.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.8.3_SendOffer_*.puml`.*

##### 3.8.4 Accept & Schedule Assessment Session

*Thao tác phụ, không vẽ diagram riêng: request riêng của Mentor (`POST /:id/accept-assessment`), ghi chú trong mapping của 3.8.11 Select Offer.*

##### 3.8.5 Close Mentorship Request

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.8.6 Build Learning Path

3.8.6.1 Build Learning Path - Class

![Figure 3.8.6.1 Class Diagram](../detailed-design/v2/png/3.8.6_BuildLearningPath_Class.png)

*Figure 3.8.6.1 Class Diagram*

3.8.6.2 Build Learning Path - Sequence

![Figure 3.8.6.2 Sequence Diagram](../detailed-design/v2/png/3.8.6_BuildLearningPath_Sequence.png)

*Figure 3.8.6.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.8.6_BuildLearningPath.md`](../detailed-design/v2/mapping/3.8.6_BuildLearningPath.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.8.6_BuildLearningPath_*.puml`.*

##### 3.8.7 Review Learning Path

*Thao tác phụ, không vẽ diagram riêng: trùng với 3.28.6 Accept or Request Revision of Learning Path.*

##### 3.8.8 Revise Learning Path

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.8.9 View Learning Path Progress

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.8.10 Withdraw Offer

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.8.11 Select Offer

3.8.11.1 Select Offer - Class

![Figure 3.8.11.1 Class Diagram](../detailed-design/v2/png/3.8.11_SelectOffer_Class.png)

*Figure 3.8.11.1 Class Diagram*

3.8.11.2 Select Offer - Sequence

![Figure 3.8.11.2 Sequence Diagram](../detailed-design/v2/png/3.8.11_SelectOffer_Sequence.png)

*Figure 3.8.11.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.8.11_SelectOffer.md`](../detailed-design/v2/mapping/3.8.11_SelectOffer.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.8.11_SelectOffer_*.puml`.*

#### 3.9 Subscription Payment

##### 3.9.1 View Plan Catalog

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.9.2 Upgrade Plan by Bank Transfer

3.9.2.1 Upgrade Plan by Bank Transfer - Class

![Figure 3.9.2.1 Class Diagram](../detailed-design/v2/png/3.9.2_UpgradePlan_Class.png)

*Figure 3.9.2.1 Class Diagram*

3.9.2.2 Upgrade Plan by Bank Transfer - Sequence

![Figure 3.9.2.2 Sequence Diagram](../detailed-design/v2/png/3.9.2_UpgradePlan_Sequence.png)

*Figure 3.9.2.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.9.2_UpgradePlan.md`](../detailed-design/v2/mapping/3.9.2_UpgradePlan.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.9.2_UpgradePlan_*.puml`.*

##### 3.9.3 Cancel Plan

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.9.4 Confirm Payment via SePay Webhook

3.9.4.1 Confirm Payment via SePay Webhook - Class

![Figure 3.9.4.1 Class Diagram](../detailed-design/v2/png/3.9.4_ConfirmPaymentSePay_Class.png)

*Figure 3.9.4.1 Class Diagram*

3.9.4.2 Confirm Payment via SePay Webhook - Sequence

![Figure 3.9.4.2 Sequence Diagram](../detailed-design/v2/png/3.9.4_ConfirmPaymentSePay_Sequence.png)

*Figure 3.9.4.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.9.4_ConfirmPaymentSePay.md`](../detailed-design/v2/mapping/3.9.4_ConfirmPaymentSePay.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.9.4_ConfirmPaymentSePay_*.puml`.*

##### 3.9.5 View Payment History

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.9.6 Check Transfer Status

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

#### 3.10 Course Learning

##### 3.10.1 Browse Courses

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.10.2 View Course Detail

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.10.3 Enroll Free Course

*Thao tác phụ, không vẽ diagram riêng: dùng chung đường thanh toán chuyển khoản đã vẽ ở 3.9.2 Upgrade Plan và 3.9.4 Confirm Payment via SePay Webhook.*

##### 3.10.4 View My Courses

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.10.5 Learn Lesson & Update Progress

3.10.5.1 Learn Lesson & Update Progress - Class

![Figure 3.10.5.1 Class Diagram](../detailed-design/v2/png/3.10.5_LearnLesson_Class.png)

*Figure 3.10.5.1 Class Diagram*

3.10.5.2 Learn Lesson & Update Progress - Sequence

![Figure 3.10.5.2 Sequence Diagram](../detailed-design/v2/png/3.10.5_LearnLesson_Sequence.png)

*Figure 3.10.5.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.10.5_LearnLesson.md`](../detailed-design/v2/mapping/3.10.5_LearnLesson.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.10.5_LearnLesson_*.puml`.*

##### 3.10.6 Get Certificate

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.10.7 Buy Course by Bank Transfer

*Thao tác phụ, không vẽ diagram riêng: dùng chung đường thanh toán chuyển khoản đã vẽ ở 3.9.2 Upgrade Plan và 3.9.4 Confirm Payment via SePay Webhook.*

#### 3.11 Cart Checkout

##### 3.11.1 Add Course to Cart

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.11.2 Remove Course from Cart

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.11.3 Validate Coupon

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.11.4 Checkout Cart

3.11.4.1 Checkout Cart - Class

![Figure 3.11.4.1 Class Diagram](../detailed-design/v2/png/3.11.4_CheckoutCart_Class.png)

*Figure 3.11.4.1 Class Diagram*

3.11.4.2 Checkout Cart - Sequence

![Figure 3.11.4.2 Sequence Diagram](../detailed-design/v2/png/3.11.4_CheckoutCart_Sequence.png)

*Figure 3.11.4.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.11.4_CheckoutCart.md`](../detailed-design/v2/mapping/3.11.4_CheckoutCart.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.11.4_CheckoutCart_*.puml`.*

##### 3.11.5 Cancel Order

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

#### 3.12 Review Report

##### 3.12.1 Write Review

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.12.2 Reply to Review

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.12.3 Delete Review

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.12.4 Submit Report

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

#### 3.13 Notification

##### 3.13.1 View Notifications

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.13.2 Mark Notification as Read

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.13.3 Mark All as Read

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.13.4 Delete Notification

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

#### 3.14 Mentor Profile

##### 3.14.1 Apply as Mentor

3.14.1.1 Apply as Mentor - Class

![Figure 3.14.1.1 Class Diagram](../detailed-design/v2/png/3.14.1_ApplyAsMentor_Class.png)

*Figure 3.14.1.1 Class Diagram*

3.14.1.2 Apply as Mentor - Sequence

![Figure 3.14.1.2 Sequence Diagram](../detailed-design/v2/png/3.14.1_ApplyAsMentor_Sequence.png)

*Figure 3.14.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.14.1_ApplyAsMentor.md`](../detailed-design/v2/mapping/3.14.1_ApplyAsMentor.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.14.1_ApplyAsMentor_*.puml`.*

##### 3.14.2 Update Mentor Profile

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.14.3 Manage Availability

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.14.4 Request Price Change

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

#### 3.15 Course Management Mentor

##### 3.15.1 Create Course

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.15.2 Update Course

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.15.3 Submit Course for Review

3.15.3.1 Submit Course for Review - Class

![Figure 3.15.3.1 Class Diagram](../detailed-design/v2/png/3.15.3_SubmitCourseForReview_Class.png)

*Figure 3.15.3.1 Class Diagram*

3.15.3.2 Submit Course for Review - Sequence

![Figure 3.15.3.2 Sequence Diagram](../detailed-design/v2/png/3.15.3_SubmitCourseForReview_Sequence.png)

*Figure 3.15.3.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.15.3_SubmitCourseForReview.md`](../detailed-design/v2/mapping/3.15.3_SubmitCourseForReview.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.15.3_SubmitCourseForReview_*.puml`.*

##### 3.15.4 Delete Course

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.15.5 Upload Course Video

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.15.6 View & Answer Course Q&A

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.15.7 Preview Course Pre-screening

*Thao tác phụ, không vẽ diagram riêng: chỉ kiểm luật, không gọi AI; AI sàng lọc thật thể hiện bằng 1 message `schedulePrescreen` trong 3.15.3.*

#### 3.16 Mentor Finance

##### 3.16.1 View Mentor Dashboard

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.16.2 View Earnings

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.16.3 Update Payout Account

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.16.4 Request Payout

3.16.4.1 Request Payout - Class

![Figure 3.16.4.1 Class Diagram](../detailed-design/v2/png/3.16.4_RequestPayout_Class.png)

*Figure 3.16.4.1 Class Diagram*

3.16.4.2 Request Payout - Sequence

![Figure 3.16.4.2 Sequence Diagram](../detailed-design/v2/png/3.16.4_RequestPayout_Sequence.png)

*Figure 3.16.4.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.16.4_RequestPayout.md`](../detailed-design/v2/mapping/3.16.4_RequestPayout.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.16.4_RequestPayout_*.puml`.*

#### 3.17 Moderation

##### 3.17.1 Approve / Reject Course

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.17.2 Archive Course

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.17.3 Create / Import Questions

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.17.4 Update Question

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.17.5 Approve / Deprecate Question

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.17.6 Claim Moderation Item

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.17.7 Resolve Moderation Item

3.17.7.1 Resolve Moderation Item - Class

![Figure 3.17.7.1 Class Diagram](../detailed-design/v2/png/3.17.7_ResolveModerationItem_Class.png)

*Figure 3.17.7.1 Class Diagram*

3.17.7.2 Resolve Moderation Item - Sequence

![Figure 3.17.7.2 Sequence Diagram](../detailed-design/v2/png/3.17.7_ResolveModerationItem_Sequence.png)

*Figure 3.17.7.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.17.7_ResolveModerationItem.md`](../detailed-design/v2/mapping/3.17.7_ResolveModerationItem.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.17.7_ResolveModerationItem_*.puml`.*

#### 3.18 Admin Users Mentors

##### 3.18.1 View Users

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.18.2 Lock / Unlock User

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.18.3 Change User Role

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.18.4 Close User Account

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.18.5 Approve / Reject Mentor

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.18.6 Set Mentor Course Commission

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.18.7 Approve / Reject Price Change

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

#### 3.19 Admin Finance

##### 3.19.1 Confirm Bank Transfer

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.2 Confirm Learning Path Refund

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.3 Refund Held Payment

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.4 Approve / Reject Payout

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.5 Mark Payout as Paid

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.6 Release Mentor Earnings

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.7 Confirm Learning Path Payment

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.8 Reconcile Finance

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.19.9 Clear Mentor Earnings

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

#### 3.20 Admin Monitoring

##### 3.20.1 Resolve Report

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.20.2 Toggle Review Visibility

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.20.3 View System Statistics

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.20.4 View AI Cost Dashboard

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.20.5 View User Behavior Analytics

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.20.6 View Audit Log

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.20.7 View Revenue Analytics

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

#### 3.22 Candidate Profile (Hồ sơ ứng viên & Năng lực xác thực)

Class + Sequence của các luồng chính: `docs/detailed-design/v2/` (PlantUML, trắng đen). Bản draw.io cũ: `docs/detailed-design/archive/`.

##### 3.22.1 View Candidate Profile

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.22.2 Update Self-Declared Data

*Thao tác phụ, không vẽ diagram riêng: xem / sửa hồ sơ hoặc cấu hình đơn giản.*

##### 3.22.3 Aggregate Competency Profile

*Thao tác phụ, không vẽ diagram riêng: thể hiện bằng 1 message `scheduleCompetencyRecompute` trong 3.4.4, 3.10.5, 3.17.7 và 3.28.3.*

##### 3.22.4 View Recommendations

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

#### 3.23 CV Portfolio (Kho CV, Nhân bản, Validate & Xuất PDF)

Class + Sequence của các luồng chính: `docs/detailed-design/v2/` (PlantUML, trắng đen). Bản draw.io cũ: `docs/detailed-design/archive/`.

##### 3.23.1 Manage CV Versions

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.23.2 Find Best-Fit CV for JD

3.23.2.1 Find Best-Fit CV for JD - Class

![Figure 3.23.2.1 Class Diagram](../detailed-design/v2/png/3.23.2_FindBestFitCV_Class.png)

*Figure 3.23.2.1 Class Diagram*

3.23.2.2 Find Best-Fit CV for JD - Sequence

![Figure 3.23.2.2 Sequence Diagram](../detailed-design/v2/png/3.23.2_FindBestFitCV_Sequence.png)

*Figure 3.23.2.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.23.2_FindBestFitCV.md`](../detailed-design/v2/mapping/3.23.2_FindBestFitCV.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.23.2_FindBestFitCV_*.puml`.*

##### 3.23.3 Edit CV & Export PDF

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

#### 3.24 Job Posts & Applications (Tin tuyển dụng và Ứng tuyển)

Class + Sequence của các luồng chính: `docs/detailed-design/v2/` (PlantUML, trắng đen). Bản draw.io cũ: `docs/detailed-design/archive/`.

##### 3.24.1 Manage Job Posts

3.24.1.1 Manage Job Posts - Class

![Figure 3.24.1.1 Class Diagram](../detailed-design/v2/png/3.24.1_PublishJobPost_Class.png)

*Figure 3.24.1.1 Class Diagram*

3.24.1.2 Manage Job Posts - Sequence

![Figure 3.24.1.2 Sequence Diagram](../detailed-design/v2/png/3.24.1_PublishJobPost_Sequence.png)

*Figure 3.24.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.24.1_PublishJobPost.md`](../detailed-design/v2/mapping/3.24.1_PublishJobPost.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.24.1_PublishJobPost_*.puml`.*

##### 3.24.2 Browse Public Job Posts

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.24.3 Report & Hide Job Post

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.24.4 Apply & Withdraw Application

3.24.4.1 Apply & Withdraw Application - Class

![Figure 3.24.4.1 Class Diagram](../detailed-design/v2/png/3.24.4_ApplyToJob_Class.png)

*Figure 3.24.4.1 Class Diagram*

3.24.4.2 Apply & Withdraw Application - Sequence

![Figure 3.24.4.2 Sequence Diagram](../detailed-design/v2/png/3.24.4_ApplyToJob_Sequence.png)

*Figure 3.24.4.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.24.4_ApplyToJob.md`](../detailed-design/v2/mapping/3.24.4_ApplyToJob.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.24.4_ApplyToJob_*.puml`.*

##### 3.24.5 Review Applications

3.24.5.1 Review Applications - Class

![Figure 3.24.5.1 Class Diagram](../detailed-design/v2/png/3.24.5_ReviewApplications_Class.png)

*Figure 3.24.5.1 Class Diagram*

3.24.5.2 Review Applications - Sequence

![Figure 3.24.5.2 Sequence Diagram](../detailed-design/v2/png/3.24.5_ReviewApplications_Sequence.png)

*Figure 3.24.5.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.24.5_ReviewApplications.md`](../detailed-design/v2/mapping/3.24.5_ReviewApplications.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.24.5_ReviewApplications_*.puml`.*

##### 3.24.6 View Competency Gap for Job

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.24.7 Hide Reported Job Post

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.24.8 Withdraw Application

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

> DOC-02. Sequence khớp code nhánh `main` ngày 24/11/2026: `routes/company.js`, `routes/jobs.js`, `services/jobPostsService.js`, `services/publicJobsService.js`, `services/recentJobsService.js`, `services/jobPostModerationService.js`, `services/moderationQueueService.js`, `jobs/bookingStaleSweepJob.js`. Bản draw.io khớp code: `docs/detailed-design/archive/3.24_Job_Posts_Applications.drawio`.

State machine `JobPost.status`: `draft → published → closed`; `published ⇄ hidden` (Platform Moderator); `published | hidden → closed` (Company Moderator đóng, hoặc quá `closesAt`). Tin `hidden` và `closed` không hiện ở API công khai.

> Khớp code của PR JB-08/JB-09/JB-10 (`services/applicationsService.js`, `routes/applications.js`); merge PR đó trước PR này.

```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng viên
    participant R as jobsRouter / applicationsRouter
    participant A as applicationsService
    participant Pub as publicJobsService
    participant P as candidateProfileService + companyMetricsService
    participant DB as MongoDB (Application, CVDocument, JobPost)
    participant N as deliverNotification

    C->>R: POST /api/jobs/:id/apply { cvId, consent: true } (authJwt, role customer)
    R->>A: applyToJob(userId, jobId, body)
    Note over A: consent khác true → 400, thiếu cvId → 400
    A->>Pub: findPublicJob(jobId) — published, chưa quá hạn, công ty không bị khóa
    alt Job không mở (draft, hidden, closed, quá hạn)
        A-->>C: 404
    end
    A->>DB: Application.exists({ jobPostId, candidateId }) → đã có thì 409
    A->>DB: CVDocument.findOne({ _id: cvId, userId }) → không có 404, isValidCv false → 400
    A->>P: getProfileCompetencies (DTO PR-07) + companyMetricsSnapshot (JB-19)
    A->>DB: Application.create({ consent { given, at, scope, version }, snapshot { candidate, profile, cv, companyMetrics }, status: "submitted" })
    Note over A,DB: Unique { jobPostId, candidateId }: bấm nộp 2 lần cùng lúc → lần sau 409
    A->>N: Company Moderator của công ty: "application_submitted"
    A-->>C: 201 { application }

    C->>R: GET /api/applications/me
    R-->>C: 200 { applications[] } (job, công ty, trạng thái, canWithdraw)

    C->>R: PATCH /api/applications/:id/withdraw
    R->>A: withdrawApplication(userId, id)
    A->>DB: findOneAndUpdate({ candidateId, status ∈ [submitted, viewed] }, { status: "withdrawn", snapshot: null })
    Note over A: Đã shortlisted / rejected / withdrawn → 409. Giữ candidateName (quyết định 14)
    A->>N: Company Moderator: "application_status_changed" (ứng viên rút đơn)
    A-->>C: 200 { application }
```

#### 3.25 Partner Companies (Quản lý Công ty & Lời mời HR)

Class + Sequence của các luồng chính: `docs/detailed-design/v2/` (PlantUML, trắng đen). Bản draw.io cũ: `docs/detailed-design/archive/`.

##### 3.25.1 Create Company & Invite Moderator

3.25.1.1 Create Company & Invite Moderator - Class

![Figure 3.25.1.1 Class Diagram](../detailed-design/v2/png/3.25.1_CreateCompanyInvite_Class.png)

*Figure 3.25.1.1 Class Diagram*

3.25.1.2 Create Company & Invite Moderator - Sequence

![Figure 3.25.1.2 Sequence Diagram](../detailed-design/v2/png/3.25.1_CreateCompanyInvite_Sequence.png)

*Figure 3.25.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.25.1_CreateCompanyInvite.md`](../detailed-design/v2/mapping/3.25.1_CreateCompanyInvite.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.25.1_CreateCompanyInvite_*.puml`.*

##### 3.25.2 Suspend or Reactivate Company

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

#### 3.26 Company Evaluation & Rubrics (Ngân hàng câu hỏi & Duyệt Rubric)

Class + Sequence của các luồng chính: `docs/detailed-design/v2/` (PlantUML, trắng đen). Bản draw.io cũ: `docs/detailed-design/archive/`.

##### 3.26.1 Review AI-Generated Question

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.26.2 Build Company Rubric

3.26.2.1 Build Company Rubric - Class

![Figure 3.26.2.1 Class Diagram](../detailed-design/v2/png/3.26.2_BuildCompanyRubric_Class.png)

*Figure 3.26.2.1 Class Diagram*

3.26.2.2 Build Company Rubric - Sequence

![Figure 3.26.2.2 Sequence Diagram](../detailed-design/v2/png/3.26.2_BuildCompanyRubric_Sequence.png)

*Figure 3.26.2.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.26.2_BuildCompanyRubric.md`](../detailed-design/v2/mapping/3.26.2_BuildCompanyRubric.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.26.2_BuildCompanyRubric_*.puml`.*

##### 3.26.3 Approve or Return Company Rubric

3.26.3.1 Approve or Return Company Rubric - Class

![Figure 3.26.3.1 Class Diagram](../detailed-design/v2/png/3.26.3_ApproveCompanyRubric_Class.png)

*Figure 3.26.3.1 Class Diagram*

3.26.3.2 Approve or Return Company Rubric - Sequence

![Figure 3.26.3.2 Sequence Diagram](../detailed-design/v2/png/3.26.3_ApproveCompanyRubric_Sequence.png)

*Figure 3.26.3.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.26.3_ApproveCompanyRubric.md`](../detailed-design/v2/mapping/3.26.3_ApproveCompanyRubric.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.26.3_ApproveCompanyRubric_*.puml`.*

##### 3.26.4 Generate or Upload Company Questions

3.26.4.1 Generate or Upload Company Questions - Class

![Figure 3.26.4.1 Class Diagram](../detailed-design/v2/png/3.26.4_GenerateCompanyQuestions_Class.png)

*Figure 3.26.4.1 Class Diagram*

3.26.4.2 Generate or Upload Company Questions - Sequence

![Figure 3.26.4.2 Sequence Diagram](../detailed-design/v2/png/3.26.4_GenerateCompanyQuestions_Sequence.png)

*Figure 3.26.4.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.26.4_GenerateCompanyQuestions.md`](../detailed-design/v2/mapping/3.26.4_GenerateCompanyQuestions.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.26.4_GenerateCompanyQuestions_*.puml`.*

##### 3.26.5 Batch Approve / Reject Company Questions

*Thao tác phụ, không vẽ diagram riêng: CRUD phụ trợ.*

##### 3.26.6 Review Company Question

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.26.7 AI Review Company Rubric

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

#### 3.27 AI Quality Loop

##### 3.27.1 Aggregate Review Feedback

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.27.2 Approve or Reject AI Improvement

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.27.3 View Quality Dashboard

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.27.4 Backtest AI Improvement Proposal

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

#### 3.28 Learning Path (Lộ trình luyện phỏng vấn với Mentor)

Class + Sequence của các luồng chính: `docs/detailed-design/v2/` (PlantUML, trắng đen). Bản draw.io cũ: `docs/detailed-design/archive/`.

##### 3.28.1 Propose & Accept Learning Path

*Thao tác phụ, không vẽ diagram riêng: gồm 3.8.6 Build Learning Path và 3.28.6 Accept or Request Revision of Learning Path.*

##### 3.28.2 Pay Learning Path by Bank Transfer

*Thao tác phụ, không vẽ diagram riêng: dùng chung đường thanh toán chuyển khoản đã vẽ ở 3.9.2 Upgrade Plan và 3.9.4 Confirm Payment via SePay Webhook.*

##### 3.28.3 Schedule Session & Record Outcome

3.28.3.1 Schedule Session & Record Outcome - Class

![Figure 3.28.3.1 Class Diagram](../detailed-design/v2/png/3.28.3_RecordSessionOutcome_Class.png)

*Figure 3.28.3.1 Class Diagram*

3.28.3.2 Schedule Session & Record Outcome - Sequence

![Figure 3.28.3.2 Sequence Diagram](../detailed-design/v2/png/3.28.3_RecordSessionOutcome_Sequence.png)

*Figure 3.28.3.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.28.3_RecordSessionOutcome.md`](../detailed-design/v2/mapping/3.28.3_RecordSessionOutcome.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.28.3_RecordSessionOutcome_*.puml`.*

##### 3.28.4 Cancel or Miss Learning Path Session

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.28.5 Cancel Learning Path by Admin

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.28.6 Accept or Request Revision of Learning Path

3.28.6.1 Accept or Request Revision of Learning Path - Class

![Figure 3.28.6.1 Class Diagram](../detailed-design/v2/png/3.28.6_AcceptLearningPath_Class.png)

*Figure 3.28.6.1 Class Diagram*

3.28.6.2 Accept or Request Revision of Learning Path - Sequence

![Figure 3.28.6.2 Sequence Diagram](../detailed-design/v2/png/3.28.6_AcceptLearningPath_Sequence.png)

*Figure 3.28.6.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.28.6_AcceptLearningPath.md`](../detailed-design/v2/mapping/3.28.6_AcceptLearningPath.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.28.6_AcceptLearningPath_*.puml`.*

##### 3.28.7 Schedule Learning Path Session

3.28.7.1 Schedule Learning Path Session - Class

![Figure 3.28.7.1 Class Diagram](../detailed-design/v2/png/3.28.7_ScheduleLearningPathSession_Class.png)

*Figure 3.28.7.1 Class Diagram*

3.28.7.2 Schedule Learning Path Session - Sequence

![Figure 3.28.7.2 Sequence Diagram](../detailed-design/v2/png/3.28.7_ScheduleLearningPathSession_Sequence.png)

*Figure 3.28.7.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.28.7_ScheduleLearningPathSession.md`](../detailed-design/v2/mapping/3.28.7_ScheduleLearningPathSession.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.28.7_ScheduleLearningPathSession_*.puml`.*

##### 3.28.8 Confirm Learning Path Transfer by Admin

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

> DOC-02. Sequence khớp code nhánh `main` ngày 24/11/2026: `routes/learningPaths.js`, `services/learningPathsService.js`, `services/learningPathPaymentService.js`, `services/learningPathSessionsService.js`, `services/learningPathCancelService.js`, `services/sepayWebhookService.js`, `services/bookingsService.js`, `services/mentorEarningsService.js`, `utils/learningPathMoney.js`, `utils/learningPathBookingMoney.js`, `utils/learningPathOutcome.js`. Quyết định nghiệp vụ: `docs/plan/DECISIONS.md` (1: trả trọn gói, 2: học lại, 4: chụp phí nền tảng, 13: buổi đánh giá 0đ).

Điều kiện trước: ứng viên đã gửi yêu cầu mentor (`/api/mentorship-requests`), chọn mentor, và buổi đánh giá 0đ (Booking `sessionType: "assessment"`) đã `completed` (mục 3.8, LP-05, LP-06).

State machine `LearningPath.status`: `draft → proposed ⇄ revision_requested`; `proposed → pending_payment → active → completed`; `active → cancelled` (admin hủy, LP-15). `LearningPathSession.status`: `planned → scheduled → done` (hủy hoặc vắng buổi đưa `scheduled` về `planned`); buổi chưa học thành `cancelled` khi lộ trình bị hủy.

**Chia tiền (LP-09).** Giá trọn gói `T`, `n` buổi gốc, tỉ lệ phí nền tảng `r` chụp từ Mentor lúc gửi đề xuất:

| Đại lượng | Công thức | Ghi ở |
| --- | --- | --- |
| Phần tiền buổi gốc `i` | `floor(T / n)`, buổi cuối nhận phần dư (tổng đúng bằng `T`) | `LearningPathSession.shareAmount` (`splitLearningPathShares`) |
| Phí nền tảng buổi `i` | `round(shareAmount × r)` | `Booking.platformFee` (`learningPathBookingMoney`) |
| Mentor nhận buổi `i` | `shareAmount − platformFee`, ghi có khi buổi `completed` | `Mentor.finance.clearingBalance` (`tryCreditMentorForCompletedBooking`) |
| Học lại lần đầu (`attempt` 2) | `shareAmount = 0`, mentor không nhận thêm | `retakeShareAmount` |
| Buổi bổ sung (`attempt` ≥ 3) | Giá mentor đề xuất, thu riêng ngoài `T` | `proposeSupplementarySession` |
| Hoàn khi admin hủy lộ trình | `T − tổng shareAmount các buổi gốc đã học` (buổi `done` hoặc booking đã `completed`), mentor giữ phần đã nhận | `Payment.refundAmount` (`computeLearningPathCancel`, LP-15) |

#### 3.29 Company Interview Practice (Luyện quy trình phỏng vấn trực tiếp với doanh nghiệp)

Class + Sequence của các luồng chính: `docs/detailed-design/v2/` (PlantUML, trắng đen). Bản draw.io cũ: `docs/detailed-design/archive/`.

##### 3.29.1 Configure Practice Program

3.29.1.1 Configure Practice Program - Class

![Figure 3.29.1.1 Class Diagram](../detailed-design/v2/png/3.29.1_ConfigurePracticeProgram_Class.png)

*Figure 3.29.1.1 Class Diagram*

3.29.1.2 Configure Practice Program - Sequence

![Figure 3.29.1.2 Sequence Diagram](../detailed-design/v2/png/3.29.1_ConfigurePracticeProgram_Sequence.png)

*Figure 3.29.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.29.1_ConfigurePracticeProgram.md`](../detailed-design/v2/mapping/3.29.1_ConfigurePracticeProgram.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.29.1_ConfigurePracticeProgram_*.puml`.*

##### 3.29.2 Start Practice Package

3.29.2.1 Start Practice Package - Class

![Figure 3.29.2.1 Class Diagram](../detailed-design/v2/png/3.29.2_StartPracticePackage_Class.png)

*Figure 3.29.2.1 Class Diagram*

3.29.2.2 Start Practice Package - Sequence

![Figure 3.29.2.2 Sequence Diagram](../detailed-design/v2/png/3.29.2_StartPracticePackage_Sequence.png)

*Figure 3.29.2.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.29.2_StartPracticePackage.md`](../detailed-design/v2/mapping/3.29.2_StartPracticePackage.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.29.2_StartPracticePackage_*.puml`.*

##### 3.29.3 Pay Practice Package by Bank Transfer

*Thao tác phụ, không vẽ diagram riêng: dùng chung đường thanh toán chuyển khoản đã vẽ ở 3.9.2 Upgrade Plan và 3.9.4 Confirm Payment via SePay Webhook.*

##### 3.29.4 Schedule Practice Round

3.29.4.1 Schedule Practice Round - Class

![Figure 3.29.4.1 Class Diagram](../detailed-design/v2/png/3.29.4_SchedulePracticeRound_Class.png)

*Figure 3.29.4.1 Class Diagram*

3.29.4.2 Schedule Practice Round - Sequence

![Figure 3.29.4.2 Sequence Diagram](../detailed-design/v2/png/3.29.4_SchedulePracticeRound_Sequence.png)

*Figure 3.29.4.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.29.4_SchedulePracticeRound.md`](../detailed-design/v2/mapping/3.29.4_SchedulePracticeRound.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.29.4_SchedulePracticeRound_*.puml`.*

##### 3.29.5 Join Practice Meeting & Guest Link

*Thao tác phụ, không vẽ diagram riêng: vào phòng họp Jitsi, thao tác kỹ thuật.*

##### 3.29.6 Record Round Outcome

3.29.6.1 Record Round Outcome - Class

![Figure 3.29.6.1 Class Diagram](../detailed-design/v2/png/3.29.6_RecordRoundOutcome_Class.png)

*Figure 3.29.6.1 Class Diagram*

3.29.6.2 Record Round Outcome - Sequence

![Figure 3.29.6.2 Sequence Diagram](../detailed-design/v2/png/3.29.6_RecordRoundOutcome_Sequence.png)

*Figure 3.29.6.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.29.6_RecordRoundOutcome.md`](../detailed-design/v2/mapping/3.29.6_RecordRoundOutcome.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.29.6_RecordRoundOutcome_*.puml`.*

##### 3.29.7 Cancel Practice Package & Refund

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.29.8 Manage Company Practice Finance & Payout

*Thao tác phụ, không vẽ diagram riêng: giống 3.16.4 Request Payout (rút tiền), khác đối tượng là công ty.*

##### 3.29.9 Confirm Practice Transfer by Admin

*Thao tác phụ, không vẽ diagram riêng: thao tác vận hành nội bộ của Admin / Platform Moderator.*

##### 3.29.10 Join Practice Meeting

*Thao tác phụ, không vẽ diagram riêng: vào phòng họp Jitsi, thao tác kỹ thuật.*

##### 3.29.11 Cancel Unpaid Practice Package

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

> CP-18. Đơn V4: C-11, CM-05, CM-06, A-06. Sequence khớp code nhánh `main` ngày 30/11/2026: `routes/company.js`, `routes/jobs.js`, `routes/companyPractices.js`, `routes/admin.js`, `services/companyPracticeCompanyService.js`, `companyPracticeService.js`, `companyPracticePaymentService.js`, `companyPracticeRoundsService.js`, `companyPracticeOutcomeService.js`, `companyPracticeEarningsService.js`, `companyPayoutService.js`, `companyPracticeAdminService.js`, `companyPracticeNotify.js`, `bookingConflictService.js`, `jaasService.js`, `utils/availability.js`, `utils/learningPathMoney.js`. Đặc tả và quyết định: `docs/plan/SPEC_COMPANY_PRACTICE.md`, `DECISIONS.md` (CP-01, Q1–Q20).

Doanh nghiệp đối tác khai báo đủ các vòng phỏng vấn của một job; mọi ứng viên trả phí trọn gói để luyện lần lượt từng vòng, mỗi vòng là buổi gặp live 1-1 qua JaaS với người của doanh nghiệp. Buổi gặp nằm trên model riêng `CompanyPracticeRound`, **không dùng `Booking`** (quyết định F1).

State machine (chi tiết: `docs/STATE_MACHINES.md` mục 19, 20):
- `CompanyPractice.status`: `pending_payment → active → completed`; `pending_payment | active → cancelled`.
- `CompanyPracticeRound.status`: `locked → open → scheduled → done`; `scheduled → open` (công ty vắng, Q13 / Admin mở lại, Q17); `locked | open | scheduled → cancelled`. `outcome`: `passed | not_passed`.

**Chia tiền.** Giá trọn gói `T`, `n` vòng, phí nền tảng `r = Company.practiceFeeRate` (mặc định 0,3) chụp vào gói lúc mua:

| Đại lượng | Công thức | Ghi ở |
| --- | --- | --- |
| Phần tiền vòng `i` | `floor(T / n)`, vòng cuối nhận phần dư | `CompanyPracticeRound.shareAmount` (`planLearningPathMoney`) |
| Phí nền tảng vòng `i` | `round(shareAmount × r)` | `CompanyPracticeRound.platformFee` |
| Công ty nhận vòng `i` | `shareAmount − platformFee`, ghi có khi vòng `done` (kể cả ứng viên vắng) | `Company.finance.clearingBalance` → sau 3 ngày `availableBalance` |
| Hoàn khi Admin huỷ gói | `T − tổng shareAmount vòng done − phần đã hoàn` | `Payment.refundAmount` (`computePracticeRefund`) |
| Hoàn khi Admin huỷ một vòng (Q17) | `shareAmount` của vòng đó; công ty không nhận tiền vòng này | `Payment.refundAmount` |

#### 3.30 Mentor Booking

##### 3.30.1 Book Mentor

3.30.1.1 Book Mentor - Class

![Figure 3.30.1.1 Class Diagram](../detailed-design/v2/png/3.30.1_BookMentor_Class.png)

*Figure 3.30.1.1 Class Diagram*

3.30.1.2 Book Mentor - Sequence

![Figure 3.30.1.2 Sequence Diagram](../detailed-design/v2/png/3.30.1_BookMentor_Sequence.png)

*Figure 3.30.1.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.30.1_BookMentor.md`](../detailed-design/v2/mapping/3.30.1_BookMentor.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.30.1_BookMentor_*.puml`.*

##### 3.30.2 Submit Bank Transfer for Booking

*Thao tác phụ, không vẽ diagram riêng: dùng chung đường thanh toán chuyển khoản đã vẽ ở 3.9.2 Upgrade Plan và 3.9.4 Confirm Payment via SePay Webhook.*

##### 3.30.3 View My Bookings

*Thao tác phụ, không vẽ diagram riêng: chỉ đọc dữ liệu (danh sách, chi tiết, lịch sử, thống kê).*

##### 3.30.4 Reschedule Booking

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.30.5 Cancel Booking

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.30.6 Confirm Booking by Mentor

*Thao tác phụ, không vẽ diagram riêng: bước Mentor xác nhận trạng thái booking (`pending` → `confirmed`), nằm giữa 3.30.1 Book Mentor và 3.30.7 Complete Booking.*

##### 3.30.7 Complete Booking & Save Notes

3.30.7.1 Complete Booking & Save Notes - Class

![Figure 3.30.7.1 Class Diagram](../detailed-design/v2/png/3.30.7_CompleteBooking_Class.png)

*Figure 3.30.7.1 Class Diagram*

3.30.7.2 Complete Booking & Save Notes - Sequence

![Figure 3.30.7.2 Sequence Diagram](../detailed-design/v2/png/3.30.7_CompleteBooking_Sequence.png)

*Figure 3.30.7.2 Sequence Diagram*

*Đối chiếu message ↔ code: [`3.30.7_CompleteBooking.md`](../detailed-design/v2/mapping/3.30.7_CompleteBooking.md). Nguồn PlantUML: `docs/detailed-design/v2/src/3.30.7_CompleteBooking_*.puml`.*

##### 3.30.8 Cancel Booking by Mentor & Resolve Refund

*Thao tác phụ, không vẽ diagram riêng: nhánh hủy / dời / vắng / rút của một luồng chính.*

##### 3.30.9 Sweep Stale Bookings

*Thao tác phụ, không vẽ diagram riêng: job tự chạy theo lịch, không có tác nhân người.*

##### 3.30.10 Send Booking Reminders

*Thao tác phụ, không vẽ diagram riêng: job tự chạy theo lịch, không có tác nhân người.*


