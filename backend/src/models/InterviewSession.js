import mongoose from "mongoose";
import { INTERACTION_EVENT_TYPES, RESPONSE_STATUSES } from "../constants/interviewInteraction.js";
import { EVALUATION_STATUSES } from "../utils/sessionEvaluation.js";

const { Schema } = mongoose;

const interviewSessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },

    hrGender: { type: String, enum: ["male", "female"], required: true },
    planAtTime: { type: String },
    questionsAllowed: { type: Number, default: 3 },

    // Câu hỏi sinh bởi LLM — grounded in SHRM/DDI framework
    questions: [
      {
        id: { type: String },
        layer: { type: String, enum: ["theory", "project", "behavior"] },
        seniority: { type: String, enum: ["fresher", "intern", "junior", "middle", "senior"] },
        // SHRM/DDI competency metadata
        competencyId:           { type: String, default: "" },
        competencyName:         { type: String, default: "" },
        ddiKeyActionTargeted:   { type: String, default: "" },
        shrmRubricExcellent:    { type: String, default: "" },
        question: { type: String },
        starGuidance: {
          situation: [{ type: String }],
          task:      [{ type: String }],
          action:    [{ type: String }],
          result:    [{ type: String }],
        },
        expectedKeywords: [{ type: String }],
        deepDive:         [{ type: String }],
        // Câu trong QuestionBank (harvest follow-up) — null với câu chưa thu hoạch
        questionBankId: { type: Schema.Types.ObjectId, ref: "QuestionBank", default: null },
        promptVersion:  { type: String, default: "" },
        // JB-06: nguồn câu. "" = session cũ (trước JB-06), không suy ra được. IV-08: "plan" = câu ngân hàng
        // do plan builder chọn (buổi theo kịch bản); câu doanh nghiệp vẫn là "company".
        source: { type: String, enum: ["", "baseline", "company", "llm_followup", "plan"], default: "" },
        // IV-08: chụp lại cấu trúc câu lúc tạo buổi (câu trong ngân hàng có thể sửa sau đó). Buổi cũ để trống.
        stage:             { type: String, default: null },
        questionType:      { type: String, default: null },
        difficulty:        { type: String, default: null },
        skillKeys:         { type: [String], default: undefined },
        skillKey:          { type: String, default: null },
        skillReason:       { type: String, default: "" },
        scored:            { type: Boolean, default: undefined },
        scoreWeight:       { type: Number, default: undefined },
        answerTimeSec:     { type: Number, default: undefined },
        transitionLineKey: { type: String, default: "" },
        // Chữ lời dẫn đọc trước câu (`config/interviewPromptLines.js`); avatar đọc lời dẫn + câu hỏi.
        transitionLine:    { type: String, default: "" },
      },
    ],
    // IV-08: kế hoạch buổi theo kịch bản (`services/interviewPlanService.js`). null = buổi cũ (baseline + follow-up).
    plan: {
      type: new Schema(
        {
          version:       { type: String, default: "" },
          seed:          { type: Number, required: true },
          scriptId:      { type: Schema.Types.ObjectId, ref: "InterviewScript", required: true },
          scriptVersion: { type: Number, required: true },
          roleCategory:  { type: String, required: true },
          level:         { type: String, default: "fresher" },
          tier:          { type: String, enum: ["free", "pro"], required: true },
          salary:        { type: Number, default: null },
          salaryBand:    { type: String, enum: ["basic", "standard", "advanced"], required: true },
          outOfRange:    { type: Boolean, default: false },
          hasJd:         { type: Boolean, default: false },
          matchedSkills: {
            type: [
              new Schema(
                {
                  skillKey: { type: String, required: true },
                  name:     { type: String, default: "" },
                  priority: { type: String, enum: ["A", "B", "C"], required: true },
                  reason:   { type: String, default: "" },
                  sources:  { type: [String], default: [] },
                  evidence: {
                    type: [new Schema({ source: String, field: String, text: String, matched: String }, { _id: false })],
                    default: [],
                  },
                },
                { _id: false },
              ),
            ],
            default: [],
          },
          skillsToAsk: {
            type: [new Schema({ skillKey: String, name: String, reason: String }, { _id: false })],
            default: [],
          },
          questionGaps: {
            type: [
              new Schema(
                { stage: String, skillKey: { type: String, default: null }, difficulty: { type: String, default: null }, reason: String },
                { _id: false },
              ),
            ],
            default: [],
          },
          // IV-18: ngưỡng xử lý im lặng (spec mục 6.3) chụp lúc tạo buổi; Admin đổi thì chỉ buổi tạo sau áp dụng.
          // IV-15: buổi được hỏi câu đào sâu (Pro + cờ INTERVIEW_PROBES_ENABLED lúc tạo buổi).
          probesEnabled: { type: Boolean, default: false },
          silence: {
            type: new Schema(
              {
                silenceCheckAfterSec: { type: Number, required: true },
                repromptWaitSec:      { type: Number, required: true },
                maxReprompts:         { type: Number, required: true },
              },
              { _id: false },
            ),
            default: null,
          },
        },
        { _id: false },
      ),
      default: null,
    },
    // JB-06 (quyết định JB-06 ngày 23/11/2026): câu doanh nghiệp chèn sau 3 câu baseline, tối đa 2 câu,
    // cùng một doanh nghiệp. Chấm rubric (JB-07) đọc `rubricId` ở đây.
    companyQuestions: {
      type: [
        new Schema(
          {
            questionId: { type: Schema.Types.ObjectId, ref: "QuestionBank", required: true },
            companyId:  { type: Schema.Types.ObjectId, ref: "Company", required: true },
            jobPostId:  { type: Schema.Types.ObjectId, ref: "JobPost", default: null },
            rubricId:   { type: Schema.Types.ObjectId, ref: "CompanyRubric", default: null },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    inferredRole:      { type: String, default: "" },
    inferredSeniority: { type: String, default: "" },
    coverageScore: {
      keywordScore: { type: Number, default: 0 },
      skillScore:   { type: Number, default: 0 },
    },

    // Competency Profile — SHRM/DDI detection result (dùng cho accumulation & analytics)
    competencyProfile: {
      roleCategory:       { type: String, default: "" },
      competencyIds:      [{ type: String }],
      competencyCoverage: [{ type: String }],
      detectedFromText:   [{ type: String }],
      generatedAt:        { type: String, default: "" },
    },

    answers: [
      {
        questionIndex: { type: Number },
        questionText: { type: String },
        transcript: { type: String, default: "" },
        wordCount: { type: Number, default: 0 },
        durationSeconds: { type: Number, default: 0 },
        recordedAt: { type: Date },
        questionBankId: { type: Schema.Types.ObjectId, ref: "QuestionBank", default: null },
        // IV-10: kết quả xử lý im lặng (spec mục 6.2). null ở buổi trước IV-10.
        responseStatus: { type: String, enum: [...RESPONSE_STATUSES, null], default: null },
        // IV-15: câu đào sâu đã duyệt (tối đa 1 / câu chính); AI chỉ chọn key. Trả lời gộp vào câu chính khi chấm.
        probe: {
          type: new Schema(
            {
              key: { type: String, required: true },
              text: { type: String, required: true },
              reason: { type: String, default: "" },
              promptVersion: { type: String, default: "" },
              selectedAt: { type: Date, required: true },
              transcript: { type: String, default: "" },
              durationSeconds: { type: Number, default: 0 },
            },
            { _id: false },
          ),
          default: undefined,
        },
        interactionEvents: {
          type: [
            new Schema(
              { type: { type: String, enum: INTERACTION_EVENT_TYPES, required: true }, at: { type: Date, required: true } },
              { _id: false },
            ),
          ],
          default: undefined,
        },
        // LLM chấm thiếu tiêu chí (sau retry) → điểm fallback 3 + vào hàng đợi moderator
        evaluationIncomplete: { type: Boolean, default: false },
        incompleteFields:     [{ type: String }],
        // JB-07: câu doanh nghiệp chấm thêm theo rubric công ty (bên cạnh SHRM/DDI ở feedback.perQuestion).
        // Mỗi tiêu chí: điểm 0–5 và trích dẫn nguyên văn từ transcript (server đã kiểm, không khớp thì "").
        // Tên tiêu chí / shrmKey chụp lại lúc chấm, vì rubric có thể đổi version sau đó.
        rubricScores: {
          type: [
            new Schema(
              {
                criterionKey:  { type: String, required: true }, // _id của tiêu chí trong CompanyRubric.criteria
                criterionName: { type: String, default: "" },
                shrmKey:       { type: String, default: "" },
                weight:        { type: Number, default: 0 },
                score:         { type: Number, min: 0, max: 5, required: true },
                evidenceQuote: { type: String, default: "" },
              },
              { _id: false },
            ),
          ],
          default: undefined,
        },
        // Trạng thái chấm rubric: có `scoredAt` thì không chấm lại. `failed` được chấm bù ở lần evaluate sau.
        rubricScoring: {
          type: new Schema(
            {
              status:        { type: String, enum: ["scored", "no_answer", "failed"], required: true },
              rubricId:      { type: Schema.Types.ObjectId, ref: "CompanyRubric", default: null },
              companyId:     { type: Schema.Types.ObjectId, ref: "Company", default: null },
              promptVersion: { type: String, default: "" },
              model:         { type: String, default: "" },
              scoredAt:      { type: Date, default: null },
              error:         { type: String, default: "" },
            },
            { _id: false },
          ),
          default: null,
        },
        // Moderator chấm lại — KHÔNG ghi đè điểm AI gốc (feedback.perQuestion), lưu song song
        moderatorOverride: {
          type: new Schema(
            {
              scores: {
                clarity:     { type: Number, min: 0, max: 5 },
                structure:   { type: Number, min: 0, max: 5 },
                relevance:   { type: Number, min: 0, max: 5 },
                credibility: { type: Number, min: 0, max: 5 },
              },
              overall:   { type: Number, min: 0, max: 5 },
              shrmLevel: { type: String, enum: ["excellent", "proficient", "developing"] },
              note:      { type: String, default: "" },
              by:        { type: Schema.Types.ObjectId, ref: "User" },
              at:        { type: Date },
            },
            { _id: false },
          ),
          default: null,
        },
        // Red flag phát hiện real-time trên client (redFlagDetector.js) — nói xấu công ty cũ,
        // đổ lỗi/thiếu trách nhiệm, ngôn từ không chuyên nghiệp/phân biệt đối xử. Lưu lại để
        // hiện cho ứng viên xem lại ở InterviewFeedback.jsx.
        redFlags: [
          {
            categoryId:     { type: String },
            label:          { type: String },
            severity:       { type: String, enum: ["medium", "high"] },
            matchedKeyword: { type: String },
          },
        ],
        behavioralData: {
          // Audio (Web Audio API)
          responseLatencyMs:   { type: Number, default: 0 },
          silenceRatio:        { type: Number, default: 0 },
          silenceEvents:       { type: Number, default: 0 },
          avgAmplitude:        { type: Number, default: 0 },
          amplitudeVariance:   { type: Number, default: 0 },
          // Text analysis
          hedgeWordCount:      { type: Number, default: 0 },
          hedgeWords:          [{ type: String }],
          vocabularyDiversity: { type: Number, default: 0 },
          // Face — MediaPipe FaceMesh (realtime, in-browser)
          eyeContactScore:     { type: Number, default: 0 },
          headStabilityScore:  { type: Number, default: 0 },
          facePresenceRatio:   { type: Number, default: 0 },
          distractionEvents:   { type: Number, default: 0 },
          // Emotion — Google Cloud Vision (1 snapshot/question)
          emotion: {
            joy:           { type: Number, default: 0 }, // 1=VERY_UNLIKELY … 5=VERY_LIKELY
            sorrow:        { type: Number, default: 0 },
            anger:         { type: Number, default: 0 },
            surprise:      { type: Number, default: 0 },
            headPanAngle:  { type: Number, default: 0 },
            headTiltAngle: { type: Number, default: 0 },
            lightingOk:    { type: Boolean, default: true },
          },
        },
      },
    ],

    // Session-level behavioral summary (computed on client, saved on complete)
    behavioralSummary: {
      avgResponseLatencyMs:   { type: Number, default: 0 },
      avgSilenceRatio:        { type: Number, default: 0 },
      avgEyeContactScore:     { type: Number, default: 0 },
      avgHeadStabilityScore:  { type: Number, default: 0 },
      totalHedgeWords:        { type: Number, default: 0 },
      avgVocabularyDiversity: { type: Number, default: 0 },
      avgAmplitudeVariance:   { type: Number, default: 0 },
      overallConfidenceScore: { type: Number, default: 0 }, // 0–5 composite
      dominantEmotion:        { type: String, default: "" },
    },

    feedback: {
      overallScore: { type: Number, min: 0, max: 100 },
      communication: { type: Number, min: 0, max: 100 },
      confidence: { type: Number, min: 0, max: 100 },
      structure: { type: Number, min: 0, max: 100 },
      content: { type: Number, min: 0, max: 100 },
      timing: { type: Number, min: 0, max: 100 },
      generalComment: { type: String },
      perQuestion: [
        {
          questionIndex: { type: Number },
          score:    { type: Number },   // 0–100, bằng overall5 * 20
          badge:    { type: String, enum: ["Xuất sắc", "Tốt", "Cần cải thiện"] },
          strengths:    [{ type: String }],
          improvements: [{ type: String }],
          // Fields từ LLM evaluation (SHRM/DDI grounded)
          scores: {
            clarity:     { type: Number, default: 0 },
            structure:   { type: Number, default: 0 },
            relevance:   { type: Number, default: 0 },
            credibility: { type: Number, default: 0 },
          },
          shrmLevel:  { type: String, default: "" },
          suggestion: { type: String, default: "" },
          overall5:   { type: Number, default: 0 },
        },
      ],
      isLockedForFree: { type: Boolean, default: false },
      // Phiên bản prompt chấm điểm (EVAL_PROMPT_VERSION) — đo drift theo version
      promptVersion: { type: String, default: "" },
    },

    status: {
      type: String,
      enum: ["in_progress", "completed", "abandoned"],
      default: "in_progress",
    },
    totalDurationSeconds: { type: Number, default: 0 },
    completedAt: { type: Date },
    /** N-07: lúc job đánh `abandoned` (buổi `in_progress` quá `INTERVIEW_ABANDON_AFTER_MS`). */
    abandonedAt: { type: Date },
    /**
     * BR-11 (đề xuất al): lượt `quota.interviewUsed` đã trừ khi tạo buổi.
     * `resetAt` chụp `User.quota.resetAt` lúc trừ (nhận biết kỳ quota); `refundedAt` có khi buổi bỏ dở chưa có câu trả lời
     * được hoàn lượt; `refundSkipped` khi không hoàn: `period_changed` (kỳ quota đã đổi: reset tháng, mua gói), `nothing_used` (lượt đã bằng 0). Buổi tạo trước thay đổi này
     * không có field, job không hoàn.
     */
    quotaCharge: {
      type: new Schema(
        {
          resetAt: { type: Date, default: null },
          refundedAt: { type: Date, default: null },
          refundSkipped: { type: String, enum: ["", "period_changed", "nothing_used"], default: "" },
        },
        { _id: false },
      ),
      default: undefined,
    },
    feedbackGeneratedAt: { type: Date },
    // IV-11: kết quả do Platform Moderator chốt (`utils/sessionEvaluation.js`). null = buổi cũ (kết quả AI ở `feedback`).
    evaluationStatus: { type: String, enum: [...EVALUATION_STATUSES, null], default: null },
    // Bản chấm nháp của AI, cùng shape `feedback` + `evaluatedAt`; perQuestion[i] thêm `evaluationIncomplete`,
    // `incompleteFields`, `rubricScores` (chụp lúc chấm). Không bao giờ trả cho ứng viên, mentor, doanh nghiệp.
    aiDraftEvaluation: { type: Schema.Types.Mixed, default: null },
    // Kết quả đã chốt (IV-12): shape `feedback` + `mode`, `finalizedBy`, `finalizedAt`; perQuestion[i] có thể có
    // `rubricScores` (điểm rubric câu doanh nghiệp đã chốt).
    finalEvaluation: { type: Schema.Types.Mixed, default: null },
    // JB-07: khóa ngắn khi đang chấm rubric, để 2 request evaluate cùng lúc không gọi LLM 2 lần.
    rubricScoringClaimedAt: { type: Date, default: null },

    reportPdfUrl: { type: String, default: "" },
    shareToken: { type: String, default: "", index: true },
    shareTokenExpiresAt: { type: Date },
  },
  { collection: "interview_sessions", timestamps: true }
);

interviewSessionSchema.index({ userId: 1, createdAt: -1 });
interviewSessionSchema.index({ status: 1 });
// Accumulation queries: tìm sessions cùng role/competency để lấy few-shot examples
interviewSessionSchema.index({ "competencyProfile.roleCategory": 1, status: 1, createdAt: -1 });
interviewSessionSchema.index({ "competencyProfile.competencyIds": 1, status: 1 });
interviewSessionSchema.index({ evaluationStatus: 1, completedAt: 1 }, { partialFilterExpression: { evaluationStatus: { $type: "string" } } });

/** N-07: buổi `in_progress` tạo quá 24 giờ thì coi là bỏ dở. */
export const INTERVIEW_ABANDON_AFTER_MS = 24 * 60 * 60 * 1000;
/** N-07: điều kiện Mongo loại buổi bỏ dở khỏi thống kê. Trải vào query: `{ ...EXCLUDE_ABANDONED_SESSIONS, createdAt }`. */
export const EXCLUDE_ABANDONED_SESSIONS = Object.freeze({ status: { $ne: "abandoned" } });

export const InterviewSession =
  mongoose.models.InterviewSession ?? mongoose.model("InterviewSession", interviewSessionSchema);
