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

3.1.1.1 Sign Up Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.1.1Class Diagram*

3.1.1.2 Sign Up Sequence Diagram

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.1.2 Sequence Diagram*

##### 3.1.2 Verify Email

3.1.2.1 Verify Email - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.2.1Class Diagram*

3.1.2.2 Verify Email - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.2.2 Sequence Diagram*

##### 3.1.3 Sign In

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.3.1Class Diagram*

3.1.3.2 Sign In Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.3.2 Sequence Diagram*

##### 3.1.4 Sign In with Google

3.1.4.1 Sign In with Google - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.4.1Class Diagram*

3.1.4.2 Sign In with Google - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.4.2 Sequence Diagram*

##### 3.1.5 Forgot & Reset Password

3.1.5.1 Forgot & Reset Password - Class

![Figure 3.1.5.1Class Diagram](figures/image64.png)

*Figure 3.1.5.1Class Diagram*

3.1.5.2 Forgot & Reset Password - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.5.2 Sequence Diagram*

##### 3.1.6 Refresh Access Token

3.1.6.1 Refresh Access Token - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.6.1 Class Diagram*

3.1.6.2 Refresh Access Token - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.6.2 Sequence Diagram*

##### 3.1.7 Sign Out

3.1.7.1Sign Out - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.7.1 Class Diagram*

3.1.7.2 Sign Out - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.7.2 Sequence Diagram*

##### 3.1.8 Manage Login Sessions

3.1.8.1 Manage Login Sessions - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.8.1 Class Diagram*

3.1.8.2 Manage Login Sessions - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.1.8.2 Sequence Diagram*

#### 3.2 Account Profile

##### 3.2.1 View Profile

3.2.1.1 View Profile - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.2.1.1 Class Diagram*

3.2.1.2 View Profile - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.2.1.2 Sequence Diagram*

##### 3.2.2 Update Profile

3.2.2.1 Update Profile - Class

![Figure 3.2.2.1 Class Diagram](figures/image165.png)

*Figure 3.2.2.1 Class Diagram*

3.2.2.2 Update Profile - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.2.2.2 Sequence Diagram*

##### 3.2.3 Update Camera Consent

3.2.3.1 Update Camera Consent - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.2.3.1 Class Diagram*

3.2.3.2 Update Camera Consent - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.2.3.2 Sequence Diagram*

##### 3.2.4 Close Account

3.2.4.1 Close Account - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.2.4.1 Class Diagram*

3.2.4.2 Close Account - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.2.4.2 Sequence Diagram*

#### 3.3 CV Analysis

##### 3.3.1 Upload & Analyze CV

3.3.1.1 Upload & Analyze CV - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.1.1 Class Diagram*

3.3.1.2 Upload & Analyze CV - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.1.2 Sequence Diagram*

##### 3.3.2 View CV Analysis History

3.3.2.1 View CV Analysis History - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.2.1 Class Diagram*

3.3.2.2 View CV Analysis History - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.2.2 Sequence Diagram*

##### 3.3.3 View CV Analysis Detail

3.3.3.1 View CV Analysis Detail - Class

*(Editable diagram: `docs/detailed-design/3.3_CV_Analysis.drawio`, page "3.3.3 View CV Analysis Detail - Class".)*

*Figure 3.3.3.1 Class Diagram*

3.3.3.2 View CV Analysis Detail - Sequence

*(Editable diagram: `docs/detailed-design/3.3_CV_Analysis.drawio`, page "3.3.3 View CV Analysis Detail - Sequence".)*

*Figure 3.3.3.2 Sequence Diagram*

##### 3.3.4 Delete CV Analysis

3.3.4.1 Delete CV Analysis - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.4.1 Class Diagram*

3.3.4.2 Delete CV Analysis - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.4.2 Sequence Diagram*

##### 3.3.5 Rate CV Analysis

3.3.5.1 Rate CV Analysis - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.5.1 Class Diagram*

3.3.5.2 Rate CV Analysis - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.5.2 Sequence Diagram*

##### 3.3.6 Match CV with JD

3.3.6.1 Match CV with JD - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.6.1 Class Diagram*

3.3.6.2 Match CV with JD - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.3.6.2 Sequence Diagram*

#### 3.4 AI Mock Interview

##### 3.4.1 Start Interview Session

3.4.1.1 Start Interview Session - Class

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.1 Start Interview Session - Class".)*

*Figure 3.4.1.1 Class Diagram*

3.4.1.2 Start Interview Session - Sequence

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.1 Start Interview Session - Sequence".)*

*Figure 3.4.1.2 Sequence Diagram*

##### 3.4.2 Answer Interview Question

3.4.2.1 Answer Interview Question - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.2.1 Class Diagram*

3.4.2.2 Answer Interview Question - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.2.2 Sequence Diagram*

##### 3.4.3 Complete Interview

3.4.3.1 Complete Interview - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.3.1 Class Diagram*

3.4.3.2 Complete Interview - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.3.2 Sequence Diagram*

##### 3.4.4 Evaluate Interview

3.4.4.1 Evaluate Interview - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.4.1 Class Diagram*

3.4.4.1 Evaluate Interview - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.4.2 Sequence Diagram*

##### 3.4.5 View Interview History

3.4.5.1 View Interview History - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.5.1 Class Diagram*

3.4.5.2 View Interview History - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.5.2 Sequence Diagram*

##### 3.4.6 View Interview Detail

3.4.6.1 View Interview Detail - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.6.1 Class Diagram*

3.4.6.2 View Interview Detail - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.4.6.2 Sequence Diagram*

##### 3.4.7 Generate Follow-up Questions

> Retired in December 2026 (IV-09): both question-generation endpoints return 410 and no LLM call generates a question during a session. Kept for sessions created before the change. The scripted flow is in 3.4.10 to 3.4.14.

3.4.7.1 Generate Follow-up Questions - Class

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.7 Generate Follow-up Questions - Class".)*

*Figure 3.4.7.1 Class Diagram*

3.4.7.2 Generate Follow-up Questions - Sequence

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.7 Generate Follow-up Questions - Sequence".)*

*Figure 3.4.7.2 Sequence Diagram*

##### 3.4.8 Analyze Face Frame

3.4.8.1 Analyze Face Frame - Class

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.8 Analyze Face Frame - Class".)*

*Figure 3.4.8.1 Class Diagram*

3.4.8.2 Analyze Face Frame - Sequence

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.8 Analyze Face Frame - Sequence".)*

*Figure 3.4.8.2 Sequence Diagram*

##### 3.4.9 Pre-generate Avatar Video

3.4.9.1 Pre-generate Avatar Video - Class

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.9 Pre-generate Avatar Video - Class".)*

*Figure 3.4.9.1 Class Diagram*

3.4.9.2 Pre-generate Avatar Video - Sequence

*(Editable diagram: `docs/detailed-design/3.4_AI_Mock_Interview.drawio`, page "3.4.9 Pre-generate Avatar Video - Sequence".)*

*Figure 3.4.9.2 Sequence Diagram*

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

3.5.1.1 Search Mentors - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.1.1 Class Diagram*

3.5.1.2 Search Mentors - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.1.2 Sequence Diagram*

##### 3.5.2 View Mentor Profile

3.5.2.1 View Mentor Profile - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.2.1 Class Diagram*

3.5.2.2 View Mentor Profile

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.2.2 Sequence Diagram*

##### 3.5.3 View Mentor Availability

3.5.3.1 View Mentor Availability - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.3.1 Class Diagram*

3.5.3.2 View Mentor Availability - Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.3.2 Sequence Diagram*

##### 3.5.4 View Mentor Reviews

3.5.4.1 View Mentor Reviews - Class

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.4.1 Class Diagram*

3.5.4.2 View Mentor Reviews - Class- Sequence

*(Image kept in the report, not stored in this repository.)*

*Figure 3.5.4.2 Sequence Diagram*

#### 3.6 Booking Customer

##### 3.6.1 Schedule Learning Path Session

3.6.1.1 Schedule Learning Path Session - Class

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.1 Schedule Learning Path Session - Class".)*

*Figure 3.6.1.1 Class Diagram*

3.6.1.2 Schedule Learning Path Session - Sequence

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.1 Schedule Learning Path Session - Sequence".)*

*Figure 3.6.1.2 Sequence Diagram*

##### 3.6.2 Pay Learning Path by Bank Transfer

3.6.2.1 Pay Learning Path by Bank Transfer - Class

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.2 Pay Learning Path by Bank Transfer - Class".)*

*Figure 3.6.2.1 Class Diagram*

3.6.2.2 Pay Learning Path by Bank Transfer - Sequence

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.2 Pay Learning Path by Bank Transfer - Sequence".)*

*Figure 3.6.2.2 Sequence Diagram*

##### 3.6.3 View My Learning Path Sessions

3.6.3.1 View My Learning Path Sessions - Class

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.3 View My Learning Path Sessions - Class".)*

*Figure 3.6.3.1 Class Diagram*

3.6.3.2 View My Learning Path Sessions - Sequence

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.3 View My Learning Path Sessions - Sequence".)*

*Figure 3.6.3.2 Sequence Diagram*

##### 3.6.4 Join Meeting Room

3.6.4.1 Join Meeting Room - Class

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.4 Join Meeting Room - Class".)*

*Figure 3.6.4.1 Class Diagram*

3.6.4.2 Join Meeting Room - Sequence

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.4 Join Meeting Room - Sequence".)*

*Figure 3.6.4.2 Sequence Diagram*

##### 3.6.5 Report Mentor No-Show

3.6.5.1 Report Mentor No-Show - Class

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.5 Report Mentor No-Show - Class".)*

*Figure 3.6.5.1 Class Diagram*

3.6.5.2 Report Mentor No-Show - Sequence

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.5 Report Mentor No-Show - Sequence".)*

*Figure 3.6.5.2 Sequence Diagram*

##### 3.6.6 Download Learning Path Invoice

3.6.6.1 Download Learning Path Invoice - Class

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.6 Download Learning Path Invoice - Class".)*

*Figure 3.6.6.1 Class Diagram*

3.6.6.2 Download Learning Path Invoice - Sequence

*(Editable diagram: `docs/detailed-design/3.6_Booking_Customer.drawio`, page "3.6.6 Download Learning Path Invoice - Sequence".)*

*Figure 3.6.6.2 Sequence Diagram*

#### 3.7 Booking Mentor

##### 3.7.1 View Mentor Learning Path Sessions

3.7.1.1 View Mentor Learning Path Sessions - Class

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.1 View Mentor Learning Path Sessions - Class".)*

*Figure 3.7.1.1 Class Diagram*

3.7.1.2 View Mentor Learning Path Sessions - Sequence

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.1 View Mentor Learning Path Sessions - Sequence".)*

*Figure 3.7.1.2 Sequence Diagram*

##### 3.7.2 Propose Supplementary Session

3.7.2.1 Propose Supplementary Session - Class

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.2 Propose Supplementary Session - Class".)*

*Figure 3.7.2.1 Class Diagram*

3.7.2.2 Propose Supplementary Session - Sequence

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.2 Propose Supplementary Session - Sequence".)*

*Figure 3.7.2.2 Sequence Diagram*

##### 3.7.3 Start & Check-in Meeting

3.7.3.1 Start & Check-in Meeting - Class

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.3 Start & Check-in Meeting - Class".)*

*Figure 3.7.3.1 Class Diagram*

3.7.3.2 Start & Check-in Meeting - Sequence

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.3 Start & Check-in Meeting - Sequence".)*

*Figure 3.7.3.2 Sequence Diagram*

##### 3.7.4 Submit Session Feedback

3.7.4.1 Submit Session Feedback - Class

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.4 Submit Session Feedback - Class".)*

*Figure 3.7.4.1 Class Diagram*

3.7.4.2 Submit Session Feedback - Sequence

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.4 Submit Session Feedback - Sequence".)*

*Figure 3.7.4.2 Sequence Diagram*

##### 3.7.5 Save Mentor Knowledge

3.7.5.1 Save Mentor Knowledge - Class

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.5 Save Mentor Knowledge - Class".)*

*Figure 3.7.5.1 Class Diagram*

3.7.5.2 Save Mentor Knowledge - Sequence

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.5 Save Mentor Knowledge - Sequence".)*

*Figure 3.7.5.2 Sequence Diagram*

##### 3.7.6 Reschedule Session by Mentor

3.7.6.1 Reschedule Session by Mentor - Class

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.6 Reschedule Session by Mentor - Class".)*

*Figure 3.7.6.1 Class Diagram*

3.7.6.2 Reschedule Session by Mentor - Sequence

*(Editable diagram: `docs/detailed-design/3.7_Booking_Mentor.drawio`, page "3.7.6 Reschedule Session by Mentor - Sequence".)*

*Figure 3.7.6.2 Sequence Diagram*

#### 3.8 Mentorship Request

##### 3.8.1 Submit Mentorship Request

3.8.1.1 Submit Mentorship Request - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.1 Submit Mentorship Request - Class".)*

*Figure 3.8.1.1 Class Diagram*

3.8.1.2 Submit Mentorship Request - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.1 Submit Mentorship Request - Sequence".)*

*Figure 3.8.1.2 Sequence Diagram*

##### 3.8.2 View Mentorship Requests

3.8.2.1 View Mentorship Requests - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.2 View Mentorship Requests - Class".)*

*Figure 3.8.2.1 Class Diagram*

3.8.2.2 View Mentorship Requests - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.2 View Mentorship Requests - Sequence".)*

*Figure 3.8.2.2 Sequence Diagram*

##### 3.8.3 Send Offer

3.8.3.1 Send Offer - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.3 Send Offer - Class".)*

*Figure 3.8.3.1 Class Diagram*

3.8.3.2 Send Offer - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.3 Send Offer - Sequence".)*

*Figure 3.8.3.2 Sequence Diagram*

##### 3.8.4 Accept & Schedule Assessment Session

3.8.4.1 Accept & Schedule Assessment Session - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.4 Accept & Schedule Assessment Session - Class".)*

*Figure 3.8.4.1 Class Diagram*

3.8.4.2 Accept & Schedule Assessment Session - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.4 Accept & Schedule Assessment Session - Sequence".)*

*Figure 3.8.4.2 Sequence Diagram*

##### 3.8.5 Close Mentorship Request

3.8.5.1 Close Mentorship Request - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.5 Close Mentorship Request - Class".)*

*Figure 3.8.5.1 Class Diagram*

3.8.5.2 Close Mentorship Request - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.5 Close Mentorship Request - Sequence".)*

