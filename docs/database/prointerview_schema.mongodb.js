// ProInterview — Database script (MongoDB / mongosh)
// Cập nhật: 2026-11-18 · nguồn: backend/src/models/*.js · ERD: docs/LOGICAL_ERD.md
//
// Chạy:
//   mongosh "mongodb://127.0.0.1:27017/prointerview" docs/database/prointerview_schema.mongodb.js
//   VALIDATION_ACTION=error mongosh "<uri>" docs/database/prointerview_schema.mongodb.js
//
// - Idempotent: collection đã có thì chỉ cập nhật validator (collMod) và tạo index còn thiếu.
// - Không xóa, không sửa dữ liệu.
// - Mặc định validationAction = "warn" để không chặn ghi nếu DB cũ lệch schema; đặt
//   VALIDATION_ACTION=error khi tạo DB mới.
// - Validator chỉ khóa các trường bắt buộc và enum cấp cao nhất. Ràng buộc chi tiết (min/max,
//   sub-document, default) vẫn do Mongoose đảm nhiệm — model là nguồn sự thật.
// - Khi sửa model: cập nhật file này + docs/LOGICAL_ERD.md cùng lúc.

const VALIDATION_ACTION = (typeof process !== "undefined" && process.env.VALIDATION_ACTION) || "warn";

const oid = { bsonType: "objectId" };
const oidOrNull = { bsonType: ["objectId", "null"] };
const str = { bsonType: "string" };
const num = { bsonType: ["double", "int", "long", "decimal"] };
const bool = { bsonType: "bool" };
const date = { bsonType: "date" };
const en = (...values) => ({ enum: values });

function ensureCollection(name, { required = [], properties = {} } = {}, indexes = []) {
  const validator = { $jsonSchema: { bsonType: "object", required, properties } };
  const exists = db.getCollectionNames().includes(name);
  if (exists) {
    db.runCommand({ collMod: name, validator, validationLevel: "moderate", validationAction: VALIDATION_ACTION });
  } else {
    db.createCollection(name, { validator, validationLevel: "moderate", validationAction: VALIDATION_ACTION });
  }
  for (const [keys, options = {}] of indexes) {
    db.getCollection(name).createIndex(keys, options);
  }
  print(`${exists ? "~" : "+"} ${name} (${indexes.length} index)`);
}

// ─────────────────────────────────────────────────────────────
// A. Tài khoản · Mentor · Đặt lịch · Tài chính
// ─────────────────────────────────────────────────────────────

ensureCollection("users", {
  required: ["name", "email"],
  properties: {
    name: str,
    email: str,
    role: en("customer", "mentor", "admin", "moderator", "company_moderator"),
    plan: en("free", "starter_pro", "elite_pro", "professional", "pro", "basic", "premium"),
    gender: en("male", "female", "other", ""),
    tokenVersion: num,
    isActive: bool,
    isEmailVerified: bool,
  },
}, [
  [{ email: 1 }, { unique: true }],
  [{ supabaseId: 1 }, { unique: true, sparse: true }],
  [{ googleId: 1 }, { unique: true, sparse: true }],
  [{ googleSub: 1 }, { unique: true, sparse: true }],
  [{ role: 1 }],
  [{ plan: 1 }],
]);

ensureCollection("mentors", {
  required: ["name", "title", "company", "pricePerHour"],
  properties: {
    userId: oid,
    publicId: str,
    pricePerHour: num,
    status: en("active", "suspended", "closed"),
    isVerified: bool,
    lockPending: { bsonType: ["object", "null"] },
  },
}, [
  [{ userId: 1 }, { unique: true, sparse: true }],
  [{ publicId: 1 }, { unique: true, sparse: true }],
  [{ fields: 1 }],
  [{ "stats.rating": -1 }],
  [{ pricePerHour: 1 }],
  [{ available: 1 }],
]);

ensureCollection("subscriptions", {
  required: ["userId"],
  properties: {
    userId: oid,
    plan: en("free", "starter_pro", "elite_pro"),
    billingCycle: en("monthly", "yearly", ""),
  },
}, [
  [{ userId: 1 }, { unique: true }],
]);

