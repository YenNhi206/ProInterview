/**
 * Dữ liệu để mọi trang của Platform Moderator, Company Moderator (FPT) và ứng viên không trống khi test.
 * Chạy sau `seedStagingDemo()` (cần công ty, mentor, ứng viên, buổi phỏng vấn của nó); `seedMeetingTest` gọi sẵn.
 * Chạy lại được: tìm theo tiêu đề / nội dung / email trước khi tạo.
 *
 * Platform Moderator (`moderator@dev.local`):
 *   - Khóa học chờ duyệt (`pending_review`) và đã xuất bản
 *   - Câu ngân hàng chung chờ duyệt (`pending_review`, orgId null)
 *   - Câu doanh nghiệp chờ duyệt tầng hai (`pending_platform_review`) và đã từ chối
 *   - Rubric chờ duyệt (FPT Backend, VNG Data) — bên cạnh 3 rubric đã duyệt của seed staging
 *   - Hàng đợi: báo cáo câu hỏi + báo cáo chấm điểm (ứng viên tự báo cáo), báo cáo tin tuyển dụng
 *   - Đề xuất cải tiến AI (miner gom 5 lượt chấm lại của seed staging)
 * Company Moderator (`hr.fpt@prointerview.vn`): câu nháp AI, câu chờ nền tảng duyệt, câu bị từ chối,
 *   rubric nháp + chờ duyệt, đơn ứng tuyển (mới nộp, đã xem, vào vòng sau).
 * Ứng viên: `candidate.demo` có 2 khóa (1 đang học 40%, 1 đã xong), `candidate.mentee` có 1 khóa vừa mua.
 */
import { User } from "../models/User.js";
import { Mentor } from "../models/Mentor.js";
import { Company } from "../models/Company.js";
import { JobPost } from "../models/JobPost.js";
import { CompanyRubric } from "../models/CompanyRubric.js";
import { QuestionBank, hashQuestionText } from "../models/QuestionBank.js";
import { Course } from "../models/Course.js";
import { Enrollment } from "../models/Enrollment.js";
import { Payment } from "../models/Payment.js";
import { CVDocument } from "../models/CVDocument.js";
import { Application } from "../models/Application.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { Report } from "../models/Report.js";
import { applyToJob } from "../services/applicationsService.js";
import { createJobPostReport } from "../services/jobPostModerationService.js";
import { createReport } from "../services/reportsService.js";
import { mineImprovementProposals } from "../services/aiImprovementMinerService.js";

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000);

const VIDEOS = [
  "https://res.cloudinary.com/dee4bvivu/video/upload/v1774340828/MQ1vid_hngp8o.mp4",
  "https://res.cloudinary.com/dee4bvivu/video/upload/v1774340832/MQ2vid_xaioj6.mp4",
  "https://res.cloudinary.com/dee4bvivu/video/upload/v1774340829/MQ3vid_h7t02k.mp4",
];

const LEVEL_TEXT = {
  0: "Không thể hiện tiêu chí này",
  1: "Có nhắc tới nhưng không có ví dụ",
  2: "Có ví dụ nhưng chung chung, thiếu hành động hoặc kết quả",
  3: "Ví dụ cụ thể, rõ phần việc của bản thân và kết quả",
  4: "Như mức 3, kết quả đo được và có rút ra bài học",
  5: "Như mức 4, cách làm được nhóm áp dụng lại",
};

// ── Khóa học + ghi danh ───────────────────────────────────────────────────────

function lesson(title, i, minutes, isFree = false, description = "") {
  return { title, type: "video", videoUrl: VIDEOS[i % VIDEOS.length], durationMinutes: minutes, description, order: i + 1, isFree };
}

