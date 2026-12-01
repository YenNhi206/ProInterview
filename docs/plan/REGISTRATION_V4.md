# Đơn đăng ký đề tài V4 (bản Markdown cho agent)

> Đơn V4, GVHD duyệt ngày 30/11/2026 (task CP-17). Đây là **phạm vi chính thức** từ ngày này; `REGISTRATION_V3.md` giữ làm bản cũ để đối chiếu.
> V4 = V3 + chức năng Company Interview Practice (quyết định CP-01, xem `SPEC_COMPANY_PRACTICE.md`). 39 chức năng của V3 giữ nguyên số và thứ tự; thêm 4 chức năng ở cuối nhóm actor: **C-11, A-06, CM-05, CM-06**. Tổng 43 chức năng + 6 NFR. Dòng có **[V4]** là nội dung mới.
> Mã REQ nằm trong `REQUIREMENTS.md`. Khi có bản `.docx` V4 đã duyệt, chép lại nguyên văn từ bản đó.

**Tên đề tài:** ProInterview - AI-Powered Interview Coaching & Mentor Platform (GFA26SE160)

## Context

Candidates, especially recent graduates, often enter real interviews with very few opportunities for quality feedback and practice. Platforms like Pramp or Interviewing.io offer peer mock interviews, but feedback quality is inconsistent and not readily available for the Vietnamese market; mass-market courses (Udemy) are one-sided and not personalized; and one-on-one mentoring is often based on personal connections, sold session by session, without a clear learning path or transparent scheduling, payment and evaluation. In addition, each company evaluates candidates for the same position by its own criteria, which generic practice tools cannot reflect. No platform in Vietnam connects AI practice, structured mentoring and real employers' evaluation criteria on one standardized competency framework.

## Proposed Solutions

A unified web platform that connects interview practice, personalized mentoring, CV preparation and real job opportunities into one end-to-end journey, built around a single Candidate Profile. Five core components:

- **AI Avatar Interview Module**: simulates a real interview and adjusts follow-up questions based on the candidate's CV, the target job and previous answers.
- **Personalized Mentorship Program**: verified mentors assess the candidate in a free first session, then build a personalized learning path session by session toward the target job. After each session the mentor gives feedback; sessions that are not passed are retaught before moving on.
- **Multi-CV Portfolio & JD Best-Fit Engine**: stores multiple tailored CV versions, analyzes a target job description to recommend the best-fit CV, highlights skill and experience gaps and suggests improvements.
- **Video Course Library**: courses created by the platform's mentors to help candidates close gaps found during mock interviews, mentoring or CV analysis.
- **Enterprise Collaboration & Job Posts**: HR representatives of partner companies act as Company Moderators: they review AI-generated interview questions or upload their own questions for each job post, define company-specific scoring rubrics and publish job posts. Approved company questions are included in candidates' AI interviews, and companies see applicants' rubric-based results once the candidate applies and consents. **[V4]** Companies can also publish the full interview process of a job post; candidates pay to practice every round live with the company's own interviewers in an online meeting room and receive round-by-round feedback.

Key differentiator: performance is measured against the SHRM and DDI competency frameworks, enriched by company-specific criteria from real employers. Two-tier Human-in-the-loop: platform moderators review AI-generated content, company questions must be approved by both the company moderator and a platform moderator, and their review decisions, together with approved company rubrics shared with the company's consent, are fed back to continuously improve AI question generation and scoring. The Candidate Profile records all verified results (AI interviews, mentor assessments, learning progress) and connects them to real job posts.

## Functional requirements

### 1. Candidate (Job seeker, practices with partner companies)

1. Register & Login: Sign up / log in via email or Google OAuth
2. Manage Candidate Profile: Manage personal information, target roles and multiple CVs; view verified competency results recorded by the system
3. Practice AI Interview: Answer questions from an AI avatar, get scored against the SHRM/DDI framework; company-provided questions are also scored against that company's rubric
4. JD Best-Fit Matcher & CV Editor: Match CVs to a job description, view gaps, refine the CV with AI suggestions and export as PDF
5. Browse Job Posts & Apply: View job posts from partner companies, see personal gaps against each post, answer the company's questions in AI interviews (suggested from recently viewed posts), view personal results with each company and apply with a CV
6. Request Mentorship: Choose a mentor and a target job post, send the profile for a free assessment session
7. Follow Learning Path: Review and pay for the mentor's learning path, attend sessions, view feedback and track progress
8. Enroll in Courses: Purchase and watch video courses created by mentors
9. Track Progress & Recommendations: View interview history, progress dashboard and suggested mentors, courses and job posts
10. Rate, Review & Report: Rate the mentor, flag a mentor, inappropriate content or inaccurate AI results
11. **[V4]** Practice Company Interview Process: Buy a company's interview practice package for a job post, schedule and attend each round live with the company's interviewers, and view the result and feedback of every round

### 2. Mentor

1. Manage Availability: Set available time slots and session pricing
2. Assess Candidate: Handle mentorship requests and evaluate the candidate in a free assessment session
3. Build Learning Path: Create a personalized session-by-session plan based on the candidate's profile and target job post
4. Session Feedback & Retake: Give feedback after each session, mark it passed or not passed, and reteach sessions not passed
5. Create & Manage Courses: Create and edit video course content
6. View Earnings: Track income, submit payout requests

### 3. Admin