ensureCollection("mentorship_requests", {
  required: ["userId", "title", "position", "description", "sessionType", "cvName", "jdName", "cvData", "jdData"],
  properties: {
    userId: oid,
    sessionType: en("mock_interview", "cv_review", "career_consulting"),
    requestKind: en("session", "learning_path"),
    status: en("open", "selected", "assessing", "path_proposed", "closed"),
    selectedMentorId: oid,
    jobPostId: oidOrNull,
    assessmentBookingId: oidOrNull,
    cvData: { bsonType: "binData" },
    jdData: { bsonType: "binData" },
  },
}, [
  [{ userId: 1, createdAt: -1 }],
  [{ status: 1, createdAt: -1 }],
  [{ "offers.mentorId": 1, createdAt: -1 }],
]);

const ACTIVE_BOOKING = ["pending", "confirmed", "in_progress"];

ensureCollection("bookings", {
  required: ["userId", "mentorId", "date", "timeSlot", "durationMinutes", "sessionType", "price", "platformFee", "vat", "totalAmount"],
  properties: {
    userId: oid,
    mentorId: oid,
    mentorshipRequestId: oid,
    learningPathId: oid,
    learningPathSessionId: oid,
    date: str,
    timeSlot: str,
    durationMinutes: num,
    sessionType: en("mock_interview", "cv_review", "career_consulting", "custom", "assessment"),
    status: en("pending", "confirmed", "in_progress", "completed", "cancelled", "rescheduled", "no_show"),
    price: num,
    platformFee: num,
    vat: num,
    totalAmount: num,
    paymentStatus: en("pending", "paid", "refund_pending", "refunded", "partial_refund", "failed"),
    paymentMethod: en("momo", "zalopay", "vnpay", "card", "transfer", "learning_path", ""),
    cancelledBy: en("user", "mentor", "system", ""),
    mentorCancelResolution: en("", "awaiting_user", "late_cancel_refund", "no_show_refund", "mentor_suspended_refund", "reschedule", "change_mentor", "refund"),
    rebookCreditStatus: en("", "available", "consumed"),
  },
}, [
  [{ userId: 1, status: 1 }],
  [{ learningPathId: 1, createdAt: 1 }, { partialFilterExpression: { learningPathId: { $type: "objectId" } } }],
  [{ mentorId: 1, date: 1 }],
  [{ status: 1 }],
  // Chống đặt trùng slot khi booking còn hiệu lực
  [{ mentorId: 1, date: 1, timeSlot: 1 }, { unique: true, partialFilterExpression: { status: { $in: ACTIVE_BOOKING } } }],
  // Mỗi mentorship request chỉ sinh một booking thường còn hiệu lực (LP-02).
  // Buổi đánh giá 0đ (sessionType "assessment") không bị chặn; buổi lộ trình chỉ gắn learningPathId.
  [{ mentorshipRequestId: 1 }, {
    name: "mentorshipRequestId_regular_unique",
    unique: true,
    partialFilterExpression: {
      mentorshipRequestId: { $type: "objectId" },
      status: { $in: ["pending", "confirmed", "in_progress", "completed", "rescheduled"] },
      sessionType: { $in: ["mock_interview", "cv_review", "career_consulting", "custom"] },
    },
  }],
  // Mã chuyển khoản không trùng khi đang chờ thanh toán
  [{ paymentRef: 1 }, { unique: true, partialFilterExpression: { paymentRef: { $gt: "" }, paymentStatus: "pending" } }],
]);

// Learning Path (LP-03)
const LEARNING_PATH_STATUS = ["draft", "proposed", "revision_requested", "pending_payment", "active", "completed", "cancelled"];

ensureCollection("learning_paths", {
  required: ["candidateId", "mentorId", "mentorshipRequestId", "status"],
  properties: {
    candidateId: oid,
    mentorId: oid,
    mentorshipRequestId: oid,
    jobPostId: oidOrNull,
    assessmentBookingId: oidOrNull,
    // M-02 / LP-21: đánh giá đầu vào sau buổi 0đ ({ scores[], summary, frameworkVersion, recordedAt }), null khi chưa ghi
    assessment: { bsonType: ["object", "null"] },
    status: en(...LEARNING_PATH_STATUS),
    version: num,
    totalAmount: num,
    platformFeeRate: num,
    paymentRef: str,
    // Đề xuất bh: mentee xin dừng lộ trình đang học ({ reason, requestedAt, rejectedAt, rejectNote }), null khi chưa xin
    cancelRequest: { bsonType: ["object", "null"] },
  },
}, [
  [{ candidateId: 1, createdAt: -1 }],
  [{ mentorId: 1, status: 1, createdAt: -1 }],
  // Mỗi yêu cầu mentor chỉ có 1 lộ trình chưa hủy
  [{ mentorshipRequestId: 1 }, {
    name: "mentorshipRequestId_open_unique",
    unique: true,
    partialFilterExpression: { status: { $in: LEARNING_PATH_STATUS.filter((s) => s !== "cancelled") } },
  }],
  [{ paymentRef: 1 }, { unique: true, partialFilterExpression: { paymentRef: { $gt: "" }, status: "pending_payment" } }],
]);

