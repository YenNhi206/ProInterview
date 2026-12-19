/**
 * Dữ liệu minh họa trang "Lộ trình học" của MỘT mentor có thật (để giảng viên / người xem demo hình dung luồng LP).
 *
 * Tạo 6 ứng viên mẫu (email `lpdemo.<kịch bản>.<6 ký tự cuối id mentor>@demo.prointerview.vn`, không có mật khẩu
 * nên không đăng nhập được, trừ khi truyền `--candidate-password`), mỗi người một yêu cầu mentor đã chọn mentor này,
 * một buổi đánh giá 0đ đã hoàn thành, và lộ trình ở một trạng thái:
 *
 *   ready     → chưa có lộ trình, hiện ở khối "Sẵn sàng soạn lộ trình"
 *   draft     → Cần xử lý (bản nháp)
 *   revision  → Cần xử lý (ứng viên yêu cầu sửa)
 *   proposed  → Đã gửi (chờ ứng viên chấp nhận)
 *   active    → Đang học (buổi 1 đạt, buổi 2 chưa đạt, buổi học lại 0đ đã đặt lịch, buổi 3–4 chờ)
 *   completed → Đã kết thúc (mọi buổi đạt)
 *
 * KHÔNG tạo Payment, KHÔNG ghi có ví mentor (booking hoàn thành có `mentorEarningsCreditedAt` nhưng không có
 * `earningsClearAt`, nên earningsClearanceJob bỏ qua), KHÔNG gửi thông báo. Báo cáo doanh thu không đổi.
 *
 * Chạy (mặc định chỉ xem trước, không ghi):
 *   node src/scripts/seedMentorLearningPathDemo.js --mentor-email <email>            # dry run
 *   node src/scripts/seedMentorLearningPathDemo.js --mentor-email <email> --apply    # xóa bản demo cũ của mentor rồi tạo lại
 *   node src/scripts/seedMentorLearningPathDemo.js --mentor-email <email> --remove   # chỉ xóa dữ liệu demo của mentor
 * Tùy chọn: --candidate-password <mk> (cho phép đăng nhập bằng tài khoản ứng viên mẫu để xem phía ứng viên).
 * DB đích: TARGET_MONGO_URI nếu có, ngược lại MONGO_URI trong backend/.env.
 *
 * `seed:demo-staging` gọi `applyMentorLearningPathDemo` cho mentor demo (đã kết nối DB sẵn). `loadEnv` chỉ nạp khi
 * chạy từ dòng lệnh: nạp ở đầu file thì test import module sẽ bị .env ghi đè biến môi trường.
 */
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { User } from "../models/User.js";
import { Mentor } from "../models/Mentor.js";
import { MentorshipRequest } from "../models/MentorshipRequest.js";
import { Booking } from "../models/Booking.js";
import { LearningPath } from "../models/LearningPath.js";
import { LearningPathSession } from "../models/LearningPathSession.js";
import { Notification } from "../models/Notification.js";
import { planLearningPathMoney } from "../utils/learningPathMoney.js";
import { learningPathBookingMoney, assessmentBookingMoney } from "../utils/learningPathBookingMoney.js";

const DEMO_DOMAIN = "demo.prointerview.vn";
const DAY = 86_400_000;

export function parseArgs(argv) {
  const args = { mentorEmail: "", apply: false, remove: false, candidatePassword: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--mentor-email") args.mentorEmail = String(argv[++i] ?? "").trim().toLowerCase();
    else if (a === "--apply") args.apply = true;
    else if (a === "--remove") args.remove = true;
    else if (a === "--candidate-password") args.candidatePassword = String(argv[++i] ?? "");
  }
  return args;
}