*Figure 3.8.5.2 Sequence Diagram*

##### 3.8.6 Build Learning Path

3.8.6.1 Build Learning Path - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.6 Build Learning Path - Class".)*

*Figure 3.8.6.1 Class Diagram*

3.8.6.2 Build Learning Path - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.6 Build Learning Path - Sequence".)*

*Figure 3.8.6.2 Sequence Diagram*

##### 3.8.7 Review Learning Path

3.8.7.1 Review Learning Path - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.7 Review Learning Path - Class".)*

*Figure 3.8.7.1 Class Diagram*

3.8.7.2 Review Learning Path - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.7 Review Learning Path - Sequence".)*

*Figure 3.8.7.2 Sequence Diagram*

##### 3.8.8 Revise Learning Path

3.8.8.1 Revise Learning Path - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.8 Revise Learning Path - Class".)*

*Figure 3.8.8.1 Class Diagram*

3.8.8.2 Revise Learning Path - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.8 Revise Learning Path - Sequence".)*

*Figure 3.8.8.2 Sequence Diagram*

##### 3.8.9 View Learning Path Progress

3.8.9.1 View Learning Path Progress - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.9 View Learning Path Progress - Class".)*

*Figure 3.8.9.1 Class Diagram*

3.8.9.2 View Learning Path Progress - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.9 View Learning Path Progress - Sequence".)*

*Figure 3.8.9.2 Sequence Diagram*

##### 3.8.10 Withdraw Offer

3.8.10.1 Withdraw Offer - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.10 Withdraw Offer - Class".)*

*Figure 3.8.10.1 Class Diagram*

3.8.10.2 Withdraw Offer - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.10 Withdraw Offer - Sequence".)*

*Figure 3.8.10.2 Sequence Diagram*

##### 3.8.11 Select Offer

3.8.11.1 Select Offer - Class

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.11 Select Offer - Class".)*

*Figure 3.8.11.1 Class Diagram*

3.8.11.2 Select Offer - Sequence

*(Editable diagram: `docs/detailed-design/3.8_Mentorship_Request.drawio`, page "3.8.11 Select Offer - Sequence".)*

*Figure 3.8.11.2 Sequence Diagram*

#### 3.9 Subscription Payment

##### 3.9.1 View Plan Catalog

3.9.1.1 View Plan Catalog - Class

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.1 View Plan Catalog - Class".)*

*Figure 3.9.1.1 Class Diagram*

3.9.1.2 View Plan Catalog - Sequence

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.1 View Plan Catalog - Sequence".)*

*Figure 3.9.1.2 Sequence Diagram*

##### 3.9.2 Upgrade Plan by Bank Transfer

3.9.2.1 Upgrade Plan by Bank Transfer - Class

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.2 Upgrade Plan by Bank Transfer - Class".)*

*Figure 3.9.2.1 Class Diagram*

3.9.2.2 Upgrade Plan by Bank Transfer - Sequence

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.2 Upgrade Plan by Bank Transfer - Sequence".)*

*Figure 3.9.2.2 Sequence Diagram*

##### 3.9.3 Cancel Plan

3.9.3.1 Cancel Plan - Class

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.3 Cancel Plan - Class".)*

*Figure 3.9.3.1 Class Diagram*

3.9.3.2 Cancel Plan - Sequence

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.3 Cancel Plan - Sequence".)*

*Figure 3.9.3.2 Sequence Diagram*

##### 3.9.4 Confirm Payment via SePay Webhook

3.9.4.1 Confirm Payment via SePay Webhook - Class

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.4 Confirm Payment via SePay Webhook - Class".)*

*Figure 3.9.4.1 Class Diagram*

3.9.4.2 Confirm Payment via SePay Webhook - Sequence

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.4 Confirm Payment via SePay Webhook - Sequence".)*

*Figure 3.9.4.2 Sequence Diagram*

##### 3.9.5 View Payment History

3.9.5.1 View Payment History - Class

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.5 View Payment History - Class".)*

*Figure 3.9.5.1 Class Diagram*

3.9.5.2 View Payment History - Sequence

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.5 View Payment History - Sequence".)*

*Figure 3.9.5.2 Sequence Diagram*

##### 3.9.6 Check Transfer Status

3.9.6.1 Check Transfer Status - Class

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.6 Check Transfer Status - Class".)*

*Figure 3.9.6.1 Class Diagram*

3.9.6.2 Check Transfer Status - Sequence

*(Editable diagram: `docs/detailed-design/3.9_Subscription_Payment.drawio`, page "3.9.6 Check Transfer Status - Sequence".)*

*Figure 3.9.6.2 Sequence Diagram*

#### 3.10 Course Learning

##### 3.10.1 Browse Courses

3.10.1.1 Browse Courses - Class

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.1 Browse Courses - Class".)*

*Figure 3.10.1.1 Class Diagram*

3.10.1.2 Browse Courses - Sequence

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.1 Browse Courses - Sequence".)*

*Figure 3.10.1.2 Sequence Diagram*

##### 3.10.2 View Course Detail

3.10.2.1 View Course Detail - Class

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.2 View Course Detail - Class".)*

*Figure 3.10.2.1 Class Diagram*

3.10.2.2 View Course Detail - Sequence

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.2 View Course Detail - Sequence".)*

*Figure 3.10.2.2 Sequence Diagram*

##### 3.10.3 Enroll Free Course

3.10.3.1 Enroll Free Course - Class

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.3 Enroll Free Course - Class".)*

*Figure 3.10.3.1 Class Diagram*

3.10.3.2 Enroll Free Course - Sequence

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.3 Enroll Free Course - Sequence".)*

*Figure 3.10.3.2 Sequence Diagram*

##### 3.10.4 View My Courses

3.10.4.1 View My Courses - Class

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.4 View My Courses - Class".)*

*Figure 3.10.4.1 Class Diagram*

3.10.4.2 View My Courses - Sequence

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.4 View My Courses - Sequence".)*

*Figure 3.10.4.2 Sequence Diagram*

##### 3.10.5 Learn Lesson & Update Progress

3.10.5.1 Learn Lesson & Update Progress - Class

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.5 Learn Lesson & Update Progress - Class".)*

*Figure 3.10.5.1 Class Diagram*

3.10.5.2 Learn Lesson & Update Progress - Sequence

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.5 Learn Lesson & Update Progress - Sequence".)*

*Figure 3.10.5.2 Sequence Diagram*

##### 3.10.6 Get Certificate

3.10.6.1 Get Certificate - Class

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.6 Get Certificate - Class".)*

*Figure 3.10.6.1 Class Diagram*

3.10.6.2 Get Certificate - Sequence

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.6 Get Certificate - Sequence".)*

*Figure 3.10.6.2 Sequence Diagram*

##### 3.10.7 Buy Course by Bank Transfer

3.10.7.1 Buy Course by Bank Transfer - Class

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.7 Buy Course by Bank Transfer - Class".)*

*Figure 3.10.7.1 Class Diagram*

3.10.7.2 Buy Course by Bank Transfer - Sequence

*(Editable diagram: `docs/detailed-design/3.10_Course_Learning.drawio`, page "3.10.7 Buy Course by Bank Transfer - Sequence".)*

*Figure 3.10.7.2 Sequence Diagram*

#### 3.11 Cart Checkout

##### 3.11.1 Add Course to Cart

3.11.1.1 Add Course to Cart - Class

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.1 Add Course to Cart - Class".)*

*Figure 3.11.1.1 Class Diagram*

3.11.1.2 Add Course to Cart - Sequence

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.1 Add Course to Cart - Sequence".)*

*Figure 3.11.1.2 Sequence Diagram*

##### 3.11.2 Remove Course from Cart

3.11.2.1 Remove Course from Cart - Class

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.2 Remove Course from Cart - Class".)*

*Figure 3.11.2.1 Class Diagram*

3.11.2.2 Remove Course from Cart - Sequence

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.2 Remove Course from Cart - Sequence".)*

*Figure 3.11.2.2 Sequence Diagram*

##### 3.11.3 Validate Coupon

3.11.3.1 Validate Coupon - Class

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.3 Validate Coupon - Class".)*

*Figure 3.11.3.1 Class Diagram*

3.11.3.2 Validate Coupon - Sequence

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.3 Validate Coupon - Sequence".)*

*Figure 3.11.3.2 Sequence Diagram*

##### 3.11.4 Checkout Cart

3.11.4.1 Checkout Cart - Class

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.4 Checkout Cart - Class".)*

*Figure 3.11.4.1 Class Diagram*

3.11.4.2 Checkout Cart - Sequence

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.4 Checkout Cart - Sequence".)*

*Figure 3.11.4.2 Sequence Diagram*

##### 3.11.5 Cancel Order

3.11.5.1 Cancel Order - Class

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.5 Cancel Order - Class".)*

*Figure 3.11.5.1 Class Diagram*

3.11.5.2 Cancel Order - Sequence

*(Editable diagram: `docs/detailed-design/3.11_Cart_Checkout.drawio`, page "3.11.5 Cancel Order - Sequence".)*

*Figure 3.11.5.2 Sequence Diagram*

#### 3.12 Review Report

##### 3.12.1 Write Review

3.12.1.1 Write Review - Class

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.1 Write Review - Class".)*

*Figure 3.12.1.1 Class Diagram*

3.12.1.2 Write Review - Sequence

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.1 Write Review - Sequence".)*

*Figure 3.12.1.2 Sequence Diagram*

##### 3.12.2 Reply to Review

3.12.2.1 Reply to Review - Class

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.2 Reply to Review - Class".)*

*Figure 3.12.2.1 Class Diagram*

3.12.2.2 Reply to Review - Sequence

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.2 Reply to Review - Sequence".)*

*Figure 3.12.2.2 Sequence Diagram*

##### 3.12.3 Delete Review

3.12.3.1 Delete Review - Class

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.3 Delete Review - Class".)*

*Figure 3.12.3.1 Class Diagram*

3.12.3.2 Delete Review - Sequence

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.3 Delete Review - Sequence".)*

*Figure 3.12.3.2 Sequence Diagram*

##### 3.12.4 Submit Report

3.12.4.1 Submit Report - Class

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.4 Submit Report - Class".)*

*Figure 3.12.4.1 Class Diagram*

3.12.4.2 Submit Report - Sequence

*(Editable diagram: `docs/detailed-design/3.12_Review_Report.drawio`, page "3.12.4 Submit Report - Sequence".)*

*Figure 3.12.4.2 Sequence Diagram*

#### 3.13 Notification

##### 3.13.1 View Notifications

3.13.1.1 View Notifications - Class

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.1 View Notifications - Class".)*

*Figure 3.13.1.1 Class Diagram*

3.13.1.2 View Notifications - Sequence

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.1 View Notifications - Sequence".)*

*Figure 3.13.1.2 Sequence Diagram*

##### 3.13.2 Mark Notification as Read

3.13.2.1 Mark Notification as Read - Class

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.2 Mark Notification as Read - Class".)*

*Figure 3.13.2.1 Class Diagram*

3.13.2.2 Mark Notification as Read - Sequence

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.2 Mark Notification as Read - Sequence".)*

*Figure 3.13.2.2 Sequence Diagram*

##### 3.13.3 Mark All as Read

3.13.3.1 Mark All as Read - Class

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.3 Mark All as Read - Class".)*

*Figure 3.13.3.1 Class Diagram*

3.13.3.2 Mark All as Read - Sequence

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.3 Mark All as Read - Sequence".)*

*Figure 3.13.3.2 Sequence Diagram*

##### 3.13.4 Delete Notification

3.13.4.1 Delete Notification - Class

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.4 Delete Notification - Class".)*

*Figure 3.13.4.1 Class Diagram*

3.13.4.2 Delete Notification - Sequence

*(Editable diagram: `docs/detailed-design/3.13_Notification.drawio`, page "3.13.4 Delete Notification - Sequence".)*

*Figure 3.13.4.2 Sequence Diagram*

#### 3.14 Mentor Profile

##### 3.14.1 Apply as Mentor

3.14.1.1 Apply as Mentor - Class

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.1 Apply as Mentor - Class".)*

*Figure 3.14.1.1 Class Diagram*

3.14.1.2 Apply as Mentor - Sequence

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.1 Apply as Mentor - Sequence".)*

*Figure 3.14.1.2 Sequence Diagram*

##### 3.14.2 Update Mentor Profile

3.14.2.1 Update Mentor Profile - Class

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.2 Update Mentor Profile - Class".)*

*Figure 3.14.2.1 Class Diagram*

3.14.2.2 Update Mentor Profile - Sequence

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.2 Update Mentor Profile - Sequence".)*

*Figure 3.14.2.2 Sequence Diagram*

##### 3.14.3 Manage Availability

3.14.3.1 Manage Availability - Class

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.3 Manage Availability - Class".)*

*Figure 3.14.3.1 Class Diagram*

3.14.3.2 Manage Availability - Sequence

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.3 Manage Availability - Sequence".)*

*Figure 3.14.3.2 Sequence Diagram*

##### 3.14.4 Request Price Change

3.14.4.1 Request Price Change - Class

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.4 Request Price Change - Class".)*

*Figure 3.14.4.1 Class Diagram*

3.14.4.2 Request Price Change - Sequence

*(Editable diagram: `docs/detailed-design/3.14_Mentor_Profile.drawio`, page "3.14.4 Request Price Change - Sequence".)*

*Figure 3.14.4.2 Sequence Diagram*

#### 3.15 Course Management Mentor

##### 3.15.1 Create Course

3.15.1.1 Create Course - Class

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.1 Create Course - Class".)*

*Figure 3.15.1.1 Class Diagram*

3.15.1.2 Create Course - Sequence

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.1 Create Course - Sequence".)*

*Figure 3.15.1.2 Sequence Diagram*

##### 3.15.2 Update Course

3.15.2.1 Update Course - Class

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.2 Update Course - Class".)*

*Figure 3.15.2.1 Class Diagram*

3.15.2.2 Update Course - Sequence

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.2 Update Course - Sequence".)*

*Figure 3.15.2.2 Sequence Diagram*

##### 3.15.3 Submit Course for Review

3.15.3.1 Submit Course for Review - Class

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.3 Submit Course for Review - Class".)*

*Figure 3.15.3.1 Class Diagram*

3.15.3.2 Submit Course for Review - Sequence

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.3 Submit Course for Review - Sequence".)*

*Figure 3.15.3.2 Sequence Diagram*

##### 3.15.4 Delete Course