ensureCollection("learning_path_sessions", {
  required: ["pathId", "order", "title", "status"],
  properties: {
    pathId: oid,
    order: num,
    title: str,
    shrmKeys: { bsonType: "array", items: str },
    shareAmount: num,
    status: en("planned", "pending_payment", "scheduled", "done", "cancelled"), // pending_payment: buổi bổ sung có phí (LP-13)
    bookingId: oidOrNull,
    attempt: num,
    retakeOf: oidOrNull,
    outcome: { enum: ["passed", "not_passed", null] },
    // Đề xuất bh: Admin xử lý khiếu nại buổi bổ sung ("" khi chưa xử lý), mentee vắng mặt
    disputeResolution: en("", "waived", "kept"),
    candidateAbsent: { bsonType: "bool" },
  },
}, [
  [{ pathId: 1, order: 1, attempt: 1 }, { unique: true }],
  [{ bookingId: 1 }, { unique: true, partialFilterExpression: { bookingId: { $type: "objectId" } } }],
  [{ retakeOf: 1 }, { partialFilterExpression: { retakeOf: { $type: "objectId" } } }],
]);

// JB-01: tin tuyển dụng của công ty
ensureCollection("job_posts", {
  required: ["companyId", "title", "roleCategory", "level", "status"],
  properties: {
    companyId: oid,
    title: str,
    roleCategory: str, // key trong backend/src/config/roleCategories.json
    salaryRange: str,
    level: en("intern", "fresher", "junior", "middle", "senior", "lead"),
    employmentType: en("full_time", "part_time", "contract", "internship"),
    workMode: en("onsite", "hybrid", "remote"),
    requiredCompetencies: { bsonType: "array" },
    requiredSkills: { bsonType: "array", items: str },
    rubricId: oidOrNull,
    status: en("draft", "published", "closed", "hidden"),
    closesAt: { bsonType: ["date", "null"] },
    closedReason: en("", "company", "expired"),
    practiceProgram: { bsonType: "object" }, // CP-02: enabled, price, rounds[], lịch cùng dạng Mentor
  },
}, [
  [{ companyId: 1, status: 1, updatedAt: -1 }],
  [{ status: 1, roleCategory: 1, level: 1, publishedAt: -1 }],
  [{ status: 1, closesAt: 1 }, { partialFilterExpression: { closesAt: { $type: "date" } } }],
]);

// JB-08: đơn ứng tuyển (mỗi job mỗi người 1 đơn; snapshot bị xóa khi rút đơn)
ensureCollection("applications", {
  required: ["jobPostId", "companyId", "candidateId", "consent", "status", "submittedAt"],
  properties: {
    jobPostId: oid,
    companyId: oid,
    candidateId: oid,
    cvId: oidOrNull,
    candidateName: str,
    jobTitle: str,
    consent: { bsonType: "object", required: ["given", "at"] },
    status: en("submitted", "viewed", "shortlisted", "rejected", "withdrawn"),
    history: { bsonType: "array" },
  },
}, [
  [{ jobPostId: 1, candidateId: 1 }, { unique: true, name: "application_per_job_candidate" }],
  [{ candidateId: 1, submittedAt: -1 }],
  [{ companyId: 1, status: 1, submittedAt: -1 }],
  [{ companyId: 1, jobPostId: 1, submittedAt: -1 }],
]);