1. Manage Users & Mentors: Approve new mentors, suspend/reactivate accounts
2. Manage Partner Companies: Create partner companies and invite their Company Moderators
3. Moderate Reviews & Reports: Hide/show reviews, handle abuse reports
4. Reconcile Payments & Refunds: Confirm bank transfers (auto via webhook, manual when the gateway fails), handle refunds, disputes and mentor payouts
5. Monitor Platform Finance: Track revenue from learning paths, courses and subscription plans
6. **[V4]** Manage Company Practice Payments: Confirm practice package payments, cancel packages with refunds, approve company payouts and track company practice revenue

### 4. Platform Moderator (Internal Quality Auditor)

1. Review Question Bank: Inspect, edit, approve or deprecate AI-generated questions; give second-level approval to company questions approved by Company Moderators
2. Approve Company Rubrics: Validate company-specific criteria against the SHRM/DDI framework before use
3. Review Queue: Process flagged or inaccurate AI questions and evaluation results
4. Approve AI Improvements: Approve improvements to AI question generation and scoring derived from review feedback
5. Approve Courses & Job Posts: Final approval of AI-prescreened courses; hide reported job posts
6. Quality Dashboard: Monitor AI quality indicators and moderator review results

### 5. Company Moderator (HR representative of a partner company, runs paid interview practice)

1. Review Interview Questions: Approve, edit or reject AI-generated questions, or upload questions for each job post; approved questions are sent to Platform Moderators for second-level review
2. Build Company Rubric: Define company-specific scoring criteria for approved questions
3. Manage Job Posts: Publish and close job posts with required competencies
4. Review Applications: View applicants' CV, verified profile and results on the company's questions (questions answered, score per rubric criterion), visible only after the candidate applies and consents; shortlist or reject
5. **[V4]** Define Interview Process: Describe every interview round of a job post, set the package price and open practice time slots
6. **[V4]** Conduct Practice Rounds & Earnings: Run live practice rounds with internal interviewers, record the result, rubric scores and feedback of each round, track company earnings and request payouts

### 6. AI System

1. Generate Interview Questions: Generate questions grounded in the SHRM/DDI framework, personalized from CV and job post
2. Evaluate Answers: Score all answers against the SHRM/DDI framework, and company-provided questions also against that company's rubric, with supporting evidence
3. Multi-modal Behavioral Analysis: Analyze voice, eye contact, head stability and facial expression in real time
4. AI Avatar Pipeline: Text-to-speech and lip-sync video for the virtual interviewer
5. CV Validation & CV-JD Matching: Verify uploaded files are CVs, extract skills and score CV-to-JD fit
6. Learning from Reviews: Use moderator review decisions and approved company rubrics (anonymized, with the company's consent) to improve question generation and scoring
7. Profile Aggregation & Recommendations: Update the candidate's competency profile and suggest mentors, courses and job posts
8. Course Pre-screening & Cost Monitoring: Pre-screen submitted courses before moderator approval; track AI cost and alert on anomalies

## Non-functional requirements

1. CV/JD analysis returns a result in ≤ 60 seconds
2. Personalized avatar video generation ≤ 130 seconds; cached videos return almost instantly
3. Bank transfers are auto-reconciled within seconds of the transaction
4. Support at least 100 concurrent users (MVP target)
5. No user facial video is stored; only behavioral analysis metrics are kept
6. Candidate data is shared with a company only when the candidate applies and gives consent. **[V4]** Buying a practice package shares only the candidate's name, email and chosen CV with that company, with the candidate's consent

## Theory and practice (3.2a)

RESTful API, JWT authentication, role-based access control (RBAC), NoSQL database design, LLM prompt engineering and human-in-the-loop AI evaluation, text-to-speech and lip-sync API integration, computer vision for behavioral analysis, NLP for CV/JD matching, webhook-based payment reconciliation, caching, Web Audio/Web Speech API.

## Products

- Web Application: unified platform serving Candidate, Mentor, Admin, Platform Moderator and Company Moderator portals with RBAC.
- Backend API System: RESTful API covering authentication, profile, mentorship, job posts and applications, **[V4]** company interview practice, payment and notification services.
- AI Services Module: question generation, answer evaluation, behavioral analysis and CV-JD matching.
- AI Avatar Pipeline: text-to-speech and lip-sync integration for the AI mock-interview avatar.

## Proposed Tasks (3.2c)

- Task package 1: Deploy Candidate features (profile, AI interview, CV/JD, job posts and applications, **[V4]** company interview practice, courses, dashboard)
- Task package 2: Deploy Personalized Mentorship Program (mentor assessment, learning path, session feedback, payment and payout)
- Task package 3: Deploy Admin, Platform Moderator and Company Moderator features (administration, payment reconciliation, question and rubric review, job posts, application review, **[V4]** interview process, practice rounds and company payouts)
- Task package 4: Deploy AI module (question generation, evaluation, learning from reviews, behavioral analysis, avatar pipeline, recommendations)

## Other comments

Most of the backend and the main frontend flows were already built before this capstone registration; the capstone will focus on the Personalized Mentorship Program, the Candidate Profile and job post connection, enterprise collaboration, and completing the remaining items.

**[V4]** Version 4 (30/11/2026) adds Company Interview Practice (4 new functions: C-11, A-06, CM-05, CM-06); the 39 functions of version 3 are unchanged.