3.15.4.1 Delete Course - Class

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.4 Delete Course - Class".)*

*Figure 3.15.4.1 Class Diagram*

3.15.4.2 Delete Course - Sequence

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.4 Delete Course - Sequence".)*

*Figure 3.15.4.2 Sequence Diagram*

##### 3.15.5 Upload Course Video

3.15.5.1 Upload Course Video - Class

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.5 Upload Course Video - Class".)*

*Figure 3.15.5.1 Class Diagram*

3.15.5.2 Upload Course Video - Sequence

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.5 Upload Course Video - Sequence".)*

*Figure 3.15.5.2 Sequence Diagram*

##### 3.15.6 View & Answer Course Q&A

3.15.6.1 View & Answer Course Q&A - Class

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.6 View & Answer Course Q&A - Class".)*

*Figure 3.15.6.1 Class Diagram*

3.15.6.2 View & Answer Course Q&A - Sequence

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.6 View & Answer Course Q&A - Sequence".)*

*Figure 3.15.6.2 Sequence Diagram*

##### 3.15.7 Preview Course Pre-screening

3.15.7.1 Preview Course Pre-screening - Class

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.7 Preview Course Pre-screening - Class".)*

*Figure 3.15.7.1 Class Diagram*

3.15.7.2 Preview Course Pre-screening - Sequence

*(Editable diagram: `docs/detailed-design/3.15_Course_Management_Mentor.drawio`, page "3.15.7 Preview Course Pre-screening - Sequence".)*

*Figure 3.15.7.2 Sequence Diagram*

#### 3.16 Mentor Finance

##### 3.16.1 View Mentor Dashboard

3.16.1.1 View Mentor Dashboard - Class

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.1 View Mentor Dashboard - Class".)*

*Figure 3.16.1.1 Class Diagram*

3.16.1.2 View Mentor Dashboard - Sequence

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.1 View Mentor Dashboard - Sequence".)*

*Figure 3.16.1.2 Sequence Diagram*

##### 3.16.2 View Earnings

3.16.2.1 View Earnings - Class

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.2 View Earnings - Class".)*

*Figure 3.16.2.1 Class Diagram*

3.16.2.2 View Earnings - Sequence

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.2 View Earnings - Sequence".)*

*Figure 3.16.2.2 Sequence Diagram*

##### 3.16.3 Update Payout Account

3.16.3.1 Update Payout Account - Class

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.3 Update Payout Account - Class".)*

*Figure 3.16.3.1 Class Diagram*

3.16.3.2 Update Payout Account - Sequence

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.3 Update Payout Account - Sequence".)*

*Figure 3.16.3.2 Sequence Diagram*

##### 3.16.4 Request Payout

3.16.4.1 Request Payout - Class

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.4 Request Payout - Class".)*

*Figure 3.16.4.1 Class Diagram*

3.16.4.2 Request Payout - Sequence

*(Editable diagram: `docs/detailed-design/3.16_Mentor_Finance.drawio`, page "3.16.4 Request Payout - Sequence".)*

*Figure 3.16.4.2 Sequence Diagram*

#### 3.17 Moderation

##### 3.17.1 Approve / Reject Course

3.17.1.1 Approve / Reject Course - Class

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.1 Approve / Reject Course - Class".)*

*Figure 3.17.1.1 Class Diagram*

3.17.1.2 Approve / Reject Course - Sequence

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.1 Approve / Reject Course - Sequence".)*

*Figure 3.17.1.2 Sequence Diagram*

##### 3.17.2 Archive Course

3.17.2.1 Archive Course - Class

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.2 Archive Course - Class".)*

*Figure 3.17.2.1 Class Diagram*

3.17.2.2 Archive Course - Sequence

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.2 Archive Course - Sequence".)*

*Figure 3.17.2.2 Sequence Diagram*

##### 3.17.3 Create / Import Questions

3.17.3.1 Create / Import Questions - Class

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.3 Create / Import Questions - Class".)*

*Figure 3.17.3.1 Class Diagram*

3.17.3.2 Create / Import Questions - Sequence

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.3 Create / Import Questions - Sequence".)*

*Figure 3.17.3.2 Sequence Diagram*

##### 3.17.4 Update Question

3.17.4.1 Update Question - Class

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.4 Update Question - Class".)*

*Figure 3.17.4.1 Class Diagram*

3.17.4.2 Update Question - Sequence

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.4 Update Question - Sequence".)*

*Figure 3.17.4.2 Sequence Diagram*

##### 3.17.5 Approve / Deprecate Question

3.17.5.1 Approve / Deprecate Question - Class

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.5 Approve / Deprecate Question - Class".)*

*Figure 3.17.5.1 Class Diagram*

3.17.5.2 Approve / Deprecate Question - Sequence

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.5 Approve / Deprecate Question - Sequence".)*

*Figure 3.17.5.2 Sequence Diagram*

##### 3.17.6 Claim Moderation Item

3.17.6.1 Claim Moderation Item - Class

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.6 Claim Moderation Item - Class".)*

*Figure 3.17.6.1 Class Diagram*

3.17.6.2 Claim Moderation Item - Sequence

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.6 Claim Moderation Item - Sequence".)*

*Figure 3.17.6.2 Sequence Diagram*

##### 3.17.7 Resolve Moderation Item

3.17.7.1 Resolve Moderation Item - Class

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.7 Resolve Moderation Item - Class".)*

*Figure 3.17.7.1 Class Diagram*

3.17.7.2 Resolve Moderation Item - Sequence

*(Editable diagram: `docs/detailed-design/3.17_Moderation.drawio`, page "3.17.7 Resolve Moderation Item - Sequence".)*

*Figure 3.17.7.2 Sequence Diagram*

#### 3.18 Admin Users Mentors

##### 3.18.1 View Users

3.18.1.1 View Users - Class

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.1 View Users - Class".)*

*Figure 3.18.1.1 Class Diagram*

3.18.1.2 View Users - Sequence

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.1 View Users - Sequence".)*

*Figure 3.18.1.2 Sequence Diagram*

##### 3.18.2 Lock / Unlock User

3.18.2.1 Lock / Unlock User - Class

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.2 Lock / Unlock User - Class".)*

*Figure 3.18.2.1 Class Diagram*

3.18.2.2 Lock / Unlock User - Sequence

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.2 Lock / Unlock User - Sequence".)*

*Figure 3.18.2.2 Sequence Diagram*

##### 3.18.3 Change User Role

3.18.3.1 Change User Role - Class

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.3 Change User Role - Class".)*

*Figure 3.18.3.1 Class Diagram*

3.18.3.2 Change User Role - Sequence

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.3 Change User Role - Sequence".)*

*Figure 3.18.3.2 Sequence Diagram*

##### 3.18.4 Close User Account

3.18.4.1 Close User Account - Class

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.4 Close User Account - Class".)*

*Figure 3.18.4.1 Class Diagram*

3.18.4.2 Close User Account - Sequence

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.4 Close User Account - Sequence".)*

*Figure 3.18.4.2 Sequence Diagram*

##### 3.18.5 Approve / Reject Mentor

3.18.5.1 Approve / Reject Mentor - Class

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.5 Approve / Reject Mentor - Class".)*

*Figure 3.18.5.1 Class Diagram*

3.18.5.2 Approve / Reject Mentor - Sequence

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.5 Approve / Reject Mentor - Sequence".)*

*Figure 3.18.5.2 Sequence Diagram*

##### 3.18.6 Set Mentor Course Commission

3.18.6.1 Set Mentor Course Commission - Class

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.6 Set Mentor Course Commission - Class".)*

*Figure 3.18.6.1 Class Diagram*

3.18.6.2 Set Mentor Course Commission - Sequence

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.6 Set Mentor Course Commission - Sequence".)*

*Figure 3.18.6.2 Sequence Diagram*

##### 3.18.7 Approve / Reject Price Change

3.18.7.1 Approve / Reject Price Change - Class

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.7 Approve / Reject Price Change - Class".)*

*Figure 3.18.7.1 Class Diagram*

3.18.7.2 Approve / Reject Price Change - Sequence

*(Editable diagram: `docs/detailed-design/3.18_Admin_Users_Mentors.drawio`, page "3.18.7 Approve / Reject Price Change - Sequence".)*

*Figure 3.18.7.2 Sequence Diagram*

#### 3.19 Admin Finance

##### 3.19.1 Confirm Bank Transfer

3.19.1.1 Confirm Bank Transfer - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.1 Confirm Bank Transfer - Class".)*

*Figure 3.19.1.1 Class Diagram*

3.19.1.2 Confirm Bank Transfer - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.1 Confirm Bank Transfer - Sequence".)*

*Figure 3.19.1.2 Sequence Diagram*

##### 3.19.2 Confirm Learning Path Refund

3.19.2.1 Confirm Learning Path Refund - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.2 Confirm Learning Path Refund - Class".)*

*Figure 3.19.2.1 Class Diagram*

3.19.2.2 Confirm Learning Path Refund - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.2 Confirm Learning Path Refund - Sequence".)*

*Figure 3.19.2.2 Sequence Diagram*

##### 3.19.3 Refund Held Payment

3.19.3.1 Refund Held Payment - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.3 Refund Held Payment - Class".)*

*Figure 3.19.3.1 Class Diagram*

3.19.3.2 Refund Held Payment - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.3 Refund Held Payment - Sequence".)*

*Figure 3.19.3.2 Sequence Diagram*

##### 3.19.4 Approve / Reject Payout

3.19.4.1 Approve / Reject Payout - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.4 Approve / Reject Payout - Class".)*

*Figure 3.19.4.1 Class Diagram*

3.19.4.2 Approve / Reject Payout - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.4 Approve / Reject Payout - Sequence".)*

*Figure 3.19.4.2 Sequence Diagram*

##### 3.19.5 Mark Payout as Paid

3.19.5.1 Mark Payout as Paid - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.5 Mark Payout as Paid - Class".)*

*Figure 3.19.5.1 Class Diagram*

3.19.5.2 Mark Payout as Paid - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.5 Mark Payout as Paid - Sequence".)*

*Figure 3.19.5.2 Sequence Diagram*

##### 3.19.6 Release Mentor Earnings

3.19.6.1 Release Mentor Earnings - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.6 Release Mentor Earnings - Class".)*

*Figure 3.19.6.1 Class Diagram*

3.19.6.2 Release Mentor Earnings - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.6 Release Mentor Earnings - Sequence".)*

*Figure 3.19.6.2 Sequence Diagram*

##### 3.19.7 Confirm Learning Path Payment

3.19.7.1 Confirm Learning Path Payment - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.7 Confirm Learning Path Payment - Class".)*

*Figure 3.19.7.1 Class Diagram*

3.19.7.2 Confirm Learning Path Payment - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.7 Confirm Learning Path Payment - Sequence".)*

*Figure 3.19.7.2 Sequence Diagram*

##### 3.19.8 Reconcile Finance

3.19.8.1 Reconcile Finance - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.8 Reconcile Finance - Class".)*

*Figure 3.19.8.1 Class Diagram*

3.19.8.2 Reconcile Finance - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.8 Reconcile Finance - Sequence".)*

*Figure 3.19.8.2 Sequence Diagram*

##### 3.19.9 Clear Mentor Earnings

3.19.9.1 Clear Mentor Earnings - Class

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.9 Clear Mentor Earnings - Class".)*

*Figure 3.19.9.1 Class Diagram*

3.19.9.2 Clear Mentor Earnings - Sequence

*(Editable diagram: `docs/detailed-design/3.19_Admin_Finance.drawio`, page "3.19.9 Clear Mentor Earnings - Sequence".)*

*Figure 3.19.9.2 Sequence Diagram*

#### 3.20 Admin Monitoring

##### 3.20.1 Resolve Report

3.20.1.1 Resolve Report - Class

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.1 Resolve Report - Class".)*

*Figure 3.20.1.1 Class Diagram*

3.20.1.2 Resolve Report - Sequence

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.1 Resolve Report - Sequence".)*

*Figure 3.20.1.2 Sequence Diagram*

##### 3.20.2 Toggle Review Visibility

3.20.2.1 Toggle Review Visibility - Class

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.2 Toggle Review Visibility - Class".)*

*Figure 3.20.2.1 Class Diagram*

3.20.2.2 Toggle Review Visibility - Sequence

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.2 Toggle Review Visibility - Sequence".)*

*Figure 3.20.2.2 Sequence Diagram*

##### 3.20.3 View System Statistics

3.20.3.1 View System Statistics - Class

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.3 View System Statistics - Class".)*

*Figure 3.20.3.1 Class Diagram*

3.20.3.2 View System Statistics - Sequence

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.3 View System Statistics - Sequence".)*

*Figure 3.20.3.2 Sequence Diagram*

##### 3.20.4 View AI Cost Dashboard

3.20.4.1 View AI Cost Dashboard - Class

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.4 View AI Cost Dashboard - Class".)*

*Figure 3.20.4.1 Class Diagram*

3.20.4.2 View AI Cost Dashboard - Sequence

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.4 View AI Cost Dashboard - Sequence".)*

*Figure 3.20.4.2 Sequence Diagram*

##### 3.20.5 View User Behavior Analytics

3.20.5.1 View User Behavior Analytics - Class

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.5 View User Behavior Analytics - Class".)*

*Figure 3.20.5.1 Class Diagram*

3.20.5.2 View User Behavior Analytics - Sequence

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.5 View User Behavior Analytics - Sequence".)*

*Figure 3.20.5.2 Sequence Diagram*

##### 3.20.6 View Audit Log

3.20.6.1 View Audit Log - Class

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.6 View Audit Log - Class".)*

*Figure 3.20.6.1 Class Diagram*

3.20.6.2 View Audit Log - Sequence

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.6 View Audit Log - Sequence".)*

*Figure 3.20.6.2 Sequence Diagram*

##### 3.20.7 View Revenue Analytics

3.20.7.1 View Revenue Analytics - Class

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.7 View Revenue Analytics - Class".)*

*Figure 3.20.7.1 Class Diagram*

3.20.7.2 View Revenue Analytics - Sequence

*(Editable diagram: `docs/detailed-design/3.20_Admin_Monitoring.drawio`, page "3.20.7 View Revenue Analytics - Sequence".)*

*Figure 3.20.7.2 Sequence Diagram*

#### 3.22 Candidate Profile (Hồ sơ ứng viên & Năng lực xác thực)

Class + Sequence (draw.io, khớp code): `docs/detailed-design/3.22_Candidate_Profile.drawio`. Các sequence Mermaid ở cuối mục là bản text bổ sung.