// CP-02: gói luyện quy trình phỏng vấn công ty (mỗi ứng viên 1 gói đang chạy mỗi job)
ensureCollection("company_practices", {
  required: ["candidateId", "companyId", "jobPostId", "cvId", "consent", "roundsSnapshot", "totalAmount", "status"],
  properties: {
    candidateId: oid,
    companyId: oid,
    jobPostId: oid,
    cvId: oid,
    cvSnapshot: { bsonType: "object" },
    consent: { bsonType: "object" },
    roundsSnapshot: { bsonType: "array", minItems: 1, maxItems: 10 },
    totalAmount: num,
    platformFeeRate: num,
    paymentRef: str,
    status: en("pending_payment", "active", "completed", "cancelled"),
  },
}, [
  [{ candidateId: 1, jobPostId: 1 }, {
    name: "candidate_job_open_unique",
    unique: true,
    partialFilterExpression: { status: { $in: ["pending_payment", "active"] } },
  }],
  [{ companyId: 1, status: 1, createdAt: -1 }],
  [{ candidateId: 1, createdAt: -1 }],
  [{ paymentRef: 1 }, { unique: true, partialFilterExpression: { paymentRef: { $gt: "" }, status: "pending_payment" } }],
]);

// CP-02: một vòng của gói (không dùng Booking, quyết định F1)
ensureCollection("company_practice_rounds", {
  required: ["practiceId", "candidateId", "companyId", "jobPostId", "order", "name", "durationMinutes", "status"],
  properties: {
    practiceId: oid,
    candidateId: oid,
    companyId: oid,
    jobPostId: oid,
    order: num,
    name: str,
    durationMinutes: num,
    rubricId: oidOrNull,
    status: en("locked", "open", "scheduled", "done", "cancelled"),
    date: str,
    timeSlot: str,
    outcome: { enum: ["passed", "not_passed", null] },
    shareAmount: num,
    platformFee: num,
    staleFlaggedAt: { bsonType: ["date", "null"] },
  },
}, [
  [{ practiceId: 1, order: 1 }, { unique: true }],
  [{ jobPostId: 1, date: 1, timeSlot: 1 }, {
    name: "slot_scheduled_unique",
    unique: true,
    partialFilterExpression: { status: "scheduled" },
  }],
  [{ candidateId: 1, status: 1, date: 1 }],
  [{ status: 1, date: 1 }],
  [{ "guestLink.tokenHash": 1 }, { unique: true, partialFilterExpression: { "guestLink.tokenHash": { $gt: "" } } }],
]);

// IV-01: danh mục kỹ năng và hồ sơ kỹ năng theo vai trò (phỏng vấn AI có cấu trúc, GĐ 8)
ensureCollection("skills", {
  required: ["key", "name", "type"],
  properties: {
    key: { bsonType: "string", pattern: "^[a-z][a-z0-9_]*$" },
    name: str,
    type: en("technical", "competency"),
    aliases: { bsonType: "array" },
    roleCategories: { bsonType: "array" },
    status: en("active", "archived"),
  },
}, [
  [{ key: 1 }, { unique: true }],
  [{ roleCategories: 1, status: 1 }],
]);

ensureCollection("role_skill_profiles", {
  required: ["roleCategory", "level", "salaryBands"],
  properties: {
    roleCategory: str,
    level: en("fresher"),
    skills: { bsonType: "array" },
    priorityCompetencies: { bsonType: "array" },
    salaryBands: { bsonType: "object", required: ["basicMax", "standardMax", "advancedMax"] },
    status: en("active", "archived"),
  },
}, [
  [{ roleCategory: 1, level: 1 }, { unique: true }],
]);

// IV-04: kịch bản phỏng vấn AI theo vai trò (mỗi vai trò tối đa 1 bản approved)
ensureCollection("interview_scripts", {
  required: ["roleCategory", "level", "version", "status"],
  properties: {
    roleCategory: str,
    level: en("fresher"),
    version: num,
    status: en("draft", "pending_review", "approved", "archived"),
    stages: { bsonType: "array" },
  },
}, [
  [{ roleCategory: 1, level: 1, version: 1 }, { unique: true }],
  [{ roleCategory: 1, level: 1 }, { unique: true, name: "one_approved_per_role_level", partialFilterExpression: { status: "approved" } }],
  [{ status: 1, updatedAt: -1 }],
  [{ seedId: 1 }, { unique: true, partialFilterExpression: { seedId: { $type: "string" } } }],
]);

// IV-18: cấu hình hệ thống Admin chỉnh (khóa và khoảng hợp lệ ở backend/src/config/systemSettings.js)
ensureCollection("system_settings", {
  required: ["key", "value"],
  properties: {
    key: str,
    updatedBy: oidOrNull,
  },
}, [
  [{ key: 1 }, { unique: true }],
]);