const COURSE_SEEDS = [
  {
    mentorEmail: "mentor.tu@prointerview.vn",
    status: "published",
    title: "Chinh phục phỏng vấn Frontend React (STAR + Live coding)",
    shortDescription: "Ôn React, TypeScript và cách kể dự án theo STAR cho vòng kỹ thuật và hành vi.",
    description: "Khóa dành cho lập trình viên Frontend 1–4 năm kinh nghiệm chuẩn bị phỏng vấn công ty sản phẩm. Gồm câu hỏi React thường gặp, live coding và cách trả lời câu hỏi hành vi theo STAR.",
    level: "intermediate",
    topics: ["Technical", "Behavioral"],
    tags: ["React", "TypeScript", "STAR"],
    price: 499_000,
    whatYoullLearn: ["Trả lời câu hỏi React hooks, render, state management", "Làm bài live coding trong 45 phút", "Kể dự án theo STAR có số liệu"],
    requirements: ["Đã làm React ít nhất 1 năm"],
    modules: [
      { title: "Nền tảng React hay bị hỏi", order: 1, lessons: [lesson("Giới thiệu khóa và cách học", 0, 8, true), lesson("Hooks: useEffect, useMemo, useCallback", 1, 24), lesson("Render và tối ưu hiệu năng", 2, 26)] },
      { title: "Live coding", order: 2, lessons: [lesson("Đề mẫu: bảng lọc dữ liệu có phân trang", 0, 35), lesson("Đề mẫu: form nhiều bước có kiểm tra", 1, 32)] },
      { title: "Câu hỏi hành vi", order: 3, lessons: [lesson("Kể dự án theo STAR", 2, 20), lesson("Xử lý câu hỏi về xung đột trong nhóm", 0, 18)] },
    ],
  },
  {
    mentorEmail: "mentor.hang@prointerview.vn",
    status: "published",
    title: "Viết CV và trả lời phỏng vấn hành vi cho người mới đi làm",
    shortDescription: "Sửa CV đạt chuẩn ATS và chuẩn bị 10 câu hỏi hành vi phổ biến.",
    description: "Hướng dẫn từng bước viết CV có số liệu, qua được bộ lọc ATS và chuẩn bị câu trả lời cho các câu hỏi hành vi theo khung SHRM/DDI.",
    level: "basic",
    topics: ["Resume", "Behavioral"],
    tags: ["CV", "ATS", "Behavioral"],
    price: 299_000,
    whatYoullLearn: ["Viết CV đạt chuẩn ATS", "Chuẩn bị 10 câu hỏi hành vi phổ biến"],
    requirements: [],
    modules: [
      { title: "CV", order: 1, lessons: [lesson("CV qua được ATS thế nào", 1, 15, true), lesson("Viết thành tích có số liệu", 2, 18)] },
      { title: "Phỏng vấn hành vi", order: 2, lessons: [lesson("Khung SHRM/DDI là gì", 0, 12), lesson("Luyện 10 câu hỏi phổ biến", 1, 30)] },
    ],
  },
  {
    mentorEmail: "mentor.minh@prointerview.vn",
    status: "pending_review",
    title: "System Design cho phỏng vấn Backend: từ 0 tới 1 triệu người dùng",
    shortDescription: "Thiết kế hệ thống theo từng bước mở rộng, kèm câu hỏi phỏng vấn mẫu.",
    description: "Đi qua các bài thiết kế hệ thống hay gặp trong phỏng vấn Backend: rút gọn link, feed tin tức, hệ thống thanh toán. Mỗi bài có cách trình bày trong 45 phút và các câu hỏi đào sâu.",
    level: "advanced",
    topics: ["Technical"],
    tags: ["System Design", "Backend", "Microservices"],
    price: 699_000,
    whatYoullLearn: ["Trình bày một bài system design trong 45 phút", "Ước lượng tải và chọn cơ sở dữ liệu"],
    requirements: ["Đã làm Backend ít nhất 2 năm"],
    modules: [
      { title: "Phương pháp", order: 1, lessons: [lesson("Khung trình bày 4 bước", 0, 14, true), lesson("Ước lượng tải nhanh", 1, 20)] },
      { title: "Bài mẫu", order: 2, lessons: [lesson("Rút gọn link", 2, 30), lesson("Hệ thống thanh toán", 0, 38)] },
    ],
  },
];

async function ensureCourses() {
  const out = {};
  for (const c of COURSE_SEEDS) {
    let course = await Course.findOne({ title: c.title });
    if (!course) {
      const mentorUser = await User.findOne({ email: c.mentorEmail }).lean();
      const mentor = mentorUser && (await Mentor.findOne({ userId: mentorUser._id }).lean());
      if (!mentor) continue;
      const { mentorEmail, ...data } = c;
      course = await Course.create({
        ...data,
        mentorId: mentor._id,
        language: "vi",
        publishedAt: c.status === "published" ? daysAgo(20) : undefined,
      });
    }
    out[c.title] = course;
  }
  return Object.values(out);
}