##### 3.22.1 View Candidate Profile

3.22.1.1 View Candidate Profile - Class

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.1 View Candidate Profile - Class".)*

*Figure 3.22.1.1 Class Diagram*

3.22.1.2 View Candidate Profile - Sequence

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.1 View Candidate Profile - Sequence".)*

*Figure 3.22.1.2 Sequence Diagram*

##### 3.22.2 Update Self-Declared Data

3.22.2.1 Update Self-Declared Data - Class

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.2 Update Self-Declared Data - Class".)*

*Figure 3.22.2.1 Class Diagram*

3.22.2.2 Update Self-Declared Data - Sequence

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.2 Update Self-Declared Data - Sequence".)*

*Figure 3.22.2.2 Sequence Diagram*

##### 3.22.3 Aggregate Competency Profile

3.22.3.1 Aggregate Competency Profile - Class

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.3 Aggregate Competency Profile - Class".)*

*Figure 3.22.3.1 Class Diagram*

3.22.3.2 Aggregate Competency Profile - Sequence

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.3 Aggregate Competency Profile - Sequence".)*

*Figure 3.22.3.2 Sequence Diagram*

##### 3.22.4 View Recommendations

3.22.4.1 View Recommendations - Class

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.4 View Recommendations - Class".)*

*Figure 3.22.4.1 Class Diagram*

3.22.4.2 View Recommendations - Sequence

*(Editable diagram: `docs/detailed-design/3.22_Candidate_Profile.drawio`, page "3.22.4 View Recommendations - Sequence".)*

*Figure 3.22.4.2 Sequence Diagram*



###### Sequence (Mermaid): Tự động khởi tạo & Cập nhật Hồ sơ ứng viên
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên (Frontend)
    participant Controller as candidateProfileController
    participant Service as candidateProfileService
    participant DB as MongoDB (CandidateProfile / CVDocument / User)

    Note over Candidate, DB: Lần đầu truy cập - Tự động khởi tạo
    Candidate->>Controller: GET /api/profile/me (Bearer Token)
    Controller->>Service: getOrCreateCandidateProfile(userId)
    Service->>DB: CandidateProfile.findOne({ userId })
    alt Chưa có profile
        Service->>DB: User.findById(userId)
        Service->>DB: CVDocument.findOne({ userId, isDefault: true })
        Service->>DB: CandidateProfile.create({ userId, headline, targetRole, competencies })
    end
    Service-->>Controller: profile
    Controller-->>Candidate: 200 OK { success: true, profile }

    Note over Candidate, DB: Cập nhật thông tin hồ sơ
    Candidate->>Controller: PATCH /api/profile/me (headline, targetRoles, summary)
    Controller->>Service: updateCandidateProfile(userId, updateData)
    Service->>DB: CandidateProfile.findOneAndUpdate({ userId }, updateData, { new: true })
    Service-->>Controller: updatedProfile
    Controller-->>Candidate: 200 OK { success: true, profile: updatedProfile }
```

###### Sequence (Mermaid): Tổng hợp Bằng chứng Năng lực (Competency Aggregation)
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên (Frontend)
    participant Controller as candidateProfileController
    participant Service as candidateProfileService
    participant Interview as InterviewSession
    participant Booking as Booking
    participant DB as MongoDB (CandidateProfile)

    Candidate->>Controller: GET /api/profile/me/competencies
    Controller->>Service: getProfileCompetencies(userId)
    Service->>DB: getOrCreateCandidateProfile(userId)
    Service->>Interview: find({ userId, status: "completed" }) (Bỏ qua abandoned)
    Service->>Booking: find({ menteeId: userId, status: "completed" })
    Note over Service: Tính điểm trung bình & cấp độ (1-5)<br/>Cập nhật evidenceCount và danh sách nguồn bằng chứng
    Service->>DB: profile.save() (Cập nhật isVerified = true)
    Service-->>Controller: { competencies, snapshot }
    Controller-->>Candidate: 200 OK { success: true, competencies, snapshot }
```

#### 3.23 CV Portfolio (Kho CV, Nhân bản, Validate & Xuất PDF)

Class + Sequence (draw.io, khớp code): `docs/detailed-design/3.23_CV_Portfolio.drawio`. Các sequence Mermaid ở cuối mục là bản text bổ sung.

##### 3.23.1 Manage CV Versions

3.23.1.1 Manage CV Versions - Class

*(Editable diagram: `docs/detailed-design/3.23_CV_Portfolio.drawio`, page "3.23.1 Manage CV Versions - Class".)*

*Figure 3.23.1.1 Class Diagram*

3.23.1.2 Manage CV Versions - Sequence

*(Editable diagram: `docs/detailed-design/3.23_CV_Portfolio.drawio`, page "3.23.1 Manage CV Versions - Sequence".)*

*Figure 3.23.1.2 Sequence Diagram*

##### 3.23.2 Find Best-Fit CV for JD

3.23.2.1 Find Best-Fit CV for JD - Class

*(Editable diagram: `docs/detailed-design/3.23_CV_Portfolio.drawio`, page "3.23.2 Find Best-Fit CV for JD - Class".)*

*Figure 3.23.2.1 Class Diagram*

3.23.2.2 Find Best-Fit CV for JD - Sequence

*(Editable diagram: `docs/detailed-design/3.23_CV_Portfolio.drawio`, page "3.23.2 Find Best-Fit CV for JD - Sequence".)*

*Figure 3.23.2.2 Sequence Diagram*

##### 3.23.3 Edit CV & Export PDF

3.23.3.1 Edit CV & Export PDF - Class

*(Editable diagram: `docs/detailed-design/3.23_CV_Portfolio.drawio`, page "3.23.3 Edit CV & Export PDF - Class".)*

*Figure 3.23.3.1 Class Diagram*

3.23.3.2 Edit CV & Export PDF - Sequence

*(Editable diagram: `docs/detailed-design/3.23_CV_Portfolio.drawio`, page "3.23.3 Edit CV & Export PDF - Sequence".)*

*Figure 3.23.3.2 Sequence Diagram*



###### Sequence (Mermaid): Tải lên & Validate CV (Kiểm tra định dạng & Hóa đơn)
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên (Frontend)
    participant UploadCtrl as uploadController
    participant Validator as cvValidator
    participant Service as cvDocumentService
    participant DB as MongoDB (CVDocument)

    Candidate->>UploadCtrl: POST /api/upload/cv (Multipart File)
    UploadCtrl->>Validator: validateUploadedCvBuffer(file.buffer, file.originalname)
    Note over Validator: Kiểm tra magic bytes (PNG/JPEG header) & Text hóa đơn VAT
    alt File không hợp lệ (Ảnh hoặc Hóa đơn)
        Validator-->>UploadCtrl: { isValid: false, reason: "..." }
        UploadCtrl-->>Candidate: 400 Bad Request { success: false, error: "..." }
    else File CV hợp lệ
        Validator-->>UploadCtrl: { isValid: true }
        UploadCtrl->>Service: createCVDocument({ userId, fileUrl, ... })
        Service->>DB: CVDocument.create() (Tự động isDefault nếu là CV đầu tiên)
        Service-->>UploadCtrl: cvDocument
        UploadCtrl-->>Candidate: 201 Created { success: true, cv: cvDocument }
    end
```

###### Sequence (Mermaid): Nhân bản CV & Quản lý Version
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên (Frontend)
    participant Controller as cvDocumentController
    participant Service as cvDocumentService
    participant DB as MongoDB (CVDocument)

    Candidate->>Controller: POST /api/cvs/:id/duplicate
    Controller->>Service: duplicateCV(cvId, userId)
    Service->>DB: CVDocument.findOne({ _id: cvId, userId })
    Service->>DB: CVDocument.create({ title: "[Bản sao] " + title, isDefault: false, parentCvId: cvId })
    Service-->>Controller: duplicatedCv
    Controller-->>Candidate: 201 Created { success: true, cv: duplicatedCv }
```

###### Sequence (Mermaid): Xuất PDF tiếng Việt chuẩn ATS
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên (Frontend)
    participant Controller as cvDocumentController
    participant PDFService as cvExportPdfService
    participant PDFKit as PDFKit Engine (DejaVuSans.ttf)

    Candidate->>Controller: POST /api/cvs/:id/export-pdf
    Controller->>PDFService: generateCvPdf(cvDocument)
    PDFService->>PDFKit: Khởi tạo Document & nạp font tiếng Việt DejaVuSans
    PDFService->>PDFKit: Vẽ bố cục ATS 1 cột (Header, Kinh nghiệm, Học vấn, Kỹ năng)
    PDFKit-->>PDFService: PDF Stream / Buffer
    PDFService-->>Controller: pdfBuffer
    Controller-->>Candidate: 200 OK (Content-Type: application/pdf, Content-Disposition: attachment)
```

#### 3.24 Job Posts & Applications (Tin tuyển dụng và Ứng tuyển)

Class + Sequence (draw.io, khớp code): `docs/detailed-design/3.24_Job_Posts_Applications.drawio`. Các sequence Mermaid ở cuối mục là bản text bổ sung.

##### 3.24.1 Manage Job Posts

3.24.1.1 Manage Job Posts - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.1 Manage Job Posts - Class".)*

*Figure 3.24.1.1 Class Diagram*

3.24.1.2 Manage Job Posts - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.1 Manage Job Posts - Sequence".)*

*Figure 3.24.1.2 Sequence Diagram*

##### 3.24.2 Browse Public Job Posts

3.24.2.1 Browse Public Job Posts - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.2 Browse Public Job Posts - Class".)*

*Figure 3.24.2.1 Class Diagram*

3.24.2.2 Browse Public Job Posts - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.2 Browse Public Job Posts - Sequence".)*

*Figure 3.24.2.2 Sequence Diagram*

##### 3.24.3 Report & Hide Job Post

3.24.3.1 Report & Hide Job Post - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.3 Report & Hide Job Post - Class".)*

*Figure 3.24.3.1 Class Diagram*

3.24.3.2 Report & Hide Job Post - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.3 Report & Hide Job Post - Sequence".)*

*Figure 3.24.3.2 Sequence Diagram*

##### 3.24.4 Apply & Withdraw Application

3.24.4.1 Apply & Withdraw Application - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.4 Apply & Withdraw Application - Class".)*

*Figure 3.24.4.1 Class Diagram*

3.24.4.2 Apply & Withdraw Application - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.4 Apply & Withdraw Application - Sequence".)*

*Figure 3.24.4.2 Sequence Diagram*

##### 3.24.5 Review Applications

3.24.5.1 Review Applications - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.5 Review Applications - Class".)*

*Figure 3.24.5.1 Class Diagram*

3.24.5.2 Review Applications - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.5 Review Applications - Sequence".)*

*Figure 3.24.5.2 Sequence Diagram*

##### 3.24.6 View Competency Gap for Job

3.24.6.1 View Competency Gap for Job - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.6 View Competency Gap for Job - Class".)*

*Figure 3.24.6.1 Class Diagram*

3.24.6.2 View Competency Gap for Job - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.6 View Competency Gap for Job - Sequence".)*

*Figure 3.24.6.2 Sequence Diagram*

##### 3.24.7 Hide Reported Job Post

3.24.7.1 Hide Reported Job Post - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.7 Hide Reported Job Post - Class".)*

*Figure 3.24.7.1 Class Diagram*

3.24.7.2 Hide Reported Job Post - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.7 Hide Reported Job Post - Sequence".)*

*Figure 3.24.7.2 Sequence Diagram*

##### 3.24.8 Withdraw Application

3.24.8.1 Withdraw Application - Class

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.8 Withdraw Application - Class".)*

*Figure 3.24.8.1 Class Diagram*

3.24.8.2 Withdraw Application - Sequence

*(Editable diagram: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`, page "3.24.8 Withdraw Application - Sequence".)*

*Figure 3.24.8.2 Sequence Diagram*



> DOC-02. Sequence khớp code nhánh `main` ngày 24/11/2026: `routes/company.js`, `routes/jobs.js`, `services/jobPostsService.js`, `services/publicJobsService.js`, `services/recentJobsService.js`, `services/jobPostModerationService.js`, `services/moderationQueueService.js`, `jobs/bookingStaleSweepJob.js`. Bản draw.io khớp code: `docs/detailed-design/3.24_Job_Posts_Applications.drawio`.

State machine `JobPost.status`: `draft → published → closed`; `published ⇄ hidden` (Platform Moderator); `published | hidden → closed` (Company Moderator đóng, hoặc quá `closesAt`). Tin `hidden` và `closed` không hiện ở API công khai.

###### Sequence (Mermaid): Company Moderator soạn, đăng, sửa và đóng tin (JB-01, JB-02, JB-15)
```mermaid
sequenceDiagram
    autonumber
    actor HR as Company Moderator
    participant FE as /company/jobs (CompanyJobs)
    participant MW as authJwt + requireCompanyModerator + companyModeratorAuditLog
    participant Ctrl as CompanyJobsController
    participant Svc as jobPostsService
    participant DB as MongoDB (JobPost, CompanyRubric)

    HR->>FE: Điền form (tiêu đề, roleCategory, cấp độ, mô tả, năng lực, kỹ năng, rubric, closesAt)
    FE->>MW: POST /api/company/jobs
    MW->>Ctrl: req.companyId = công ty của người gọi
    Ctrl->>Svc: createCompanyJob(companyId, userId, body)
    Note over Svc: Joi validate, roleCategory theo config/roleCategories.json,<br/>năng lực theo config/competencies.json, closesAt ở tương lai
    opt Có rubricId
        Svc->>DB: CompanyRubric.findOne({ _id, companyId })
        Note over Svc: assertRubricAttachable: cùng công ty, status approved, cùng roleCategory với job
    end
    Svc->>DB: JobPost.create({ ...input, companyId, status: "draft" })
    Svc-->>FE: 201 { success, job }

    HR->>FE: Bấm "Đăng tin"
    FE->>Ctrl: PATCH /api/company/jobs/:id/status { status: "published" }
    Ctrl->>Svc: changeCompanyJobStatus(companyId, userId, id, body)
    Note over Svc: assertPublishable: mô tả ≥ 50 ký tự, ≥ 1 năng lực,<br/>kiểm lại rubric (có thể đã bị lưu trữ)
    Svc->>DB: findOneAndUpdate({ _id, companyId, status: "draft" }, { status: "published", publishedAt })
    alt Không cập nhật được (đổi trạng thái song song)
        Svc-->>FE: 409 "Tin tuyển dụng vừa đổi trạng thái"
    else Thành công
        Svc-->>FE: 200 { success, job }
    end

    HR->>FE: Sửa tin đang đăng
    FE->>Ctrl: PATCH /api/company/jobs/:id
    Ctrl->>Svc: updateCompanyJob(...)
    Note over Svc: Tin hidden hoặc closed → 409,<br/>đổi rubricId/roleCategory → kiểm lại rubric
    Svc->>DB: findOneAndUpdate({ _id, companyId, status, updatedAt }, { $set })
    Svc-->>FE: 200 { success, job }

    HR->>FE: Bấm "Đóng tin"
    FE->>Ctrl: PATCH /api/company/jobs/:id/status { status: "closed" }
    Svc->>DB: findOneAndUpdate({ status ∈ [published, hidden] }, { status: "closed", closedReason: "company" })
    Svc-->>FE: 200 { success, job }

    Note over DB: bookingStaleSweepJob (20 phút) → closeExpiredJobPosts():<br/>updateMany({ status ∈ [published, hidden], closesAt ≤ now }, { status: "closed", closedReason: "expired" })
```