// PR-01 / PR-06: hồ sơ ứng viên, năng lực gộp bằng competencyProfileService.
ensureCollection("candidateprofiles", {
  required: ["userId"],
  properties: {
    userId: oid,
    defaultCvId: oidOrNull,
    competencies: { bsonType: "array" },
    competenciesVersion: str,
    isVerified: { bsonType: "bool" },
  },
}, [
  [{ userId: 1 }, { unique: true }],
]);

ensureCollection("mentor_knowledge", {
  required: ["bookingId", "mentorId", "mentorUserId"],
  properties: { bookingId: oid, mentorId: oid, mentorUserId: oid },
}, [
  [{ bookingId: 1 }, { unique: true }],
  [{ mentorId: 1, createdAt: -1 }],
  [{ field: 1 }],
  [{ menteeRole: 1 }],
]);

ensureCollection("payments", {
  required: ["userId", "type", "referenceId", "amount", "provider"],
  properties: {
    userId: oid,
    type: en("booking", "subscription", "course", "learning_path", "company_practice"), // company_practice: CP-06
    referenceId: oid,
    referenceModel: en("Booking", "Subscription", "Enrollment", "LearningPath", "CompanyPractice"),
    amount: num,
    provider: en("momo", "zalopay", "vnpay", "card", "transfer"),
    status: en("pending", "success", "failed", "refund_pending", "refunded", "partial_refund", "cancelled", "held_inactive_account"),
  },
}, [
  [{ userId: 1 }],
  [{ referenceId: 1 }],
  [{ providerRef: 1 }, { unique: true, sparse: true }],
  [{ provider: 1, type: 1, referenceId: 1 }, { unique: true, sparse: true }],
]);

ensureCollection("payout_requests", {
  required: ["mentorId", "amount", "payoutAccount"],
  properties: {
    mentorId: oid,
    amount: num,
    status: en("pending", "approved", "rejected", "processing", "paid"),
    reviewedBy: oidOrNull,
  },
}, [
  [{ mentorId: 1 }],
  [{ status: 1 }],
  [{ requestedAt: 1 }],
  [{ mentorId: 1, status: 1, createdAt: -1 }],
]);

ensureCollection("coupons", {
  required: ["code", "discountValue"],
  properties: {
    code: str,
    discountType: en("percent", "fixed"),
    discountValue: num,
    isActive: bool,
  },
}, [
  [{ code: 1 }, { unique: true }],
]);

ensureCollection("sepaywebhookevents", {
  required: ["sepayId"],
  properties: {
    sepayId: str,
    status: en("received", "processed", "ignored", "unmatched", "failed", "held_inactive_account"),
  },
}, [
  [{ sepayId: 1 }, { unique: true }],
]);

// ─────────────────────────────────────────────────────────────
// B. Khóa học · Giỏ hàng · Đánh giá
// ─────────────────────────────────────────────────────────────

ensureCollection("courses", {
  required: ["mentorId", "title", "level"],
  properties: {
    mentorId: oid,
    title: str,
    level: en("basic", "intermediate", "advanced"),
    status: en("draft", "pending_review", "pending_update", "published", "archived"),
    price: num,
    isFree: bool,
  },
}, [
  [{ mentorId: 1 }],
  [{ status: 1, level: 1 }],
  [{ tags: 1 }],
  [{ "modules.lessons._id": 1 }],
]);

ensureCollection("enrollments", {
  required: ["userId", "courseId"],
  properties: {
    userId: oid,
    courseId: oid,
    cartOrderId: oid,
    paymentStatus: en("pending", "paid"),
    progressPercent: num,
  },
}, [
  [{ userId: 1, courseId: 1 }, { unique: true }],
  [{ paymentRef: 1 }, { unique: true, partialFilterExpression: { paymentRef: { $gt: "" }, paymentStatus: "pending" } }],
]);

ensureCollection("carts", {
  required: ["userId"],
  properties: { userId: oid, courseIds: { bsonType: "array", items: oid } },
}, [
  [{ userId: 1 }, { unique: true }],
]);

ensureCollection("cart_orders", {
  required: ["userId", "orderRef", "items", "totalAmount", "paymentExpiresAt"],
  properties: {
    userId: oid,
    orderRef: str,
    items: {
      bsonType: "array",
      minItems: 1,
      items: { bsonType: "object", required: ["courseId", "enrollmentId", "title", "originalPrice", "price", "platformFeeRate", "platformFee"] },
    },
    totalAmount: num,
    status: en("preparing", "pending", "paid", "expired"),
    active: bool,
  },
}, [
  [{ orderRef: 1 }, { unique: true }],
  // Mỗi user chỉ có một đơn đang mở
  [{ userId: 1 }, { unique: true, partialFilterExpression: { active: true } }],
]);