function lessonIds(course) {
  return (course.modules ?? []).flatMap((m) => m.lessons.map((l) => l._id));
}

async function ensureEnrollment({ user, course, progress }) {
  if (!user || !course) return null;
  const existing = await Enrollment.findOne({ userId: user._id, courseId: course._id });
  if (existing) return existing;
  const ids = lessonIds(course);
  const done = ids.slice(0, Math.round((ids.length * progress) / 100));
  const paidAt = daysAgo(progress === 100 ? 15 : 3);
  const platformFeeRate = 0.3;
  const enrollment = await Enrollment.create({
    userId: user._id,
    courseId: course._id,
    completedLessons: done,
    lastLessonId: done.at(-1) ?? ids[0],
    progressPercent: progress,
    lastAccessedAt: daysAgo(progress === 100 ? 2 : 1),
    isCompleted: progress === 100,
    completedAt: progress === 100 ? daysAgo(2) : undefined,
    pricePaid: course.price,
    platformFeeRate,
    platformFee: Math.round(course.price * platformFeeRate),
    paymentRef: `SEED-ENR-${String(course._id).slice(-6)}-${String(user._id).slice(-6)}`,
    paymentStatus: "paid",
    paymentMethod: "transfer",
    paidAt,
  });
  await Payment.create({
    userId: user._id,
    type: "course",
    referenceModel: "Enrollment",
    referenceId: enrollment._id,
    amount: course.price,
    provider: "transfer",
    providerRef: enrollment.paymentRef,
    status: "success",
    paidAt,
    providerResponse: { channel: "bank_transfer", forceConfirm: true, forceNote: "Seed trang theo role" },
  });
  await Course.updateOne({ _id: course._id }, { $inc: { "stats.enrollmentCount": 1, "stats.totalRevenue": course.price } });
  return enrollment;
}

// ── Câu hỏi ───────────────────────────────────────────────────────────────────

const GENERAL_PENDING_QUESTIONS = [
  ["problem_solving", "Giải quyết vấn đề & Tư duy phản biện", "Kể về một lần hệ thống bạn phụ trách gặp sự cố trên môi trường thật. Bạn khoanh vùng nguyên nhân và khôi phục dịch vụ thế nào?", 2],
  ["communication", "Giao tiếp", "Bạn đã giải thích một vấn đề kỹ thuật phức tạp cho người không làm kỹ thuật như thế nào? Kết quả cuộc trao đổi ra sao?", 0],
  ["teamwork", "Làm việc nhóm", "Kể về lần nhóm bạn không thống nhất được cách làm. Bạn đã làm gì để cả nhóm đi tới quyết định chung?", 1],
  ["adaptability", "Thích ứng", "Khi yêu cầu dự án thay đổi lớn sát hạn chót, bạn sắp xếp lại công việc như thế nào?", 0],
  ["leadership", "Lãnh đạo", "Kể về lần bạn chủ động dẫn dắt một việc không thuộc trách nhiệm chính của mình. Bạn thuyết phục người khác ra sao?", 0],
];