###### Sequence (Mermaid): Ứng viên xem tin công khai và job xem gần đây (JB-03, JB-20)
```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng viên (hoặc khách)
    participant FE as /jobs (Jobs), /jobs/:id (JobDetail)
    participant R as jobsRouter (/api/jobs)
    participant Pub as publicJobsService
    participant Rec as recentJobsService
    participant DB as MongoDB (JobPost, Company, CandidateProfile)

    C->>FE: Mở danh sách job (lọc vị trí, công ty, cấp độ)
    FE->>R: GET /api/jobs?roleCategory&company&level&page
    R->>Pub: listPublicJobs(query)
    Pub->>DB: Company.find({ status: "suspended" }) → loại công ty bị khóa
    Pub->>DB: JobPost.find(openJobFilter: status "published", closesAt null hoặc > now)
    Pub-->>FE: 200 { success, jobs, pagination }

    C->>FE: Mở chi tiết job
    FE->>R: GET /api/jobs/:id (optionalAuth)
    R->>Pub: getPublicJob(id)
    alt Job không mở (draft, hidden, closed, quá hạn, công ty bị khóa)
        Pub-->>FE: 404
    else Job đang mở
        opt Có token ứng viên
            R->>Rec: recordJobView(userId, jobId)
            Note over Rec: Chỉ ghi khi user role customer
            Rec->>DB: CandidateProfile.recentJobViews: $pull job cũ (upsert), rồi $push lên đầu, $slice 5
            Note over R: Lỗi ghi lượt xem chỉ log warn, không làm hỏng trang
        end
        R-->>FE: 200 { success, job }
    end

    C->>FE: Màn cài đặt phỏng vấn AI (thẻ "job bạn quan tâm")
    FE->>R: GET /api/jobs/recent (authJwt, role customer)
    R->>Rec: listRecentJobs(userId)
    Rec->>DB: Chỉ job còn mở, công ty không bị khóa, có câu doanh nghiệp hợp lệ
    R-->>FE: 200 { success, jobs }
```

###### Sequence (Mermaid): Báo cáo tin tuyển dụng và Platform Moderator ẩn tin (JB-04, JB-17)
```mermaid
sequenceDiagram
    autonumber
    actor U as Người dùng đã đăng nhập
    actor Mod as Platform Moderator
    participant RepAPI as POST /api/reports
    participant JMS as jobPostModerationService
    participant ModAPI as /api/moderator (queue, jobs)
    participant MQS as moderationQueueService
    participant DB as MongoDB (Report, ModerationItem, JobPost)
    participant N as deliverNotification

    U->>RepAPI: { targetType: "job_post", targetId, reason, description }
    RepAPI->>JMS: createJobPostReport(userId, body)
    Note over JMS: reason thuộc JOB_POST_REPORT_REASONS, mô tả ≥ 10 ký tự,<br/>job phải đang mở (findPublicJob),<br/>Company Mod không báo cáo tin công ty mình,<br/>mỗi người 1 báo cáo đang chờ cho mỗi tin (409)
    JMS->>DB: Report.create(...)
    JMS->>DB: ModerationItem.create({ type: "job_post_report", priority: high nếu fraud/discriminatory })
    Note over JMS: Tạo item lỗi → xóa Report vừa tạo (không để báo cáo mồ côi)
    JMS-->>U: 201 { reportId, moderationItemId }

    Mod->>ModAPI: GET /api/moderator/queue?type=job_post_report (màn /moderator/job-reports)
    Mod->>ModAPI: PATCH /api/moderator/queue/:id/resolve { action: "hide_job" | "dismiss", note }
    ModAPI->>MQS: resolveItem → resolveJobItem(item, action, note)
    alt action = hide_job
        MQS->>JMS: setJobVisibility(jobId, { hidden: true, reason: note }, exceptItemId)
        Note over MQS: Tin đã bị ẩn trước đó → vẫn đóng item, tin đã đóng → 409, moderator dùng dismiss
        JMS->>DB: findOneAndUpdate({ status: "published" }, { status: "hidden", hiddenAt, hiddenBy, hiddenReason })
        JMS->>DB: resolveOpenJobReports: đóng các item + Report đang mở khác của tin
        JMS->>N: Người báo cáo của các báo cáo đó: "feedback"
        JMS->>N: Company Moderator của công ty: "job_post_hidden"
    end
    MQS->>DB: ModerationItem này → resolved / dismissed (cập nhật có điều kiện, xử lý trùng → 409)
    MQS->>JMS: closeJobReport(reportId) → Report resolved / dismissed
    JMS->>N: Người báo cáo: "feedback" (báo cáo đã xử lý)
    MQS-->>Mod: 200 { success, item }

    Mod->>ModAPI: PATCH /api/moderator/jobs/:id/visibility { hidden: false }
    ModAPI->>JMS: setJobVisibility(jobId, { hidden: false })
    Note over JMS: Chỉ bỏ ẩn khi chưa quá closesAt, quá hạn → 409
    JMS->>DB: { status: "hidden" } → "published"
    JMS->>N: Company Moderator: "system" (tin hiển thị lại)
```

###### Sequence (Mermaid): Ứng viên nộp đơn và rút đơn (JB-08)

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

###### Sequence (Mermaid): Company Moderator xem và xử lý đơn (JB-09)
```mermaid
sequenceDiagram
    autonumber
    actor HR as Company Moderator
    participant R as companyRouter (authJwt + requireCompanyModerator + companyModeratorAuditLog)
    participant A as applicationsService
    participant DB as MongoDB (Application)
    participant N as deliverNotification

    HR->>R: GET /api/company/applications?status&jobPostId&page
    R->>A: listCompanyApplications(req.companyId, query)
    A->>DB: find({ companyId, "consent.given": true, ... }) + đếm theo trạng thái
    Note over A: Đơn đã rút chỉ trả candidateName + "Đã rút" (không CV, không email, không chỉ số)
    A-->>HR: 200 { applications, pagination, counts }

    HR->>R: GET /api/company/applications/:id
    R->>A: getCompanyApplication(companyId, userId, id)
    alt Đơn của công ty khác hoặc không có consent
        A-->>HR: 404
    else Đơn submitted
        A->>DB: findOneAndUpdate({ status: "submitted" }, { status: "viewed", viewedAt }, push history)
        A->>N: Ứng viên: "application_status_changed" (đã xem hồ sơ)
        A-->>HR: 200 { application: snapshot (hồ sơ, CV, chỉ số JB-19), consent, history }
    end

    HR->>R: PATCH /api/company/applications/:id/status { status: shortlisted | rejected, note }
    R->>A: changeCompanyApplicationStatus(...)
    Note over A: Trạng thái khác viewed / shortlisted / rejected → 400.<br/>Đơn đã shortlisted / rejected / withdrawn → 409
    A->>DB: findOneAndUpdate({ status ∈ [submitted, viewed] }, { status, decidedAt }, push history)
    Note over A,DB: Ứng viên rút đơn cùng lúc → chỉ một bên thắng, bên kia 409
    A->>N: Ứng viên: "application_status_changed" (vào danh sách chọn / chưa phù hợp + ghi chú)
    A-->>HR: 200 { application }
    Note over R: companyModeratorAuditLog ghi SecurityLog cho request PATCH
```

#### 3.25 Partner Companies (Quản lý Công ty & Lời mời HR)

Class + Sequence (draw.io, khớp code): `docs/detailed-design/3.25_Partner_Companies.drawio`. Các sequence Mermaid ở cuối mục là bản text bổ sung.

##### 3.25.1 Create Company & Invite Moderator

3.25.1.1 Create Company & Invite Moderator - Class

*(Editable diagram: `docs/detailed-design/3.25_Partner_Companies.drawio`, page "3.25.1 Create Company & Invite Moderator - Class".)*

*Figure 3.25.1.1 Class Diagram*

3.25.1.2 Create Company & Invite Moderator - Sequence

*(Editable diagram: `docs/detailed-design/3.25_Partner_Companies.drawio`, page "3.25.1 Create Company & Invite Moderator - Sequence".)*

*Figure 3.25.1.2 Sequence Diagram*

##### 3.25.2 Suspend or Reactivate Company

3.25.2.1 Suspend or Reactivate Company - Class

*(Editable diagram: `docs/detailed-design/3.25_Partner_Companies.drawio`, page "3.25.2 Suspend or Reactivate Company - Class".)*

*Figure 3.25.2.1 Class Diagram*

3.25.2.2 Suspend or Reactivate Company - Sequence

*(Editable diagram: `docs/detailed-design/3.25_Partner_Companies.drawio`, page "3.25.2 Suspend or Reactivate Company - Sequence".)*

*Figure 3.25.2.2 Sequence Diagram*



###### Sequence (Mermaid): Admin tạo Công ty & Gửi Lời mời Company Moderator
```mermaid
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Admin)
    participant CompanyCtrl as adminCompanyController
    participant InviteCtrl as companyInviteController
    participant Mail as emailService
    participant DB as MongoDB (Company / CompanyInvite)

    Admin->>CompanyCtrl: POST /api/admin/companies (name, taxCode, industry)
    CompanyCtrl->>DB: Company.create({ name, taxCode, industry, status: "active" })
    CompanyCtrl-->>Admin: 201 Created { success: true, company }

    Admin->>InviteCtrl: POST /api/admin/companies/:id/invites (email)
    InviteCtrl->>DB: Kiểm tra email chưa có role customer/mentor (Quyết định 14)
    InviteCtrl->>DB: CompanyInvite.create({ email, companyId, tokenHash, expiresAt: +7 days })
    InviteCtrl->>Mail: sendCompanyInviteEmail(email, inviteUrl)
    InviteCtrl-->>Admin: 201 Created { success: true, message: "Đã gửi lời mời" }
```

###### Sequence (Mermaid): HR nhận Lời mời & Truy cập Phân quyền Cách ly
```mermaid
sequenceDiagram
    autonumber
    actor HR as Đại diện Doanh nghiệp (HR)
    participant InviteCtrl as companyInviteController
    participant Middleware as requireCompanyModerator
    participant CompanyRouter as /api/company/*
    participant DB as MongoDB (User / CompanyInvite / Company)

    HR->>InviteCtrl: GET /api/company-invites/verify/:token
    InviteCtrl-->>HR: { invite, terms { version, title, points } }
    HR->>InviteCtrl: POST /api/company-invites/accept (token, name, password, acceptRubricTerms, termsVersion)
    InviteCtrl->>DB: CompanyInvite.findOne({ tokenHash, status: "pending" }) + kiểm expiresAt
    Note over InviteCtrl: acceptRubricTerms !== true → 400<br/>termsVersion khác bản hiện tại → 409 (CO-02)
    InviteCtrl->>DB: findOneAndUpdate({ _id, status: "pending" } → accepted, rubricTermsAcceptedAt, rubricTermsVersion)
    InviteCtrl->>DB: User.create({ email, name, role: "company_moderator", companyId })
    InviteCtrl->>DB: Company.rubricSharingConsent (chỉ ghi lần đồng ý đầu tiên)
    InviteCtrl-->>HR: 201 Created { success: true, user, token }

    HR->>CompanyRouter: GET /api/company/questions (Bearer Token)
    CompanyRouter->>Middleware: requireCompanyModerator(req, res, next)
    Middleware->>DB: User.findById(userId) & Company.findById(companyId)
    Note over Middleware: Kiểm tra company status === "active"<br/>Gán req.companyId = user.companyId
    Middleware-->>CompanyRouter: next() (Cách ly dữ liệu, chặn 403 nếu truy cập chéo)
    CompanyRouter-->>HR: 200 OK { questions: [...] }
```

#### 3.26 Company Evaluation & Rubrics (Ngân hàng câu hỏi & Duyệt Rubric)

Class + Sequence (draw.io, khớp code): `docs/detailed-design/3.26_Company_Evaluation.drawio`. Các sequence Mermaid ở cuối mục là bản text bổ sung.

##### 3.26.1 Review AI-Generated Question

3.26.1.1 Review AI-Generated Question - Class

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.1 Review AI-Generated Question - Class".)*

*Figure 3.26.1.1 Class Diagram*

3.26.1.2 Review AI-Generated Question - Sequence

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.1 Review AI-Generated Question - Sequence".)*

*Figure 3.26.1.2 Sequence Diagram*

##### 3.26.2 Build Company Rubric

3.26.2.1 Build Company Rubric - Class

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.2 Build Company Rubric - Class".)*

*Figure 3.26.2.1 Class Diagram*

3.26.2.2 Build Company Rubric - Sequence

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.2 Build Company Rubric - Sequence".)*

*Figure 3.26.2.2 Sequence Diagram*

##### 3.26.3 Approve or Return Company Rubric

3.26.3.1 Approve or Return Company Rubric - Class

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.3 Approve or Return Company Rubric - Class".)*

*Figure 3.26.3.1 Class Diagram*

3.26.3.2 Approve or Return Company Rubric - Sequence

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.3 Approve or Return Company Rubric - Sequence".)*

*Figure 3.26.3.2 Sequence Diagram*

##### 3.26.4 Generate or Upload Company Questions

3.26.4.1 Generate or Upload Company Questions - Class

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.4 Generate or Upload Company Questions - Class".)*

*Figure 3.26.4.1 Class Diagram*