const pad = (n) => String(n).padStart(2, "0");
/** Định dạng ngày của Booking: DD/MM/YYYY (giờ Việt Nam). */
export function vnDate(ts) {
  const d = new Date(ts + 7 * 3_600_000);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

export function demoEmail(scenarioKey, mentorId) {
  return `lpdemo.${scenarioKey}.${String(mentorId).slice(-6)}@${DEMO_DOMAIN}`;
}

export function demoEmailPattern(mentorId) {
  return new RegExp(`^lpdemo\\.[a-z]+\\.${String(mentorId).slice(-6)}@${DEMO_DOMAIN.replace(/\./g, "\\.")}$`);
}

// ─── Nội dung kịch bản ───────────────────────────────────────────────────────────────────────────
const SCENARIOS = [
  {
    key: "ready",
    name: "Phạm Gia Hân (mẫu)",
    request: {
      title: "Cần mentor luyện phỏng vấn Business Analyst",
      position: "Business Analyst (Fresher)",
      description: "Em sắp phỏng vấn vị trí BA ở công ty phần mềm, còn yếu phần thu thập yêu cầu và viết user story. Mong được luyện theo tình huống thật.",
      sessionType: "mock_interview",
    },
    assessmentDaysAgo: 1,
    assessmentNote: "Giao tiếp tốt, chủ động hỏi lại. Chưa biết cách tách yêu cầu nghiệp vụ thành user story có tiêu chí chấp nhận. Đề xuất lộ trình 3 buổi.",
    path: null,
  },
  {
    key: "draft",
    name: "Lê Quốc Bảo (mẫu)",
    request: {
      title: "Luyện phỏng vấn Backend Node.js",
      position: "Backend Developer (Junior)",
      description: "Em có 1 năm làm Node.js/Express, muốn chuẩn bị phỏng vấn công ty sản phẩm: thiết kế API, cơ sở dữ liệu và xử lý tình huống.",
      sessionType: "mock_interview",
    },
    assessmentDaysAgo: 2,
    assessmentNote: "Nắm vững Express và MongoDB cơ bản. Thiết kế schema còn lúng túng, chưa nghĩ tới index và giao dịch. Trả lời hành vi chưa theo STAR.",
    path: {
      status: "draft",
      goal: "Đạt mức 3/5 ở Giải quyết vấn đề và Học hỏi kỹ thuật để vượt vòng phỏng vấn kỹ thuật Backend Junior.",
      totalAmount: 1_500_000,
      sessions: [
        { title: "Thiết kế REST API và xử lý lỗi", shrmKeys: ["technical_learning", "problem_solving"], objectives: ["Thiết kế endpoint đúng chuẩn REST", "Trả mã lỗi và thông báo nhất quán"] },
        { title: "Mô hình dữ liệu, index và giao dịch", shrmKeys: ["problem_solving", "planning_execution"], objectives: ["Chọn cách nhúng hay tham chiếu", "Giải thích khi nào cần index"] },
        { title: "Mock interview tổng hợp theo STAR", shrmKeys: ["communication", "accountability"], objectives: ["Trả lời 3 câu hành vi theo STAR", "Trình bày giải pháp trong 5 phút"] },
      ],
    },
  },
  {
    key: "revision",
    name: "Đỗ Thu Trang (mẫu)",
    request: {
      title: "Chuẩn bị phỏng vấn Data Analyst",
      position: "Data Analyst (Intern)",
      description: "Em học SQL và Power BI, cần luyện cách trình bày insight và trả lời câu hỏi case study khi phỏng vấn.",
      sessionType: "mock_interview",
    },
    assessmentDaysAgo: 6,
    assessmentNote: "SQL khá (JOIN, GROUP BY ổn). Kể chuyện bằng dữ liệu còn yếu: đưa số liệu mà chưa nêu được hành động đề xuất.",
    path: {
      status: "revision_requested",
      proposedDaysAgo: 3,
      goal: "Trình bày được insight từ dữ liệu và trả lời trôi chảy case study trong vòng phỏng vấn Data Analyst.",
      revisionNote: "Em mong gộp buổi 3 và 4 lại để rút còn 3 buổi vì lịch thực tập dày, và giảm tổng phí nếu được ạ.",
      totalAmount: 2_000_000,
      sessions: [
        { title: "SQL nâng cao: window function và CTE", shrmKeys: ["technical_learning"], objectives: ["Viết truy vấn xếp hạng", "Tách truy vấn dài bằng CTE"] },
        { title: "Từ số liệu tới insight", shrmKeys: ["data_driven_decision", "problem_solving"], objectives: ["Đặt câu hỏi kinh doanh trước khi truy vấn", "Nêu được hành động đề xuất"] },
        { title: "Kể chuyện bằng dashboard", shrmKeys: ["communication"], objectives: ["Chọn biểu đồ phù hợp", "Trình bày dashboard trong 3 phút"] },
        { title: "Case study mô phỏng vòng phỏng vấn", shrmKeys: ["data_driven_decision", "communication"], objectives: ["Giải case trong 30 phút", "Bảo vệ kết luận trước câu hỏi phản biện"] },
      ],
    },
  },
  {
    key: "proposed",
    name: "Nguyễn Minh Khang (mẫu)",
    request: {
      title: "Luyện phỏng vấn Frontend React",
      position: "Frontend Developer (Fresher)",
      description: "Em mới tốt nghiệp, làm đồ án bằng React. Cần luyện câu hỏi kỹ thuật về React, JavaScript và cách trình bày dự án.",
      sessionType: "mock_interview",
    },
    assessmentDaysAgo: 4,
    assessmentNote: "Hiểu component và hook cơ bản. Chưa giải thích được vì sao component render lại. Trình bày đồ án còn dài, thiếu vai trò cá nhân.",
    path: {
      status: "proposed",
      proposedDaysAgo: 1,
      goal: "Tự tin trả lời câu hỏi React/JavaScript cốt lõi và trình bày đồ án rõ vai trò cá nhân trong 5 phút.",
      totalAmount: 1_800_000,
      sessions: [
        { title: "JavaScript cốt lõi: closure, event loop, promise", shrmKeys: ["technical_learning"], objectives: ["Giải thích event loop bằng ví dụ", "Xử lý lỗi với async/await"] },
        { title: "React: render, state và tối ưu hiệu năng", shrmKeys: ["technical_learning", "problem_solving"], objectives: ["Chỉ ra nguyên nhân render lại", "Dùng memo đúng chỗ"] },
        { title: "Trình bày đồ án theo STAR", shrmKeys: ["communication", "accountability"], objectives: ["Nêu rõ vai trò cá nhân", "Gói gọn trong 5 phút"] },
        { title: "Mock interview tổng hợp", shrmKeys: ["communication", "problem_solving"], objectives: ["Hoàn thành 1 vòng phỏng vấn 45 phút", "Nhận phản hồi theo tiêu chí"] },
      ],
    },
  },
  {
    key: "active",
    name: "Trần Hoài Nam (mẫu)",
    request: {
      title: "Lộ trình phỏng vấn Fullstack",
      position: "Fullstack Developer (Junior)",
      description: "Em làm Fullstack 8 tháng ở startup, muốn chuyển sang công ty lớn. Cần luyện system design cơ bản và câu hỏi hành vi.",
      sessionType: "mock_interview",
    },
    assessmentDaysAgo: 20,
    assessmentNote: "Kỹ thuật khá, làm được tính năng end-to-end. Chưa có tư duy thiết kế hệ thống, chưa biết ước lượng tải. Câu hỏi hành vi trả lời chung chung.",
    path: {
      status: "active",
      proposedDaysAgo: 17,
      acceptedDaysAgo: 16,
      paidDaysAgo: 15,
      goal: "Vượt vòng System Design cơ bản và vòng hành vi cho vị trí Fullstack Junior ở công ty sản phẩm.",
      totalAmount: 2_400_000,
      sessions: [
        {
          title: "Kiến trúc web: client, server, cache, CDN", shrmKeys: ["technical_learning", "problem_solving"],
          objectives: ["Vẽ luồng request đầy đủ", "Giải thích vai trò của cache"],
          done: { daysAgo: 12, outcome: "passed", scores: { technical_learning: 4, problem_solving: 3 }, summary: "Vẽ được luồng request đầy đủ, giải thích cache rõ ràng.", strengths: ["Nắm chắc HTTP và cache", "Chủ động hỏi yêu cầu"], improvements: ["Ước lượng số liệu còn chậm"] },
        },
        {
          title: "Thiết kế hệ thống: rút gọn link", shrmKeys: ["problem_solving", "planning_execution"],
          objectives: ["Ước lượng tải và dung lượng", "Chọn cơ sở dữ liệu và giải thích đánh đổi"],
          done: { daysAgo: 6, outcome: "not_passed", scores: { problem_solving: 2, planning_execution: 2 }, summary: "Thiết kế đúng hướng nhưng bỏ qua ước lượng tải và chưa xử lý trùng mã.", strengths: ["Trình bày mạch lạc"], improvements: ["Ước lượng QPS trước khi chọn kiến trúc", "Nêu được cách tránh trùng mã rút gọn"] },
          retake: { inDays: 2, time: "20:30", title: "Thiết kế hệ thống: rút gọn link (học lại)" },
        },
        { title: "Câu hỏi hành vi theo STAR", shrmKeys: ["communication", "teamwork"], objectives: ["Chuẩn bị 5 câu chuyện STAR", "Trả lời câu hỏi xung đột trong nhóm"] },
        { title: "Mock interview tổng hợp", shrmKeys: ["communication", "problem_solving"], objectives: ["Hoàn thành 1 vòng phỏng vấn 60 phút", "Tự đánh giá theo tiêu chí"] },
      ],
    },
  },
  {
    key: "completed",
    name: "Võ Thanh Tâm (mẫu)",
    request: {
      title: "Luyện phỏng vấn Tester / QA",
      position: "QA Engineer (Fresher)",
      description: "Em muốn chuyển từ test thủ công sang QA, cần luyện viết test case và trả lời câu hỏi về quy trình kiểm thử.",
      sessionType: "mock_interview",
    },
    assessmentDaysAgo: 40,
    assessmentNote: "Cẩn thận, có kinh nghiệm test thủ công. Viết test case còn thiếu trường hợp biên. Chưa biết ưu tiên lỗi theo mức độ ảnh hưởng.",
    path: {
      status: "completed",
      proposedDaysAgo: 37,
      acceptedDaysAgo: 36,
      paidDaysAgo: 35,
      completedDaysAgo: 8,
      goal: "Viết test case đầy đủ trường hợp biên và trả lời vững câu hỏi quy trình kiểm thử ở vòng phỏng vấn QA.",
      totalAmount: 1_200_000,
      sessions: [
        {
          title: "Kỹ thuật thiết kế test case", shrmKeys: ["problem_solving"],
          objectives: ["Áp dụng phân vùng tương đương", "Liệt kê giá trị biên"],
          done: { daysAgo: 28, outcome: "passed", scores: { problem_solving: 4 }, summary: "Áp dụng tốt phân vùng tương đương và giá trị biên.", strengths: ["Tư duy có hệ thống"], improvements: ["Thêm trường hợp dữ liệu rỗng"] },
        },
        {
          title: "Báo lỗi và ưu tiên lỗi", shrmKeys: ["communication", "accountability"],
          objectives: ["Viết bug report tái hiện được", "Phân loại mức độ nghiêm trọng"],
          done: { daysAgo: 18, outcome: "passed", scores: { communication: 4, accountability: 4 }, summary: "Bug report rõ ràng, phân loại mức độ hợp lý.", strengths: ["Mô tả bước tái hiện chính xác"], improvements: [] },
        },
        {
          title: "Mock interview QA tổng hợp", shrmKeys: ["communication", "problem_solving"],
          objectives: ["Trả lời câu hỏi quy trình kiểm thử", "Giải bài viết test case trong 20 phút"],
          done: { daysAgo: 8, outcome: "passed", scores: { communication: 4, problem_solving: 4 }, summary: "Sẵn sàng cho vòng phỏng vấn QA Fresher.", strengths: ["Trả lời tự tin, có ví dụ"], improvements: ["Tìm hiểu thêm kiểm thử tự động"] },
        },
      ],
    },
  },
];

/** Lấy mentor đích: User role mentor + document Mentor. */
async function loadMentor(email) {
  const user = await User.findOne({ email }).select("_id name email role").lean();
  if (!user) throw new Error(`Không tìm thấy tài khoản ${email}.`);
  if (user.role !== "mentor") throw new Error(`${email} đang là role "${user.role}", không phải mentor.`);
  const mentor = await Mentor.findOne({ userId: user._id }).select("_id name pricing isActive isVerified").lean();
  if (!mentor) throw new Error(`${email} chưa có hồ sơ Mentor (chạy npm run sync:mentor-profiles).`);
  // requestActor() chỉ nhận Mentor isActive + isVerified; thiếu thì trang lộ trình trả 403 dù đã có dữ liệu.
  if (mentor.isActive === false || mentor.isVerified !== true) {
    throw new Error(`Hồ sơ Mentor của ${email} chưa được duyệt hoặc đang bị khóa (isVerified=${mentor.isVerified}, isActive=${mentor.isActive}).`);
  }
  return { user, mentor };
}

/** Đếm và (khi `write`) xóa dữ liệu demo của mentor. */
async function removeDemo(mentor, { write }) {
  const candidates = await User.find({ email: demoEmailPattern(mentor._id) }).select("_id").lean();
  const ids = candidates.map((c) => c._id);
  const paths = await LearningPath.find({ mentorId: mentor._id, candidateId: { $in: ids } }).select("_id").lean();
  const pathIds = paths.map((p) => p._id);
  const counts = {
    users: ids.length,
    requests: await MentorshipRequest.countDocuments({ userId: { $in: ids } }),
    bookings: await Booking.countDocuments({ userId: { $in: ids }, mentorId: mentor._id }),
    paths: pathIds.length,
    sessions: await LearningPathSession.countDocuments({ pathId: { $in: pathIds } }),
  };
  if (write && ids.length) {
    await LearningPathSession.deleteMany({ pathId: { $in: pathIds } });
    await LearningPath.deleteMany({ _id: { $in: pathIds } });
    await Booking.deleteMany({ userId: { $in: ids }, mentorId: mentor._id });
    await MentorshipRequest.deleteMany({ userId: { $in: ids } });
    await Notification.deleteMany({ userId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
  }
  return counts;
}

/** Tìm giờ trống cho booking tương lai (tránh index chống trùng lịch mentor/ngày/giờ). */
async function freeSlot(mentorId, startTs, time) {
  for (let i = 0; i < 14; i += 1) {
    const date = vnDate(startTs + i * DAY);
    const taken = await Booking.exists({ mentorId, date, timeSlot: time, status: { $in: ["pending", "confirmed", "in_progress"] } });
    if (!taken) return date;
  }
  throw new Error("Không tìm được giờ trống cho buổi học lại trong 14 ngày tới.");
}

async function createScenario(s, { mentor, mentorUser, rate, passwordHash, now }) {
  const at = (daysAgo) => new Date(now - daysAgo * DAY);
  const candidate = await User.create({
    name: s.name,
    email: demoEmail(s.key, mentor._id),
    role: "customer",
    isEmailVerified: true,
    ...(passwordHash ? { passwordHash } : {}),
  });

  const offerId = new mongoose.Types.ObjectId();
  const requestCreatedAt = at(s.assessmentDaysAgo + 3);
  const request = await MentorshipRequest.create({
    userId: candidate._id,
    ...s.request,
    availability: "Tối thứ 2, 4, 6 sau 19:00",
    budget: s.path?.totalAmount ?? 1_500_000,
    status: s.path && s.path.status !== "draft" ? "path_proposed" : "assessing",
    selectedOfferId: offerId,
    selectedMentorId: mentor._id,
    cvName: `CV_${s.key}.pdf`,
    jdName: `JD_${s.key}.pdf`,
    cvData: Buffer.from(`CV mẫu của ${s.name}`),
    jdData: Buffer.from(`JD mẫu cho ${s.request.position}`),
    offers: [{
      _id: offerId,
      mentorId: mentor._id,
      message: `Chào bạn, mình là ${mentorUser.name}. Mình sẽ bắt đầu bằng một buổi đánh giá 0đ để hiểu mức hiện tại của bạn rồi đề xuất lộ trình phù hợp.`,
      availability: "Tối các ngày trong tuần",
      priceEstimate: s.path?.totalAmount ?? 1_500_000,
    }],
    createdAt: requestCreatedAt,
  });

  const assessmentAt = at(s.assessmentDaysAgo);
  const assessment = await Booking.create({
    userId: candidate._id,
    mentorId: mentor._id,
    mentorshipRequestId: request._id,
    date: vnDate(assessmentAt.getTime()),
    timeSlot: "19:00",
    durationMinutes: 30,
    sessionType: "assessment",
    status: "completed",
    completedAt: assessmentAt,
    mentorNotes: s.assessmentNote,
    mentorEarningsCreditedAt: assessmentAt,
    ...assessmentBookingMoney({ paidAt: assessmentAt }),
  });
  await MentorshipRequest.updateOne({ _id: request._id }, { $set: { assessmentBookingId: assessment._id } });

  if (!s.path) return { candidate, path: null, sessions: 0 };

  const p = s.path;
  const isDraft = p.status === "draft";
  const money = planLearningPathMoney(p.totalAmount, p.sessions.length, rate);
  const path = await LearningPath.create({
    candidateId: candidate._id,
    mentorId: mentor._id,
    mentorshipRequestId: request._id,
    assessmentBookingId: assessment._id,
    goal: p.goal,
    status: p.status,
    version: 1,
    revisionNote: p.revisionNote ?? "",
    totalAmount: p.totalAmount,
    platformFeeRate: rate,
    paymentRef: p.paidDaysAgo ? `PI${String(candidate._id).slice(-8).toUpperCase()}` : "",
    ...(p.proposedDaysAgo ? { proposedAt: at(p.proposedDaysAgo) } : {}),
    ...(p.acceptedDaysAgo ? { acceptedAt: at(p.acceptedDaysAgo) } : {}),
    ...(p.paidDaysAgo ? { paidAt: at(p.paidDaysAgo) } : {}),
    ...(p.completedDaysAgo ? { completedAt: at(p.completedDaysAgo) } : {}),
  });

  let sessionCount = 0;
  for (const [i, def] of p.sessions.entries()) {
    const shareAmount = isDraft ? 0 : money[i].shareAmount;
    const base = { pathId: path._id, order: i + 1, title: def.title, objectives: def.objectives, shrmKeys: def.shrmKeys, shareAmount };
    if (!def.done) {
      await LearningPathSession.create({ ...base, status: "planned" });
      sessionCount += 1;
      continue;
    }
    const doneAt = at(def.done.daysAgo);
    const session = await LearningPathSession.create({
      ...base,
      status: "done",
      outcome: def.done.outcome,
      doneAt,
      feedback: {
        summary: def.done.summary,
        strengths: def.done.strengths,
        improvements: def.done.improvements,
        scores: Object.entries(def.done.scores).map(([shrmKey, score]) => ({ shrmKey, score })),
        frameworkVersion: "2026-11-v1",
        suggestedOutcome: def.done.outcome,
      },
    });
    const booking = await Booking.create({
      userId: candidate._id,
      mentorId: mentor._id,
      learningPathId: path._id,
      learningPathSessionId: session._id,
      date: vnDate(doneAt.getTime()),
      timeSlot: "20:00",
      durationMinutes: 60,
      sessionType: "custom",
      status: "completed",
      completedAt: doneAt,
      mentorEarningsCreditedAt: doneAt,
      ...learningPathBookingMoney({ shareAmount, platformFeeRate: rate, paidAt: at(p.paidDaysAgo ?? def.done.daysAgo) }),
    });
    await LearningPathSession.updateOne({ _id: session._id }, { $set: { bookingId: booking._id } });
    sessionCount += 1;

    if (def.retake) {
      const retake = await LearningPathSession.create({
        ...base,
        title: def.retake.title,
        shareAmount: 0,
        attempt: 2,
        retakeOf: session._id,
        status: "scheduled",
      });
      const date = await freeSlot(mentor._id, now + def.retake.inDays * DAY, def.retake.time);
      const retakeBooking = await Booking.create({
        userId: candidate._id,
        mentorId: mentor._id,
        learningPathId: path._id,
        learningPathSessionId: retake._id,
        date,
        timeSlot: def.retake.time,
        durationMinutes: 60,
        sessionType: "custom",
        status: "confirmed",
        ...learningPathBookingMoney({ shareAmount: 0, platformFeeRate: rate, paidAt: at(p.paidDaysAgo) }),
      });
      await LearningPathSession.updateOne({ _id: retake._id }, { $set: { bookingId: retakeBooking._id } });
      sessionCount += 1;
    }
  }
  return { candidate, path, sessions: sessionCount };
}

async function createAllScenarios({ mentor, mentorUser, candidatePassword, log = console.log }) {
  const rate = typeof mentor.pricing?.platformFeeRate === "number" ? mentor.pricing.platformFeeRate : 0.2;
  const passwordHash = candidatePassword ? await bcrypt.hash(candidatePassword, 10) : "";
  const now = Date.now();
  const created = [];
  for (const s of SCENARIOS) {
    const r = await createScenario(s, { mentor, mentorUser, rate, passwordHash, now });
    created.push({ key: s.key, name: s.name, email: r.candidate.email, status: r.path?.status || "ready" });
    log(`  ✓ ${s.name} <${r.candidate.email}>: ${r.path ? `lộ trình ${r.path.status} (${r.sessions} buổi)` : "yêu cầu sẵn sàng soạn"}`);
  }
  return created;
}

/**
 * Dùng khi đã kết nối DB (seed:demo-staging): xóa bản demo cũ của mentor rồi tạo lại 6 kịch bản.
 * Trả danh sách `{ key, name, email, status }` để in tài khoản đăng nhập.
 */
export async function applyMentorLearningPathDemo({ mentorEmail, candidatePassword = "", log = console.log }) {
  const { user: mentorUser, mentor } = await loadMentor(String(mentorEmail || "").trim().toLowerCase());
  await removeDemo(mentor, { write: true });
  return createAllScenarios({ mentor, mentorUser, candidatePassword, log });
}

export async function seedMentorLearningPathDemo(args) {
  if (!args.mentorEmail) throw new Error("Thiếu --mentor-email <email>.");
  const uri = process.env.TARGET_MONGO_URI?.trim() || process.env.MONGO_URI;
  if (!uri) throw new Error("Thiếu TARGET_MONGO_URI / MONGO_URI.");
  const host = uri.replace(/\/\/[^@/]*@/, "//***@").replace(/\?.*$/, "");
  const mode = args.remove ? "XÓA" : args.apply ? "GHI" : "XEM TRƯỚC (không ghi)";
  console.log(`DB: ${host}\nChế độ: ${mode}\nMentor: ${args.mentorEmail}`);

  await mongoose.connect(uri);
  try {
    const { user: mentorUser, mentor } = await loadMentor(args.mentorEmail);
    console.log(`  ✓ Mentor "${mentor.name || mentorUser.name}" (${mentor._id})`);

    const existing = await removeDemo(mentor, { write: args.apply || args.remove });
    console.log(`  Dữ liệu demo cũ: ${JSON.stringify(existing)}${args.apply || args.remove ? " → đã xóa" : ""}`);
    if (args.remove) return;

    if (!args.apply) {
      console.log("\nSẽ tạo:");
      for (const s of SCENARIOS) {
        console.log(`  - ${demoEmail(s.key, mentor._id)} · ${s.name} · ${s.path ? `lộ trình ${s.path.status}, ${s.path.sessions.length} buổi, ${s.path.totalAmount.toLocaleString("vi-VN")}đ` : "chưa có lộ trình (Sẵn sàng soạn)"}`);
      }
      console.log("\nThêm --apply để ghi.");
      return;
    }

    await createAllScenarios({ mentor, mentorUser, candidatePassword: args.candidatePassword });
    console.log("\nXong. Mở /mentor/learning-paths và bấm Làm mới.");
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && process.argv[1].endsWith("seedMentorLearningPathDemo.js")) {
  import("../config/loadEnv.js").then(() => seedMentorLearningPathDemo(parseArgs(process.argv.slice(2)))).catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  });
}