ensureCollection("courseqas", {
  required: ["courseId", "lessonId", "userId", "question"],
  properties: { courseId: oid, lessonId: oid, userId: oid, question: str },
}, [
  [{ courseId: 1, lessonId: 1, createdAt: -1 }],
  [{ userId: 1 }],
]);

ensureCollection("reviews", {
  required: ["userId", "targetType", "targetId", "rating"],
  properties: {
    userId: oid,
    targetType: en("mentor", "course"),
    targetId: oid,
    bookingId: oid,
    rating: { bsonType: ["int", "double"], minimum: 1, maximum: 5 },
  },
}, [
  [{ targetType: 1, targetId: 1 }],
  [{ userId: 1, targetType: 1, targetId: 1 }, { unique: true }],
]);

// ─────────────────────────────────────────────────────────────
// C. AI · Kiểm duyệt (Moderator HITL)
// ─────────────────────────────────────────────────────────────

ensureCollection("cv_analyses", {
  required: ["userId", "cvFileName", "mode", "tier", "status"],
  properties: {
    userId: oid,
    mode: en("jd", "field"),
    tier: en("suggestions", "full", "basic"),
    status: en("processing", "completed", "failed", "legacy_mock"),
    planAtTime: en("free", "pro", "enterprise"),
    quotaCharged: { bsonType: "bool" }, // N-11
  },
}, [
  [{ userId: 1 }],
  [{ mode: 1 }],
  [{ status: 1 }],
  [{ userId: 1, createdAt: -1 }],
  [{ userId: 1, status: 1 }],
  [{ userId: 1, mode: 1, createdAt: -1 }],
  [{ status: 1, createdAt: 1 }],
]);

ensureCollection("interview_sessions", {
  required: ["userId", "hrGender"],
  properties: {
    userId: oid,
    hrGender: en("male", "female"),
    questionsAllowed: num,
    status: en("in_progress", "completed", "abandoned"),
    questions: { bsonType: "array" },
    // IV-10: answers[].responseStatus, answers[].interactionEvents; IV-15: answers[].probe (tối đa 1 / câu).
    answers: { bsonType: "array" },
    // IV-08: kế hoạch buổi theo kịch bản; null ở buổi cũ. IV-15: `plan.probesEnabled`.
    plan: { bsonType: ["object", "null"] },
    // IV-11: kết quả do moderator chốt; null ở buổi cũ.
    evaluationStatus: { enum: ["awaiting_ai", "pending_review", "finalized", null] },
    aiDraftEvaluation: { bsonType: ["object", "null"] },
    finalEvaluation: { bsonType: ["object", "null"] },
  },
}, [
  [{ evaluationStatus: 1, completedAt: 1 }, { partialFilterExpression: { evaluationStatus: { $type: "string" } } }],
  [{ userId: 1, createdAt: -1 }],
  [{ status: 1 }],
  [{ shareToken: 1 }],
  [{ "competencyProfile.roleCategory": 1, status: 1, createdAt: -1 }],
  [{ "competencyProfile.competencyIds": 1, status: 1 }],
]);

ensureCollection("question_bank", {
  required: ["text", "source", "status", "textHash"],
  properties: {
    text: str,
    textHash: str,
    language: en("vi", "en"),
    layer: en("theory", "project", "behavior"),
    seniority: en("fresher", "intern", "junior", "middle", "senior"),
    source: en("baseline", "llm_followup", "moderator", "org_template", "platform_seed", "ai_generated", "moderator_authored", "enterprise_template"),
    // IV-02: câu có cấu trúc; null = câu kiểu cũ
    stage: { enum: ["opening", "cv_experience", "technical", "behavioral", "company", "closing", null] },
    difficulty: { enum: ["basic", "standard", "advanced", null] },
    skillKeys: { bsonType: "array" },
    status: en("draft", "pending_review", "approved", "rejected", "deprecated"),
    orgId: oidOrNull,
  },
}, [
  [{ competencyId: 1 }],
  [{ roleCategory: 1 }],
  [{ source: 1 }],
  [{ orgId: 1 }],
  [{ status: 1 }],
  [{ textHash: 1 }],
  [{ status: 1, createdAt: 1 }],
  [{ status: 1, competencyId: 1, updatedAt: -1 }],
  [{ status: 1, orgId: 1, roleCategory: 1, competencyId: 1 }],
  [{ textHash: 1, orgId: 1 }, { unique: true }],
  [{ seedId: 1 }, { unique: true, partialFilterExpression: { seedId: { $type: "string" } } }],
  [{ status: 1, orgId: 1, stage: 1, difficulty: 1 }],
  [{ skillKeys: 1, status: 1 }],
  [{ flagCount: -1 }],
]);