3.26.4.2 Generate or Upload Company Questions - Sequence

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.4 Generate or Upload Company Questions - Sequence".)*

*Figure 3.26.4.2 Sequence Diagram*

##### 3.26.5 Batch Approve / Reject Company Questions

3.26.5.1 Batch Approve / Reject Company Questions - Class

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.5 Batch Approve / Reject Company Questions - Class".)*

*Figure 3.26.5.1 Class Diagram*

3.26.5.2 Batch Approve / Reject Company Questions - Sequence

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.5 Batch Approve / Reject Company Questions - Sequence".)*

*Figure 3.26.5.2 Sequence Diagram*

##### 3.26.6 Review Company Question

3.26.6.1 Review Company Question - Class

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.6 Review Company Question - Class".)*

*Figure 3.26.6.1 Class Diagram*

3.26.6.2 Review Company Question - Sequence

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.6 Review Company Question - Sequence".)*

*Figure 3.26.6.2 Sequence Diagram*

##### 3.26.7 AI Review Company Rubric

3.26.7.1 AI Review Company Rubric - Class

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.7 AI Review Company Rubric - Class".)*

*Figure 3.26.7.1 Class Diagram*

3.26.7.2 AI Review Company Rubric - Sequence

*(Editable diagram: `docs/detailed-design/3.26_Company_Evaluation.drawio`, page "3.26.7 AI Review Company Rubric - Sequence".)*

*Figure 3.26.7.2 Sequence Diagram*



###### Sequence (Mermaid): Soạn Rubric, Kiểm tra 100% trọng số & Duyệt Platform Mod
```mermaid
sequenceDiagram
    autonumber
    actor HR as Company Moderator
    actor Mod as Platform Moderator
    participant RubricCtrl as companyWorkspaceController
    participant ModCtrl as moderatorRubricController
    participant DB as MongoDB (CompanyRubric)

    HR->>RubricCtrl: POST /api/company/rubrics (roleCategory, criteria)
    Note over RubricCtrl: Kiểm tra sum(weights) === 100%
    RubricCtrl->>DB: CompanyRubric.create({ companyId, criteria, status: "draft" })
    RubricCtrl-->>HR: 201 Created { rubric }

    HR->>RubricCtrl: POST /api/company/rubrics/:id/submit
    RubricCtrl->>DB: CompanyRubric.findByIdAndUpdate(id, { status: "pending_review" })
    RubricCtrl-->>HR: 200 OK { message: "Đã gửi duyệt rubric" }

    Mod->>ModCtrl: GET /api/moderator/rubrics?status=pending_review
    ModCtrl->>DB: CompanyRubric.find({ status: "pending_review" }).populate("companyId")
    ModCtrl-->>Mod: 200 OK { rubrics: [...] }

    Mod->>ModCtrl: POST /api/moderator/rubrics/:id/approve (moderatorNotes)
    ModCtrl->>DB: Lưu version cũ cùng roleCategory -> "archived"
    ModCtrl->>DB: Cập nhật rubric hiện tại -> "approved" (Đảm bảo mỗi roleCategory chỉ 1 bản approved)
    ModCtrl-->>Mod: 200 OK { success: true, message: "Đã phê duyệt rubric" }
```

#### 3.27 AI Quality Loop

##### 3.27.1 Aggregate Review Feedback

3.27.1.1 Aggregate Review Feedback - Class

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.1 Aggregate Review Feedback - Class".)*

*Figure 3.27.1.1 Class Diagram*

3.27.1.2 Aggregate Review Feedback - Sequence

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.1 Aggregate Review Feedback - Sequence".)*

*Figure 3.27.1.2 Sequence Diagram*

##### 3.27.2 Approve or Reject AI Improvement

3.27.2.1 Approve or Reject AI Improvement - Class

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.2 Approve or Reject AI Improvement - Class".)*

*Figure 3.27.2.1 Class Diagram*

3.27.2.2 Approve or Reject AI Improvement - Sequence

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.2 Approve or Reject AI Improvement - Sequence".)*

*Figure 3.27.2.2 Sequence Diagram*

##### 3.27.3 View Quality Dashboard

3.27.3.1 View Quality Dashboard - Class

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.3 View Quality Dashboard - Class".)*

*Figure 3.27.3.1 Class Diagram*

3.27.3.2 View Quality Dashboard - Sequence

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.3 View Quality Dashboard - Sequence".)*

*Figure 3.27.3.2 Sequence Diagram*

##### 3.27.4 Backtest AI Improvement Proposal

3.27.4.1 Backtest AI Improvement Proposal - Class

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.4 Backtest AI Improvement Proposal - Class".)*

*Figure 3.27.4.1 Class Diagram*

3.27.4.2 Backtest AI Improvement Proposal - Sequence

*(Editable diagram: `docs/detailed-design/3.27_AI_Quality_Loop.drawio`, page "3.27.4 Backtest AI Improvement Proposal - Sequence".)*

*Figure 3.27.4.2 Sequence Diagram*

#### 3.28 Learning Path (Lộ trình luyện phỏng vấn với Mentor)

Class + Sequence (draw.io, khớp code): `docs/detailed-design/3.28_Learning_Path.drawio`. Các sequence Mermaid ở cuối mục là bản text bổ sung.

##### 3.28.1 Propose & Accept Learning Path

3.28.1.1 Propose & Accept Learning Path - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.1 Propose & Accept Learning Path - Class".)*

*Figure 3.28.1.1 Class Diagram*

3.28.1.2 Propose & Accept Learning Path - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.1 Propose & Accept Learning Path - Sequence".)*

*Figure 3.28.1.2 Sequence Diagram*

##### 3.28.2 Pay Learning Path by Bank Transfer

3.28.2.1 Pay Learning Path by Bank Transfer - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.2 Pay Learning Path by Bank Transfer - Class".)*

*Figure 3.28.2.1 Class Diagram*

3.28.2.2 Pay Learning Path by Bank Transfer - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.2 Pay Learning Path by Bank Transfer - Sequence".)*

*Figure 3.28.2.2 Sequence Diagram*

##### 3.28.3 Schedule Session & Record Outcome

3.28.3.1 Schedule Session & Record Outcome - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.3 Schedule Session & Record Outcome - Class".)*

*Figure 3.28.3.1 Class Diagram*

3.28.3.2 Schedule Session & Record Outcome - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.3 Schedule Session & Record Outcome - Sequence".)*

*Figure 3.28.3.2 Sequence Diagram*

##### 3.28.4 Cancel or Miss Learning Path Session

3.28.4.1 Cancel or Miss Learning Path Session - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.4 Cancel or Miss Learning Path Session - Class".)*

*Figure 3.28.4.1 Class Diagram*

3.28.4.2 Cancel or Miss Learning Path Session - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.4 Cancel or Miss Learning Path Session - Sequence".)*

*Figure 3.28.4.2 Sequence Diagram*

##### 3.28.5 Cancel Learning Path by Admin

3.28.5.1 Cancel Learning Path by Admin - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.5 Cancel Learning Path by Admin - Class".)*

*Figure 3.28.5.1 Class Diagram*

3.28.5.2 Cancel Learning Path by Admin - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.5 Cancel Learning Path by Admin - Sequence".)*

*Figure 3.28.5.2 Sequence Diagram*

##### 3.28.6 Accept or Request Revision of Learning Path

3.28.6.1 Accept or Request Revision of Learning Path - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.6 Accept or Request Revision of Learning Path - Class".)*

*Figure 3.28.6.1 Class Diagram*

3.28.6.2 Accept or Request Revision of Learning Path - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.6 Accept or Request Revision of Learning Path - Sequence".)*

*Figure 3.28.6.2 Sequence Diagram*

##### 3.28.7 Schedule Learning Path Session

3.28.7.1 Schedule Learning Path Session - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.7 Schedule Learning Path Session - Class".)*

*Figure 3.28.7.1 Class Diagram*

3.28.7.2 Schedule Learning Path Session - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.7 Schedule Learning Path Session - Sequence".)*

*Figure 3.28.7.2 Sequence Diagram*

##### 3.28.8 Confirm Learning Path Transfer by Admin

3.28.8.1 Confirm Learning Path Transfer by Admin - Class

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.8 Confirm Learning Path Transfer by Admin - Class".)*

*Figure 3.28.8.1 Class Diagram*

3.28.8.2 Confirm Learning Path Transfer by Admin - Sequence

*(Editable diagram: `docs/detailed-design/3.28_Learning_Path.drawio`, page "3.28.8 Confirm Learning Path Transfer by Admin - Sequence".)*

*Figure 3.28.8.2 Sequence Diagram*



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

###### Sequence (Mermaid): Mentor soạn và gửi lộ trình, ứng viên chấp nhận hoặc yêu cầu sửa (LP-07, LP-08, LP-09)
```mermaid
sequenceDiagram
    autonumber
    actor M as Mentor
    actor C as Ứng viên
    participant R as learningPathsRouter (/api/learning-paths, authJwt + requestActor)
    participant S as learningPathsService
    participant DB as MongoDB (LearningPath, LearningPathSession, MentorshipRequest, Booking)
    participant N as deliverNotification

    M->>R: POST / { mentorshipRequestId, goal, totalAmount, sessions[] }
    R->>S: createLearningPathDraft(actor, body)
    Note over S: Chỉ Mentor đã duyệt, yêu cầu phải chọn đúng mentor này, status selected | assessing,<br/>≤ 12 buổi, shrmKeys hợp lệ theo LP-01
    S->>DB: LearningPath.create({ status: "draft" }) — unique theo mentorshipRequestId (trùng → 409)
    S->>DB: LearningPathSession.insertMany(sessions, attempt 1, status planned)
    S-->>M: 201 { learningPath }

    M->>R: POST /:id/propose
    R->>S: proposeLearningPath(actor, id)
    Note over S: status draft | revision_requested, ≥ 1 buổi, 10.000đ ≤ T,<br/>buổi đánh giá 0đ đã completed (thiếu → 400)
    S->>S: rate = resolveBookingPlatformFeeRate(mentor)
    S->>S: shares = splitLearningPathShares(T, n)
    S->>DB: LearningPathSession.bulkWrite(shareAmount từng buổi gốc)
    S->>DB: findOneAndUpdate({ status, version }, { status: "proposed", platformFeeRate: rate }, gửi lại thì version + 1)
    S->>DB: MentorshipRequest.status → "path_proposed"
    S->>N: Ứng viên: "learning_path_proposed"
    S-->>M: 200 { learningPath }

    C->>R: GET /:id (xem lộ trình, giá, buổi, phần tiền)
    alt Ứng viên chấp nhận
        C->>R: POST /:id/accept { version }
        R->>S: acceptLearningPath(actor, id, body)
        Note over S: version khác bản đang xem → 409 (mentor vừa gửi bản mới)
        S->>DB: findOneAndUpdate({ status: "proposed", version }, { status: "pending_payment", acceptedAt })
        S->>N: Mentor: "learning_path_accepted"
        S-->>C: 200 { learningPath }
    else Ứng viên yêu cầu sửa
        C->>R: POST /:id/request-revision { note }
        R->>S: requestLearningPathRevision(actor, id, body)
        S->>DB: findOneAndUpdate({ status: "proposed", version }, { status: "revision_requested", revisionNote })
        S->>N: Mentor: "learning_path_revision_requested"
        S-->>C: 200 { learningPath }
        Note over M,S: Mentor sửa (PATCH /:id) rồi gửi lại (POST /:id/propose) → chia tiền lại, version + 1
    end
```

###### Sequence (Mermaid): Thanh toán trọn gói bằng chuyển khoản, SePay hoặc admin xác nhận (LP-10, LP-11)
```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng viên
    actor A as Admin
    participant R as learningPathsRouter
    participant P as learningPathPaymentService
    participant Bank as Ngân hàng + SePay
    participant W as sepayWebhookService
    participant DB as MongoDB (LearningPath, Payment, SepayWebhookEvent)
    participant N as deliverNotification

    C->>R: POST /:id/checkout
    R->>P: checkoutLearningPath(actor, id)
    Note over P: Chỉ khi pending_payment, Payment pending còn hạn cùng mã → trả lại giao dịch cũ
    P->>DB: LearningPath.updateOne({ paymentRef cũ }, { paymentRef: generatePiOrderRef() }) — giành mã, bấm 2 lần không sinh 2 mã
    P->>DB: recordTransferPending(Payment { type: "learning_path", amount: T, providerRef: PI…, paymentExpiresAt })
    P-->>C: 200 { learningPath, payment (mã PI…, số tiền, hạn) }
    C->>R: PATCH /:id/submit-transfer (bấm "Đã chuyển khoản")
    R->>P: submitLearningPathTransfer → recordTransferSubmitted (providerResponse.submittedAt)

    C->>Bank: Chuyển khoản nội dung chứa PI…
    Bank->>W: POST /api/payments/webhook/sepay (Authorization: Apikey)
    W->>W: receivedAt = now, verifySepayAuthorization
    W->>DB: SepayWebhookEvent: sepayId đã processed → trả idempotent
    W->>W: parsePiOrderFromText(content) → findPendingTargets(orderRef)
    W->>P: findPendingLearningPathTargets(orderRef) (bỏ giao dịch hết hạn, mã cũ)
    alt Không có mã, sai tiền hoặc nhiều đơn khớp
        W->>DB: SepayWebhookEvent.status = "unmatched"
    else Khớp 1 đơn, đúng tiền
        W->>P: confirmLearningPathTransfer(pathId, { force, forceNote, amount })
        P->>DB: Transaction: Payment → "success" (recordAdminTransferSuccess) + LearningPath "pending_payment" → "active", paidAt
        P->>N: Ứng viên + Mentor: "learning_path_paid"
        W->>DB: SepayWebhookEvent "processed" + receivedAt, processedAt, processingMs (QA-04)
    end
    W-->>Bank: 200 { success }
    C->>R: GET /api/payments/transfer-status?orderRef=PI… (poll) → "paid", redirectTo /learning-paths/:id

    Note over A,P: Đối soát tay (LP-11): GET /api/admin/payments/learning-path-transfers
    A->>P: PATCH /api/admin/payments/:id/confirm-learning-path-transfer { force, forceNote, amount }
    Note over P: Không force: ứng viên phải đã báo "Đã chuyển khoản",<br/>force + lý do ≥ 3 ký tự: nhận cả giao dịch đã hết hạn (tiền đến muộn),<br/>amount khác T → 400
    P->>P: confirmLearningPathTransfer(...) — cùng hàm, idempotent (đã active thì không báo lần 2)
```