async function ensureGeneralPendingQuestions() {
  for (const [competencyId, competencyName, text, flagCount] of GENERAL_PENDING_QUESTIONS) {
    const textHash = hashQuestionText(text);
    await QuestionBank.updateOne(
      { orgId: null, textHash },
      {
        $setOnInsert: {
          text, originalText: text, textHash, orgId: null, source: "llm_followup", status: "pending_review",
          competencyId, competencyName, layer: "behavior", language: "vi", roleCategory: "software_engineer",
          flagCount, usageCount: 3 + flagCount * 2, generatedBy: { model: "gemini-2.5-flash", promptVersion: "followup-v1" },
          history: [{ action: "create", at: daysAgo(4) }],
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
}

const FPT_COMPANY_QUESTION_SEEDS = [
  // [status, competencyId, competencyName, text, jobKey, rejectReason]
  ["draft", "technical_learning", "Học hỏi kỹ thuật", "Gần đây bạn tự học một công nghệ frontend mới nào? Bạn áp dụng nó vào dự án thế nào và rút ra điều gì?", "fe"],
  ["draft", "problem_solving", "Giải quyết vấn đề & Tư duy phản biện", "Trang web của bạn tải chậm trên mạng 3G. Bạn đo và cải thiện tốc độ tải như thế nào?", "fe"],
  ["draft", "teamwork", "Làm việc nhóm", "Kể về lần bạn review code của đồng nghiệp và phát hiện vấn đề lớn. Bạn góp ý thế nào để không gây căng thẳng?", "fe"],
  ["pending_platform_review", "problem_solving", "Giải quyết vấn đề & Tư duy phản biện", "Một API trả về chậm vào giờ cao điểm. Bạn tìm nguyên nhân và xử lý như thế nào? Kết quả đo được ra sao?", "be"],
  ["pending_platform_review", "technical_learning", "Học hỏi kỹ thuật", "Bạn đã chuyển một dịch vụ từ đồng bộ sang xử lý qua hàng đợi (Kafka/RabbitMQ) chưa? Kể lại cách bạn làm và rủi ro gặp phải.", "be"],
  ["pending_platform_review", "teamwork", "Làm việc nhóm", "Khi frontend và backend hiểu khác nhau về hợp đồng API, bạn đã phối hợp ra sao để không trễ phát hành?", "fe"],
  ["rejected", "communication", "Giao tiếp", "Bạn bao nhiêu tuổi và đã lập gia đình chưa? Điều đó ảnh hưởng thế nào tới công việc?", "fe", "Câu hỏi về tuổi và tình trạng hôn nhân mang tính phân biệt, không đánh giá năng lực. Vui lòng thay bằng câu hỏi hành vi."],
];

async function ensureFptCompanyQuestions({ fpt, jobs, hr, platformMod }) {
  for (const [status, competencyId, competencyName, text, jobKey, rejectReason] of FPT_COMPANY_QUESTION_SEEDS) {
    const job = jobs[jobKey];
    if (!job) continue;
    const textHash = hashQuestionText(text);
    const reviewed = status !== "draft";
    const history = [{ action: "create", actorId: hr._id, at: daysAgo(3) }];
    if (reviewed) history.push({ action: "approve", actorId: hr._id, at: daysAgo(2) });
    if (status === "rejected") history.push({ action: "reject", actorId: platformMod._id, reason: rejectReason, at: daysAgo(1) });
    await QuestionBank.updateOne(
      { orgId: fpt._id, textHash },
      {
        $setOnInsert: {
          text, originalText: text, textHash, orgId: fpt._id, jobPostId: job._id, roleCategory: job.roleCategory,
          source: "org_template", status, competencyId, competencyName, layer: "behavior", language: "vi",
          provenance: { llmModel: "gemini-2.5-flash", promptVersion: "companyq-v1", generatedAt: daysAgo(3) },
          generatedBy: { model: "gemini-2.5-flash", promptVersion: "companyq-v1" },
          createdBy: hr._id,
          history,
          moderation: status === "rejected"
            ? { reviewedBy: platformMod._id, reviewedAt: daysAgo(1), reason: rejectReason, lastAction: "reject" }
            : reviewed ? { reviewedBy: hr._id, reviewedAt: daysAgo(2), lastAction: "approve" } : {},
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
}

// ── Rubric ────────────────────────────────────────────────────────────────────

async function ensureRubric({ companyId, roleCategory, title, status, criteria, submittedBy }) {
  const existing = await CompanyRubric.findOne({ companyId, roleCategory, title });
  if (existing) return existing;
  return CompanyRubric.create({
    companyId, roleCategory, title, version: 1, status,
    criteria: criteria.map(([name, shrmKey, weight, description]) => ({ name, shrmKey, weight, description, levels: LEVEL_TEXT })),
    ...(submittedBy ? { createdBy: submittedBy } : {}),
  });
}

// ── Ứng tuyển + báo cáo ───────────────────────────────────────────────────────

async function ensureMenteeCv(mentee) {
  let cv = await CVDocument.findOne({ userId: mentee._id, title: "CV Backend Node.js" });
  if (!cv) {
    cv = await CVDocument.create({
      userId: mentee._id,
      title: "CV Backend Node.js",
      fileName: "CV_MinhAnh_Backend.pdf",
      fileUrl: "https://res.cloudinary.com/prointerview/image/upload/sample_cv2.pdf",
      fileSize: 734_000,
      version: 1,
      isDefault: true,
      content: {
        personalInfo: { fullName: mentee.name, email: mentee.email, phone: "0912345678", title: "Backend Developer" },
        skills: ["Node.js", "Express", "MongoDB", "PostgreSQL", "Docker", "Redis"],
      },
    });
  }
  return cv;
}

async function ensureApplication({ user, cv, job, status, hrId }) {
  if (!user || !cv || !job) return null;
  let app = await Application.findOne({ jobPostId: job._id, candidateId: user._id });
  if (!app) {
    await applyToJob(String(user._id), String(job._id), { cvId: String(cv._id), consent: true });
    app = await Application.findOne({ jobPostId: job._id, candidateId: user._id });
  }
  if (app && status !== "submitted" && app.status === "submitted") {
    const steps = status === "shortlisted" ? ["viewed", "shortlisted"] : [status];
    for (const s of steps) app.history.push({ status: s, at: new Date(), by: hrId });
    app.status = status;
    app.viewedAt = new Date();
    if (status === "shortlisted") app.decidedAt = new Date();
    await app.save();
  }
  return app;
}

async function ensureAiReports(candidate) {
  const session = await InterviewSession.findOne({ userId: candidate._id, "feedback.perQuestion.0": { $exists: true } })
    .sort({ createdAt: -1 }).lean();
  if (!session) return;
  const evaluated = (session.feedback?.perQuestion ?? []).map((q) => q.questionIndex);
  const reports = [
    { targetType: "interview_question", questionIndex: 1, reasonCode: "irrelevant", note: "Câu hỏi không liên quan tới vị trí Frontend em đang luyện." },
    { targetType: "interview_evaluation", questionIndex: evaluated.at(-1) ?? 0, reasonCode: "inaccurate_scoring", note: "Em có nêu số liệu kết quả nhưng AI chấm thấp ở phần Result." },
  ];
  for (const r of reports) {
    const exists = await Report.exists({ reportedBy: candidate._id, targetType: r.targetType, targetId: session._id, questionIndex: r.questionIndex });
    if (exists) continue;
    const res = await createReport(String(candidate._id), { ...r, targetId: String(session._id) });
    if (!res.ok) console.warn(`  ! Không tạo được báo cáo ${r.targetType}: ${res.error}`);
  }
}

async function ensureJobReport(reporter, job) {
  if (!reporter || !job) return;
  const exists = await Report.exists({ reportedBy: reporter._id, targetId: job._id, status: { $in: ["pending", "reviewing"] } });
  if (exists) return;
  await createJobPostReport(String(reporter._id), {
    targetId: String(job._id),
    reason: "misleading",
    description: "Tin ghi lương 35–50 triệu nhưng khi trao đổi HR nói mức trần chỉ 28 triệu, mô tả công việc cũng khác với tin đăng.",
  });
}

// ── Chạy ──────────────────────────────────────────────────────────────────────

export async function seedRolePagesDemo({ menteeEmail = "candidate.mentee@prointerview.vn" } = {}) {
  const [fpt, vng] = await Promise.all([Company.findOne({ slug: "fpt-software" }).lean(), Company.findOne({ slug: { $regex: /^vng/ } }).lean()]);
  const [hr, platformMod, candidate, mentee] = await Promise.all([
    User.findOne({ email: "hr.fpt@prointerview.vn" }).lean(),
    User.findOne({ email: "moderator@dev.local" }).lean(),
    User.findOne({ email: "candidate.demo@prointerview.vn" }).lean(),
    User.findOne({ email: menteeEmail }).lean(),
  ]);
  if (!fpt || !hr || !platformMod || !candidate) throw new Error("Thiếu dữ liệu seed:demo-staging (FPT, hr.fpt, moderator, candidate.demo).");

  const [fe, be] = await Promise.all([
    JobPost.findOne({ companyId: fpt._id, roleCategory: "frontend" }).lean(),
    JobPost.findOne({ companyId: fpt._id, roleCategory: "backend" }).lean(),
  ]);
  const vngJob = vng ? await JobPost.findOne({ companyId: vng._id, status: "published" }).lean() : null;

  // Khóa học + ghi danh của ứng viên
  const courses = await ensureCourses();
  const [reactCourse, cvCourse] = courses.filter((c) => c.status === "published");
  await ensureEnrollment({ user: candidate, course: reactCourse, progress: 40 });
  await ensureEnrollment({ user: candidate, course: cvCourse, progress: 100 });
  await ensureEnrollment({ user: mentee, course: reactCourse, progress: 0 });

  // Câu hỏi
  await ensureGeneralPendingQuestions();
  await ensureFptCompanyQuestions({ fpt, jobs: { fe, be }, hr, platformMod });

  // Rubric: FPT Backend chờ duyệt, FPT Fullstack nháp, VNG Data chờ duyệt
  await ensureRubric({
    companyId: fpt._id, roleCategory: "backend", title: "Rubric Backend Engineer (FPT Software)", status: "pending_review", submittedBy: hr._id,
    criteria: [
      ["Thiết kế API và cơ sở dữ liệu", "technical_learning", 40, "Thiết kế schema, index, API nhất quán"],
      ["Xử lý sự cố và hiệu năng", "problem_solving", 40, "Khoanh vùng lỗi, đo trước và sau khi tối ưu"],
      ["Phối hợp với frontend và QA", "teamwork", 20, "Thống nhất hợp đồng API, hỗ trợ kiểm thử"],
    ],
  });
  await ensureRubric({
    companyId: fpt._id, roleCategory: "fullstack", title: "Rubric Fullstack Engineer (FPT Software) — bản nháp", status: "draft", submittedBy: hr._id,
    criteria: [
      ["Làm chủ cả frontend và backend", "technical_learning", 50, "Tự làm trọn một tính năng từ giao diện tới API"],
      ["Thích ứng khi yêu cầu đổi", "adaptability", 50, "Điều chỉnh kế hoạch khi phạm vi thay đổi"],
    ],
  });
  if (vng) {
    await ensureRubric({
      companyId: vng._id, roleCategory: "data_analyst", title: "Rubric Data Analyst (VNG)", status: "pending_review",
      criteria: [
        ["Ra quyết định dựa trên dữ liệu", "data_driven_decision", 50, "Đặt câu hỏi đúng, chọn chỉ số phù hợp"],
        ["Trình bày kết quả", "communication", 30, "Kể chuyện bằng dữ liệu cho người không làm kỹ thuật"],
        ["Tư duy phản biện", "problem_solving", 20, "Kiểm tra giả thuyết, nhận ra dữ liệu sai"],
      ],
    });
  }

  // Ứng tuyển vào job FPT
  const candidateCv = await CVDocument.findOne({ userId: candidate._id, isDefault: true }).lean()
    ?? await CVDocument.findOne({ userId: candidate._id }).lean();
  await ensureApplication({ user: candidate, cv: candidateCv, job: fe, status: "shortlisted", hrId: hr._id });
  await ensureApplication({ user: candidate, cv: candidateCv, job: be, status: "submitted", hrId: hr._id });
  if (mentee) {
    const menteeCv = await ensureMenteeCv(mentee);
    await ensureApplication({ user: mentee, cv: menteeCv, job: be, status: "viewed", hrId: hr._id });
    await ensureJobReport(mentee, vngJob);
  }

  // Hàng đợi kiểm định: ứng viên báo cáo câu hỏi + kết quả chấm của buổi phỏng vấn AI
  await ensureAiReports(candidate);

  // Đề xuất cải tiến AI từ 5 lượt chấm lại của seed staging (không gọi LLM, không gửi thông báo)
  await mineImprovementProposals({ notify: false, rubricAnchors: false });

  console.log("  ✓ Dữ liệu trang theo role: khóa học + ghi danh, câu chờ duyệt, rubric chờ duyệt, đơn ứng tuyển, báo cáo, đề xuất AI");
}