ensureCollection("reports", {
  required: ["reportedBy", "targetType", "targetId"],
  properties: {
    reportedBy: oid,
    targetType: en("mentor", "booking", "review", "course", "interview_question", "interview_evaluation", "job_post", "cv_analysis"),
    targetId: oid,
    reason: en("late", "unprofessional", "inappropriate", "no_show", "fraud", "other", "misleading", "discriminatory", null),
    reasonCode: en("irrelevant", "inaccurate_scoring", "hallucination", "offensive", "other",
      "wrong_score", "missed_skills", "bad_suggestion", "misread_cv", null),
    status: en("pending", "reviewing", "resolved", "dismissed"),
  },
}, [
  // Mỗi user báo cáo một câu hỏi/đánh giá AI một lần
  [{ reportedBy: 1, targetType: 1, targetId: 1, questionIndex: 1 }, {
    unique: true,
    partialFilterExpression: { questionIndex: { $type: "number" } },
  }],
  // Đề xuất bd: mỗi người 1 báo cáo / lượt phân tích CV
  [{ targetType: 1, reportedBy: 1, targetId: 1 }, {
    unique: true,
    partialFilterExpression: { targetType: "cv_analysis" },
    name: "cv_analysis_report_unique",
  }],
]);

ensureCollection("moderation_items", {
  required: ["type"],
  properties: {
    type: en("question_report", "evaluation_report", "evaluation_incomplete", "course_prescreen", "job_post_report", "session_review", "cv_analysis_report"),
    status: en("open", "in_review", "resolved", "dismissed"),
    priority: en("low", "normal", "high"),
    priorityRank: num,
    assignee: oidOrNull,
  },
}, [
  [{ status: 1, priorityRank: -1, createdAt: 1 }],
  [{ "refs.reportId": 1 }, { unique: true, partialFilterExpression: { "refs.reportId": { $type: "objectId" } } }],
  [{ type: 1, "refs.sessionId": 1, "refs.questionIndex": 1 }, {
    unique: true,
    partialFilterExpression: { type: "evaluation_incomplete" },
  }],
  // AI-08: 1 item course_prescreen / khóa.
  [{ type: 1, "refs.courseId": 1 }, {
    unique: true,
    partialFilterExpression: { type: "course_prescreen" },
    name: "course_prescreen_per_course",
  }],
  // JB-04: báo cáo đang mở của một tin tuyển dụng
  [{ "refs.jobPostId": 1, status: 1 }, { partialFilterExpression: { type: "job_post_report" } }],
  // IV-11: 1 item session_review / buổi phỏng vấn
  [{ type: 1, "refs.sessionId": 1 }, {
    unique: true,
    partialFilterExpression: { type: "session_review" },
    name: "session_review_per_session",
  }],
]);

// AI-02: bảng đăng ký phiên bản prompt. Chuỗi `version` khớp promptVersion đã ghi ở
// interview_sessions và question_bank (không FK).
ensureCollection("prompt_versions", {
  required: ["key", "version"],
  properties: {
    key: str,
    version: str,
    template: { bsonType: ["object", "null"] },
    fewShotExamples: { bsonType: "array" },
    active: { bsonType: "bool" },
    legacy: { bsonType: "bool" },
    activatedAt: { bsonType: ["date", "null"] },
    activatedBy: oidOrNull,
  },
}, [
  [{ key: 1, version: 1 }, { unique: true }],
  [{ version: 1 }, { unique: true, name: "version_unique" }],
  [{ key: 1 }, { unique: true, partialFilterExpression: { active: true }, name: "key_single_active" }],
]);