###### Sequence (Mermaid): Đặt lịch buổi, hoàn thành, ghi kết quả và thu nhập mentor (LP-12, LP-13, LP-14)
```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng viên
    actor M as Mentor
    participant R as learningPathsRouter
    participant SS as learningPathSessionsService
    participant B as bookingsService
    participant E as mentorEarningsService
    participant DB as MongoDB (LearningPathSession, Booking, Mentor)
    participant N as deliverNotification

    C->>R: POST /:id/sessions/:sid/schedule { date, timeSlot, durationMinutes }
    R->>SS: scheduleLearningPathSession(actor, id, sid, body)
    Note over SS: checkSessionSchedulable: lộ trình active, buổi là buổi đang mở<br/>(buổi trước đã passed), giờ tương lai, slot mentor mở và trống,<br/>findCandidateBookingConflict (ứng viên không trùng giờ)
    SS->>DB: LearningPathSession: planned → scheduled, gắn bookingId (cập nhật có điều kiện)
    SS->>DB: Booking.create({ learningPathId, learningPathSessionId, status: "confirmed", ...learningPathBookingMoney(shareAmount, platformFeeRate) })
    Note over SS: paymentStatus "paid", paymentMethod "learning_path", platformFee ghi sẵn,<br/>tạo Booking lỗi → trả buổi về planned
    SS->>N: Mentor: "booking_confirmed"
    SS-->>C: 201 { learningPath, booking }

    M->>B: PATCH /api/bookings/:id/complete (sau buổi học)
    B->>DB: Booking.status = "completed", completedAt
    B->>E: tryCreditMentorForCompletedBooking(bookingId)
    E->>DB: Booking.mentorEarningsCreditedAt, earningsClearAt, earningsNetAmount = totalAmount − platformFee
    E->>DB: Mentor.finance.clearingBalance += net (buổi học lại 0đ → net 0)
    Note over E: earningsClearanceJob chuyển clearingBalance → availableBalance khi đủ ngày giữ tiền

    M->>R: PATCH /:id/sessions/:sid/outcome { outcome, feedback, scores[] }
    R->>SS: recordLearningPathSessionOutcome(actor, id, sid, body)
    Note over SS: lộ trình active, buổi scheduled, Booking của buổi completed
    SS->>SS: suggestOutcome(scores, shrmKeys) (gợi ý, mentor quyết định)
    SS->>DB: LearningPathSession: scheduled → done, outcome, feedback
    SS->>SS: resolveOutcomeNextStep(session, outcome, sessions)
    alt passed và mọi buổi đã passed
        SS->>DB: LearningPath: active → completed
    else passed
        Note over SS: Mở buổi tiếp theo để đặt lịch
    else not_passed, attempt 1
        SS->>DB: Tạo buổi học lại attempt 2, shareAmount 0, planned (đặt lịch được ngay)
    else not_passed, attempt ≥ 2
        Note over SS,M: Mentor đề xuất buổi bổ sung có phí:<br/>POST /:id/sessions/:sid/supplementary → buổi mới pending_payment
    end
    SS->>N: Ứng viên: "learning_path_session_result"
    SS-->>M: 200 { learningPath, nextStep, suggestedOutcome }
```

###### Sequence (Mermaid): Hủy hoặc vắng buổi lộ trình, chặn luồng hoàn tiền theo buổi (LP-22)
```mermaid
sequenceDiagram
    autonumber
    actor U as Ứng viên / Mentor / Admin
    participant B as bookingsService
    participant G as isLearningPathOrAssessmentBooking
    participant DB as MongoDB (Booking, LearningPathSession)
    participant N as Thông báo

    U->>B: DELETE /api/bookings/:id (ứng viên hủy) · PATCH /api/bookings/mentor/:id/cancel (mentor hủy) · POST /api/bookings/:id/report-no-show (báo vắng)
    B->>G: Booking có learningPathId, hoặc sessionType "assessment", hoặc paymentMethod "learning_path"?
    alt Booking thường
        B->>B: Luồng cũ: hoàn tiền theo % / rebook credit / đổi mentor
    else Booking lộ trình hoặc buổi đánh giá 0đ
        B->>DB: closeLearningPathOrAssessmentBooking: findOneAndUpdate({ status ∉ cancelled, completed, no_show },<br/>{ status: cancelled | no_show, cancelledBy, cancelRefundAmountVnd: 0, cancelRefundPercent: 0 })
        Note over B: Không hoàn tiền, không sinh rebook credit (tiền đã thu trọn gói,<br/>hoàn tiền chỉ qua hủy cả lộ trình, LP-15)
        opt Booking của một buổi lộ trình
            B->>DB: LearningPathSession: scheduled → planned, bookingId = null (đặt lại đúng buổi đó)
        end
        Note over B: Buổi 0đ: cancelledBy dùng để tính lượt theo quyết định 13 (LP-06)
        B->>N: "booking_cancelled" cho ứng viên và mentor (nêu rõ không hoàn tiền theo buổi)
    end
    U->>B: PATCH /api/bookings/:id/mentor-cancel-resolution (chọn đổi mentor / hoàn tiền)
    B->>G: Booking lộ trình hoặc buổi 0đ → 400 "đặt lại buổi trên trang lộ trình"
```

###### Sequence (Mermaid): Admin hủy lộ trình đang học và hoàn phần chưa học (LP-15)
```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant R as adminRouter (/api/admin)
    participant X as learningPathCancelService
    participant DB as MongoDB (LearningPath, LearningPathSession, Booking, Payment)
    participant N as deliverNotification

    A->>R: GET /learning-paths/:id/cancel-preview
    R->>X: previewLearningPathCancel(id) → computeLearningPathCancel(id)
    Note over X: Chỉ lộ trình active. Buổi đã học = buổi done hoặc booking completed.<br/>refundAmount = T − tổng shareAmount buổi gốc (attempt 1) đã học
    X-->>A: 200 { preview: { totalAmount, learnedSessions, learnedShare, refundAmount, openBookings, hasPayment } }

    A->>R: POST /learning-paths/:id/cancel { reason (≥ 5 ký tự) }
    R->>X: cancelLearningPathByAdmin(id, { adminUserId, reason })
    X->>DB: LearningPath findOneAndUpdate({ status: "active" }, { status: "cancelled", cancelledAt, cancelReason })
    Note over X: Không cập nhật được (thao tác song song) → 409, không hoàn trùng
    X->>DB: Booking đang mở của buổi chưa học → cancelled (cancelledBy system, không hoàn theo buổi)
    X->>DB: LearningPathSession chưa học → cancelled
    X->>DB: Payment { status: "success" } → refund_pending (nếu refundAmount > 0), refundAmount, learnedShare
    X->>N: Ứng viên + Mentor: "learning_path_cancelled"
    X-->>A: 200 { learningPath, refundAmount, payment }

    A->>A: Chuyển khoản hoàn tiền cho ứng viên
    A->>R: PATCH /payments/:id/confirm-learning-path-refund { transferRef }
    R->>X: confirmLearningPathRefund(paymentId, { adminUserId, transferRef })
    X->>DB: Payment { status: "refund_pending" } → refunded (hoàn hết) | partial_refund
    X->>N: Ứng viên: "learning_path_cancelled" (đã chuyển khoản hoàn)
    X-->>A: 200 { payment }
```

#### 3.29 Company Interview Practice (Luyện quy trình phỏng vấn trực tiếp với doanh nghiệp)

Class + Sequence (draw.io, khớp code): `docs/detailed-design/3.29_Company_Practice.drawio`. Các sequence Mermaid ở cuối mục là bản text bổ sung.

##### 3.29.1 Configure Practice Program

3.29.1.1 Configure Practice Program - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.1 Configure Practice Program - Class".)*

*Figure 3.29.1.1 Class Diagram*

3.29.1.2 Configure Practice Program - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.1 Configure Practice Program - Sequence".)*

*Figure 3.29.1.2 Sequence Diagram*

##### 3.29.2 Start Practice Package

3.29.2.1 Start Practice Package - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.2 Start Practice Package - Class".)*

*Figure 3.29.2.1 Class Diagram*

3.29.2.2 Start Practice Package - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.2 Start Practice Package - Sequence".)*

*Figure 3.29.2.2 Sequence Diagram*

##### 3.29.3 Pay Practice Package by Bank Transfer

3.29.3.1 Pay Practice Package by Bank Transfer - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.3 Pay Practice Package by Bank Transfer - Class".)*

*Figure 3.29.3.1 Class Diagram*

3.29.3.2 Pay Practice Package by Bank Transfer - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.3 Pay Practice Package by Bank Transfer - Sequence".)*

*Figure 3.29.3.2 Sequence Diagram*

##### 3.29.4 Schedule Practice Round

3.29.4.1 Schedule Practice Round - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.4 Schedule Practice Round - Class".)*

*Figure 3.29.4.1 Class Diagram*

3.29.4.2 Schedule Practice Round - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.4 Schedule Practice Round - Sequence".)*

*Figure 3.29.4.2 Sequence Diagram*

##### 3.29.5 Join Practice Meeting & Guest Link

3.29.5.1 Join Practice Meeting & Guest Link - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.5 Join Practice Meeting & Guest Link - Class".)*

*Figure 3.29.5.1 Class Diagram*

3.29.5.2 Join Practice Meeting & Guest Link - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.5 Join Practice Meeting & Guest Link - Sequence".)*

*Figure 3.29.5.2 Sequence Diagram*

##### 3.29.6 Record Round Outcome

3.29.6.1 Record Round Outcome - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.6 Record Round Outcome - Class".)*

*Figure 3.29.6.1 Class Diagram*

3.29.6.2 Record Round Outcome - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.6 Record Round Outcome - Sequence".)*

*Figure 3.29.6.2 Sequence Diagram*

##### 3.29.7 Cancel Practice Package & Refund

3.29.7.1 Cancel Practice Package & Refund - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.7 Cancel Practice Package & Refund - Class".)*

*Figure 3.29.7.1 Class Diagram*

3.29.7.2 Cancel Practice Package & Refund - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.7 Cancel Practice Package & Refund - Sequence".)*

*Figure 3.29.7.2 Sequence Diagram*

##### 3.29.8 Manage Company Practice Finance & Payout

3.29.8.1 Manage Company Practice Finance & Payout - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.8 Manage Company Practice Finance & Payout - Class".)*

*Figure 3.29.8.1 Class Diagram*

3.29.8.2 Manage Company Practice Finance & Payout - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.8 Manage Company Practice Finance & Payout - Sequence".)*

*Figure 3.29.8.2 Sequence Diagram*

##### 3.29.9 Confirm Practice Transfer by Admin

3.29.9.1 Confirm Practice Transfer by Admin - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.9 Confirm Practice Transfer by Admin - Class".)*

*Figure 3.29.9.1 Class Diagram*

3.29.9.2 Confirm Practice Transfer by Admin - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.9 Confirm Practice Transfer by Admin - Sequence".)*

*Figure 3.29.9.2 Sequence Diagram*

##### 3.29.10 Join Practice Meeting

3.29.10.1 Join Practice Meeting - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.10 Join Practice Meeting - Class".)*

*Figure 3.29.10.1 Class Diagram*

3.29.10.2 Join Practice Meeting - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.10 Join Practice Meeting - Sequence".)*

*Figure 3.29.10.2 Sequence Diagram*

##### 3.29.11 Cancel Unpaid Practice Package

3.29.11.1 Cancel Unpaid Practice Package - Class

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.11 Cancel Unpaid Practice Package - Class".)*

*Figure 3.29.11.1 Class Diagram*

3.29.11.2 Cancel Unpaid Practice Package - Sequence

*(Editable diagram: `docs/detailed-design/3.29_Company_Practice.drawio`, page "3.29.11 Cancel Unpaid Practice Package - Sequence".)*

*Figure 3.29.11.2 Sequence Diagram*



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

###### Sequence (Mermaid): Company Moderator khai báo quy trình, giá và lịch (CM-05, CP-04)
```mermaid
sequenceDiagram
    autonumber
    actor H as Company Moderator
    participant R as companyRouter (/api/company, authJwt + requireCompanyModerator)
    participant S as companyPracticeCompanyService
    participant DB as MongoDB (JobPost, CompanyRubric)

    H->>R: GET /jobs/:id/practice-program
    R->>S: getPracticeProgram(companyId, jobId)
    S->>DB: JobPost.findOne({ _id, companyId }) — job công ty khác → 404
    S-->>H: 200 { program: enabled, price, rounds[], availableSlots, recurringSchedule, blockedDates, canEnable }

    H->>R: PUT /jobs/:id/practice-program { enabled, price, rounds[], lịch }
    R->>S: savePracticeProgram(companyId, userId, jobId, body)
    Note over S: Joi: ≤ 10 vòng, thời lượng 15–240 phút, giá số nguyên,<br/>ngày dd/mm/yyyy, giờ HH:mm, bỏ trùng, vòng đánh số theo thứ tự gửi
    alt enabled = true
        Note over S: bắt buộc price > 0, ≥ 1 vòng, đã khai báo lịch,<br/>job draft | published (closed / hidden → 400, Q7, Q20)
    end
    S->>DB: CompanyRubric.find(rubricId) — chỉ approved, cùng công ty, cùng roleCategory
    S->>DB: JobPost.findOneAndUpdate({ _id, companyId }, { practiceProgram })
    S-->>H: 200 { program }

    opt Chép từ job khác (Q1)
        H->>R: POST /jobs/:id/practice-program/copy { fromJobId }
        R->>S: copyPracticeProgram(...) — bản chép luôn enabled = false
        S-->>H: 200 { program }
    end
    Note over H,DB: Công ty suspended bị middleware chặn 403. Gói đã bán giữ roundsSnapshot, không đổi khi sửa quy trình.
```