// AI-03: đề xuất cải tiến AI do aiImprovementMinerJob sinh từ moderation_items đã xử lý.
ensureCollection("ai_improvement_proposals", {
  required: ["target", "kind", "groupKey"],
  properties: {
    target: en("question_gen", "evaluation"),
    kind: en("few_shot", "prompt_change", "calibration", "rubric_anchor", "example_removal"),
    groupKey: str,
    status: en("proposed", "approved", "rejected", "rolled_back"),
    evidence: { bsonType: "object" },
    before: { bsonType: "object" },
    after: { bsonType: "object" },
  },
}, [
  [{ status: 1, createdAt: -1 }],
  [{ "evidence.moderationItemIds": 1 }, {
    unique: true,
    partialFilterExpression: { "evidence.moderationItemIds": { $type: "objectId" } },
    name: "evidence_item_unique",
  }],
  // IV-14: một cặp (item session_review, câu) chỉ làm bằng chứng một lần
  [{ "evidence.sessionReviewKeys": 1 }, {
    unique: true,
    partialFilterExpression: { "evidence.sessionReviewKeys": { $type: "string" } },
    name: "evidence_session_review_unique",
  }],
  [{ target: 1, kind: 1, groupKey: 1 }, {
    unique: true,
    partialFilterExpression: { status: "proposed" },
    name: "group_single_proposed",
  }],
]);

// ─────────────────────────────────────────────────────────────
// D. Thông báo · Nhật ký · Vận hành
// ─────────────────────────────────────────────────────────────

ensureCollection("notifications", {
  required: ["userId", "type", "title", "body"],
  properties: {
    userId: oid,
    type: en(
      "booking_confirmed", "booking_cancelled", "booking_reminder", "booking_completed",
      "new_review", "new_booking_request", "payment_success", "payment_failed",
      "plan_upgraded", "plan_expiring", "course_enrolled", "course_completed",
      "certificate_ready", "feedback", "system",
      // N-06 — capstone FA26
      "learning_path_proposed", "learning_path_accepted", "learning_path_revision_requested",
      "learning_path_paid", "learning_path_session_result", "learning_path_cancelled",
      "application_submitted", "application_status_changed", "company_invite",
      "rubric_approved", "rubric_rejected", "job_post_hidden", "ai_improvement_proposed",
      "mentor_application_submitted", "payout_requested",
      // IV-12: kết quả phỏng vấn AI đã được chuyên gia chốt
      "interview_feedback_ready",
      // Việc mới chờ Platform Moderator (moderatorNotifyService)
      "moderation_company_question", "moderation_rubric", "moderation_course",
      "moderation_session_review", "moderation_report", "moderation_interview_script",
    ),
    isRead: bool,
  },
}, [
  [{ userId: 1, isRead: 1, createdAt: -1 }],
]);

ensureCollection("activities", {
  required: ["userId", "type", "description"],
  properties: {
    userId: oid,
    type: en(
      "interview_completed", "cv_analyzed", "booking_created", "booking_completed",
      "course_enrolled", "course_completed", "plan_upgraded", "review_submitted",
    ),
  },
}, [
  [{ userId: 1, createdAt: -1 }],
]);

ensureCollection("user_events", {
  required: ["userId", "type", "route"],
  properties: { userId: oid, type: en("page_view", "action"), route: str },
}, [
  [{ userId: 1 }],
  [{ userId: 1, createdAt: -1 }],
  [{ type: 1, route: 1, createdAt: -1 }],
  [{ createdAt: -1 }],
]);

ensureCollection("securitylogs", {
  required: ["type"],
  properties: {
    userId: oid,
    type: en("prompt_injection_attempt", "rate_limit_hit", "suspicious_output", "admin_action", "moderator_action", "company_moderator_action", "mentor_action"),
  },
}, [
  [{ userId: 1 }],
  [{ sessionId: 1 }],
  [{ createdAt: -1 }],
  [{ userId: 1, type: 1, createdAt: -1 }],
]);

ensureCollection("costevents", {
  required: ["kind"],
  properties: {
    kind: en("llm_call", "tts_elevenlabs", "avatar_video_did", "rubric_scoring", "course_prescreen"),
    costUsd: num,
    costVnd: num,
    fromCache: bool,
  },
}, [
  [{ kind: 1 }],
  [{ tags: 1 }],
  [{ createdAt: 1 }],
  [{ kind: 1, createdAt: 1 }],
]);

ensureCollection("achievements", {
  required: ["title", "content"],
  properties: {
    title: str,
    content: str,
    category: en("Tin tức", "Hoạt động", "Sự kiện"),
    isPublished: bool,
  },
}, [
  [{ isPublished: 1, date: -1 }],
]);

print(`Xong: 30 collection · validationAction=${VALIDATION_ACTION}`);