###### Sequence (Mermaid): Ứng viên xem quy trình và mua gói (C-11, CP-05)
```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng viên
    participant J as jobsRouter (/api/jobs)
    participant P as publicJobsService
    participant S as companyPracticeService
    participant DB as MongoDB (JobPost, Company, CVDocument, CompanyPractice, CompanyPracticeRound)
    participant N as companyPracticeNotify

    C->>J: GET /:id
    J->>P: getPublicJob(id) — chỉ job published, chưa quá hạn, công ty không bị khoá
    P-->>C: 200 { job.practice: { enabled, price, roundCount, rounds[] } } (không trả lịch, rubric)

    C->>J: POST /:id/practice { cvId, consent: true } (authJwt + requireRole customer)
    J->>S: purchaseCompanyPractice(userId, jobId, body)
    Note over S: consent !== true → 400, job không mở → 404,<br/>chưa bán gói (tắt / giá 0 / không vòng) → 400, CV người khác → 404, CV không hợp lệ → 400
    S->>DB: CompanyPractice.exists({ candidateId, jobPostId, status ∈ pending_payment | active }) → 409
    S->>S: planLearningPathMoney(T, n, Company.practiceFeeRate)
    S->>DB: transaction: CompanyPractice.create(pending_payment, roundsSnapshot, consent)<br/>+ CompanyPracticeRound.insertMany(locked, shareAmount, platformFee)
    Note over DB: index candidate_job_open_unique chặn 2 request cùng lúc (E11000 → 409)
    S->>N: Company Moderator: "company_practice_purchased"
    S-->>C: 201 { practice }
```

###### Sequence (Mermaid): Thanh toán trọn gói bằng chuyển khoản, SePay hoặc Admin xác nhận (C-11, A-06, CP-06)
```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng viên
    actor A as Admin
    participant R as companyPracticesRouter (/api/company-practices)
    participant S as companyPracticePaymentService
    participant W as sepayWebhookService
    participant DB as MongoDB (CompanyPractice, CompanyPracticeRound, Payment)
    participant N as companyPracticeNotify

    C->>R: POST /:id/checkout
    R->>S: checkoutCompanyPractice(userId, id)
    alt Đã có giao dịch còn hạn
        S-->>C: 200 { payment } (đúng mã PI cũ, không gia hạn)
    else Chưa có / đã hết hạn 15 phút
        S->>DB: CompanyPractice.updateOne({ paymentRef: cũ }, { paymentRef: generatePiOrderRef() }) (compare-and-set)
        S->>DB: Payment type company_practice pending (recordTransferPending / mở lại bản ghi cũ)
        S-->>C: 200 { practice, payment { orderRef, amount, paymentExpiresAt } }
    end
    opt Ứng viên báo đã chuyển
        C->>R: PATCH /:id/submit-transfer
    end

    alt SePay tự khớp
        W->>W: findPendingTargets(mã PI) → findPendingCompanyPracticeTargets (đúng tiền, còn hạn, gói còn pending)
        W->>S: confirmCompanyPracticeTransfer(practiceId, { force, amount })
    else Admin đối soát tay
        A->>S: PATCH /api/admin/payments/:id/confirm-company-practice-transfer { amount, force?, forceNote? }
        Note over S: chưa báo chuyển và không force → 400, mã đã hết hạn → chỉ force + lý do
    end
    S->>DB: transaction: Payment → success, CompanyPractice pending_payment → active, paidAt,<br/>vòng 1 locked → open
    S->>N: Ứng viên + Company Moderator: "company_practice_paid"
    Note over C,DB: Gói chưa trả: ứng viên bỏ gói POST /:id/cancel → cancelled, giao dịch CK huỷ, nhả index Q14.
```

###### Sequence (Mermaid): Đặt lịch vòng, vào phòng và link khách (C-11, CP-07)
```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng viên
    actor H as Company Moderator
    actor G as Người phỏng vấn nội bộ (khách)
    participant R as Routers (/api/company-practices, /api/company)
    participant S as companyPracticeRoundsService
    participant K as bookingConflictService
    participant J as jaasService
    participant DB as MongoDB (CompanyPractice, CompanyPracticeRound, JobPost, Booking)

    C->>R: GET /:id/rounds/:rid/slots?days=
    R->>S: listRoundSlots — lịch công ty (utils/availability, chưa khai báo → không giờ nào mở),<br/>bỏ giờ đã có người đặt và giờ < 60 phút nữa
    C->>R: POST /:id/rounds/:rid/schedule { date, timeSlot }
    R->>S: scheduleRound
    Note over S: gói active, vòng locked → 409 (vòng trước chưa có kết quả, Q8),<br/>giờ ngoài lịch / quá gần → 400
    S->>K: findCandidateBookingConflict(userId, slot, excludeRoundId) — xét Booking và vòng khác
    S->>DB: findOneAndUpdate({ status: open }, { status: scheduled, date, timeSlot })<br/>index slot_scheduled_unique {jobPostId, date, timeSlot} → 409 khi ứng viên khác vừa đặt
    S-->>C: 200 { round } (Company Moderator nhận "company_practice_round_scheduled")

    H->>R: POST /api/company/practices/:id/rounds/:rid/guest-link
    R->>S: issueGuestLink — token ngẫu nhiên, lưu sha256, hết hạn = giờ kết thúc + 2 giờ, tạo lại ghi đè hash
    S-->>H: 200 { url /practice-meeting/guest?token=..., expiresAt }

    par Vào phòng (15 phút trước giờ bắt đầu → 60 phút sau giờ kết thúc)
        C->>R: GET /:id/rounds/:rid/meeting
        R->>J: buildJaasMeetingLaunch("practice-<roundId>", moderator: false)
    and
        H->>R: GET /api/company/practices/:id/rounds/:rid/meeting
        R->>J: buildJaasMeetingLaunch(..., moderator: true) (vai company, Q19)
    and
        G->>R: GET /api/company-practices/guest-meeting?token=&name= (công khai, rate limit)
        R->>S: guestRoundMeeting — hash khớp, chưa hết hạn, vòng scheduled, sai / tạo lại / hết hạn → 403
        S->>J: buildJaasMeetingLaunch(..., moderator: true)
    end
    J-->>R: JWT claim room = ProInterview-practice-<roundId> (SEC-01: không còn room "*")
    Note over S,DB: bookingReminderJob → runPracticeRoundReminders: nhắc ~1 giờ trước, reminderSentAt chống nhắc trùng
```

###### Sequence (Mermaid): Ghi kết quả vòng, vắng mặt, ghi có công ty, gắn cờ Q17 (CM-06, CP-08)
```mermaid
sequenceDiagram
    autonumber
    actor H as Company Moderator
    participant R as companyRouter (/api/company/practices)
    participant S as companyPracticeOutcomeService
    participant E as companyPracticeEarningsService
    participant P as competencyProfileService
    participant DB as MongoDB (CompanyPracticeRound, CompanyPractice, Company, CompanyRubric)
    participant N as companyPracticeNotify
    participant JOB as bookingStaleSweepJob

    H->>R: PATCH /:id/rounds/:rid/outcome { outcome, interviewerName, feedback, rubricScores[] }
    R->>S: recordRoundOutcome(companyId, userId, ...)
    Note over S: gói của công ty (khác → 404), vòng scheduled và đã tới giờ bắt đầu (khác → 409),<br/>nhận xét ≥ 10 ký tự, vòng có rubric phải chấm đủ tiêu chí 0–5 (chụp tên, shrmKey, trọng số)
    S->>DB: findOneAndUpdate({ status: scheduled }, { status: done, outcome, ... })
    S->>E: tryCreditCompanyForRound(roundId)
    E->>DB: transaction: đánh dấu companyEarningsCreditedAt (modifiedCount = 1)<br/>+ Company.finance.clearingBalance += share − fee (modifiedCount = 1, không thì hoàn tác)
    S->>DB: vòng kế locked → open, hết vòng → CompanyPractice completed
    S->>P: scheduleCompetencyRecompute(candidateId) — nguồn company_practice, level null (Q10)
    S->>N: Ứng viên: "company_practice_round_result"

    alt Công ty vắng (Q13)
        H->>R: POST /:id/rounds/:rid/no-show { party: company }
        R->>S: reopenRoundAsCompanyNoShow — scheduled → open, xoá giờ và link khách, companyNoShowCount + 1, không ghi có
    else Ứng viên vắng (sau giờ bắt đầu)
        H->>R: POST /:id/rounds/:rid/no-show { party: candidate }
        R->>S: done + not_passed, noShowBy candidate → ghi có công ty, mở vòng kế
    end

    JOB->>S: flagStalePracticeRounds() mỗi 20 phút
    S->>DB: vòng scheduled quá 48 giờ sau giờ kết thúc → staleFlaggedAt (có điều kiện, một lần)
    S->>N: Company Moderator + Admin: "company_practice_round_flagged"
```

###### Sequence (Mermaid): Rút tiền công ty, Admin huỷ gói / hoàn tiền, xử lý Q17 và Q20 (CM-06, A-06, CP-09a, CP-09b)
```mermaid
sequenceDiagram
    autonumber
    actor H as Company Moderator
    actor A as Admin
    participant JOB as earningsClearanceJob
    participant E as companyPracticeEarningsService
    participant PO as companyPayoutService / payoutService
    participant AD as companyPracticeAdminService
    participant DB as MongoDB (Company, CompanyPracticeRound, PayoutRequest, CompanyPractice, Payment)
    participant N as companyPracticeNotify

    JOB->>E: releaseEligibleCompanyEarnings() mỗi giờ
    E->>DB: vòng earningsClearAt ≤ now (3 ngày): claim earningsClearedAt rồi<br/>clearingBalance → availableBalance

    H->>PO: PUT /api/company/practice-finance/payout-account, POST /payouts { amount ≥ 100.000 }
    PO->>DB: transaction: availableBalance −amount, pendingBalance +amount, PayoutRequest { companyId } pending
    PO->>N: Admin: "company_practice_payout"
    A->>PO: PATCH /api/admin/payouts/:id/approve → mark-paid { transferRef } | reject { reason }
    PO->>DB: transitionPayout nhánh công ty: pendingBalance −amount (từ chối: trả lại availableBalance)
    PO->>N: Company Moderator: đã chi / bị từ chối

    A->>AD: POST /api/admin/company-practices/:id/cancel { reason }
    AD->>DB: gói → cancelled, vòng chưa xong → cancelled,<br/>Payment.refundAmount += T − share vòng done − đã hoàn, status refund_pending
    A->>AD: POST /api/admin/company-practices/:id/rounds/:rid/resolve { action, reason } (vòng đang gắn cờ)
    alt action = reopen (Q17 phương án 1)
        AD->>DB: reopenRoundAsCompanyNoShow — vòng về open, không hoàn, công ty không nhận thêm
    else action = cancel_round (Q17 phương án 2)
        AD->>DB: vòng cancelled, Payment.refundAmount += shareAmount, vòng kế open
    end
    A->>AD: PATCH /api/admin/companies/:id/status { suspended } (Q20)
    AD->>DB: huỷ mọi gói pending_payment | active của công ty, hoàn như huỷ gói
    A->>AD: PATCH /api/admin/payments/:id/confirm-company-practice-refund { transferRef }
    AD->>DB: Payment refund_pending → refunded | partial_refund
    AD->>N: Ứng viên + Company Moderator: "company_practice_cancelled"
```

#### 3.30 Mentor Booking

##### 3.30.1 Book Mentor

3.30.1.1 Book Mentor - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.1 Book Mentor - Class".)*

*Figure 3.30.1.1 Class Diagram*

3.30.1.2 Book Mentor - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.1 Book Mentor - Sequence".)*

*Figure 3.30.1.2 Sequence Diagram*

##### 3.30.2 Submit Bank Transfer for Booking

3.30.2.1 Submit Bank Transfer for Booking - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.2 Submit Bank Transfer for Booking - Class".)*

*Figure 3.30.2.1 Class Diagram*

3.30.2.2 Submit Bank Transfer for Booking - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.2 Submit Bank Transfer for Booking - Sequence".)*

*Figure 3.30.2.2 Sequence Diagram*

##### 3.30.3 View My Bookings

3.30.3.1 View My Bookings - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.3 View My Bookings - Class".)*

*Figure 3.30.3.1 Class Diagram*

3.30.3.2 View My Bookings - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.3 View My Bookings - Sequence".)*

*Figure 3.30.3.2 Sequence Diagram*

##### 3.30.4 Reschedule Booking

3.30.4.1 Reschedule Booking - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.4 Reschedule Booking - Class".)*

*Figure 3.30.4.1 Class Diagram*

3.30.4.2 Reschedule Booking - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.4 Reschedule Booking - Sequence".)*

*Figure 3.30.4.2 Sequence Diagram*

##### 3.30.5 Cancel Booking

3.30.5.1 Cancel Booking - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.5 Cancel Booking - Class".)*

*Figure 3.30.5.1 Class Diagram*

3.30.5.2 Cancel Booking - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.5 Cancel Booking - Sequence".)*

*Figure 3.30.5.2 Sequence Diagram*

##### 3.30.6 Confirm Booking by Mentor

3.30.6.1 Confirm Booking by Mentor - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.6 Confirm Booking by Mentor - Class".)*

*Figure 3.30.6.1 Class Diagram*

3.30.6.2 Confirm Booking by Mentor - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.6 Confirm Booking by Mentor - Sequence".)*

*Figure 3.30.6.2 Sequence Diagram*

##### 3.30.7 Complete Booking & Save Notes

3.30.7.1 Complete Booking & Save Notes - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.7 Complete Booking & Save Notes - Class".)*

*Figure 3.30.7.1 Class Diagram*

3.30.7.2 Complete Booking & Save Notes - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.7 Complete Booking & Save Notes - Sequence".)*

*Figure 3.30.7.2 Sequence Diagram*

##### 3.30.8 Cancel Booking by Mentor & Resolve Refund

3.30.8.1 Cancel Booking by Mentor & Resolve Refund - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.8 Cancel Booking by Mentor & Resolve Refund - Class".)*

*Figure 3.30.8.1 Class Diagram*

3.30.8.2 Cancel Booking by Mentor & Resolve Refund - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.8 Cancel Booking by Mentor & Resolve Refund - Sequence".)*

*Figure 3.30.8.2 Sequence Diagram*

##### 3.30.9 Sweep Stale Bookings

3.30.9.1 Sweep Stale Bookings - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.9 Sweep Stale Bookings - Class".)*

*Figure 3.30.9.1 Class Diagram*

3.30.9.2 Sweep Stale Bookings - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.9 Sweep Stale Bookings - Sequence".)*

*Figure 3.30.9.2 Sequence Diagram*

##### 3.30.10 Send Booking Reminders

3.30.10.1 Send Booking Reminders - Class

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.10 Send Booking Reminders - Class".)*

*Figure 3.30.10.1 Class Diagram*

3.30.10.2 Send Booking Reminders - Sequence

*(Editable diagram: `docs/detailed-design/3.30_Mentor_Booking.drawio`, page "3.30.10 Send Booking Reminders - Sequence".)*

*Figure 3.30.10.2 Sequence Diagram*

