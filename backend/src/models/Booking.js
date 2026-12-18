import mongoose from "mongoose";

const { Schema } = mongoose;

const rescheduleEntrySchema = new Schema(
  {
    oldDate: { type: String },
    oldTimeSlot: { type: String },
    newDate: { type: String },
    newTimeSlot: { type: String },
    reason: { type: String },
    changedBy: { type: String, enum: ["user", "mentor"] },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bookingSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    mentorId: { type: Schema.Types.ObjectId, ref: "Mentor", required: true },
    mentorshipRequestId: { type: Schema.Types.ObjectId, ref: "MentorshipRequest" },
    /**
     * LP-04: buổi thuộc lộ trình (kể cả học lại). Booking này KHÔNG gắn `mentorshipRequestId` (LP-02),
     * tiền đã thu trọn gói ở LearningPath → ghi sẵn field tiền bằng `utils/learningPathBookingMoney.js`.
     */
    learningPathId: { type: Schema.Types.ObjectId, ref: "LearningPath" },
    learningPathSessionId: { type: Schema.Types.ObjectId, ref: "LearningPathSession" },

    date: { type: String, required: true },
    timeSlot: { type: String, required: true },
    durationMinutes: { type: Number, required: true },
    timezone: { type: String, default: "Asia/Ho_Chi_Minh" },

    sessionType: {
      type: String,
      // "assessment": buổi đánh giá 0đ trước khi mentor soạn lộ trình (LP-04/LP-05). Khách không tự chọn được
      // qua POST /api/bookings (SESSION_TYPES trong bookingsService chỉ có 4 loại thường).
      enum: ["mock_interview", "cv_review", "career_consulting", "custom", "assessment"],
      required: true,
    },
    notes: { type: String, default: "" },
    cvFileName: { type: String, default: "" },
    jdFileName: { type: String, default: "" },
    cvFileUrl: { type: String, default: "" },
    jdFileUrl: { type: String, default: "" },
    meetingLink: { type: String, default: "" },

    status: {
      type: String,
      enum: ["pending", "confirmed", "in_progress", "completed", "cancelled", "rescheduled", "no_show"],
      default: "pending",
    },

    price: { type: Number, required: true },
    platformFeeRate: { type: Number, default: 0.3 },
    platformFee: { type: Number, required: true },
    vat: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    /** Ưu đãi plan Pro/Elite (5%/10%) — platform tự gánh, đã trừ vào platformFee & totalAmount. */
    discountRate: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    /** Mã giảm giá (coupon) khách nhập ở checkout — đã trừ vào totalAmount. */
    couponCode: { type: String, default: "" },
    couponDiscountAmount: { type: Number, default: 0 },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "refund_pending", "refunded", "partial_refund", "failed"],
      default: "pending",
    },
    paymentMethod: {
      type: String,
      // "learning_path": buổi lộ trình đã trả trong Payment trọn gói — báo cáo tài chính KHÔNG cộng booking này
      // (doanh thu lộ trình tính từ Payment ở LP-16) để tránh cộng trùng.
      enum: ["momo", "zalopay", "vnpay", "card", "transfer", "learning_path", ""],
      default: "",
    },
    paymentRef: { type: String, default: "" },
    /** Hết hạn cửa sổ CK SePay (mặc định 15 phút từ lúc tạo đơn). */
    paymentExpiresAt: { type: Date },
    /** Khách đã bấm “đã chuyển” và gửi mã tham chiếu CK (chờ admin xác nhận). */
    transferSubmittedAt: { type: Date },
    /** Audit admin xác nhận CK (để UI hiển thị truy vết, không cần join payments). */
    transferConfirmedAt: { type: Date },
    transferConfirmedBy: { type: Schema.Types.ObjectId, ref: "User" },
    transferForceConfirm: { type: Boolean, default: false },
    transferForceNote: { type: String, default: "" },
    paidAt: { type: Date },

    rescheduleHistory: [rescheduleEntrySchema],

    cancelledBy: { type: String, enum: ["user", "mentor", "system", ""], default: "" },
    cancelReason: { type: String, default: "" },
    cancelledAt: { type: Date },
    /** Sau mentor hủy (đã thanh toán): HV chọn đổi lịch / đổi mentor / hoàn tiền. */
    mentorCancelResolution: {
      type: String,
      enum: [
        "",
        "awaiting_user",
        "late_cancel_refund",
        "no_show_refund",
        /** Admin khóa cố vấn: buổi đã trả tự hủy, hoàn 100%. */
        "mentor_suspended_refund",
        "reschedule",
        "change_mentor",
        "refund",
      ],
      default: "",
    },
    mentorCancelResolutionAt: { type: Date },
    /** Credit đổi mentor sau mentor hủy (VND, từ số tiền đã thu). */
    rebookCreditVnd: { type: Number },
    rebookCreditStatus: {
      type: String,
      enum: ["", "available", "consumed"],
      default: "",
    },
    rebookCreditUsedOnBookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    /** Phần credit chưa dùng hết (mentor mới rẻ hơn) — chờ hoàn CK. */
    rebookCreditRemainderVnd: { type: Number },
    /** Booking mới dùng credit từ booking nguồn (đổi mentor). */
    creditSourceBookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    /** Snapshot khi user hủy (VND): số hoàn cho HV / số giữ lại / % hoàn (0–100). CK: admin chuyển hoàn theo `cancelRefundAmountVnd`. */
    cancelRefundAmountVnd: { type: Number },
    cancelRetainedAmountVnd: { type: Number },
    cancelRefundPercent: { type: Number },
    /** TK nhận hoàn — do HV khai báo khi hủy (CK công ty không lưu STK nguồn của khách). */
    refundReceiveBankName: { type: String, trim: true, default: "" },
    refundReceiveAccountNumber: { type: String, trim: true, default: "" },
    refundReceiveAccountHolder: { type: String, trim: true, default: "" },
    /** Admin xác nhận đã CK hoàn cho HV (sau `refund_pending`). */
    refundCompletedAt: { type: Date },
    refundCompletedBy: { type: Schema.Types.ObjectId, ref: "User" },

    mentorNotes: { type: String, default: "" },
    /** Lời dặn mentor gửi mentee trước buổi (cần chuẩn bị gì); khác `mentorNotes` là nhận xét sau buổi. */
    mentorPrepNote: { type: String, default: "", maxlength: 2000 },
    mentorPrepNoteUpdatedAt: { type: Date },
    reviewId: { type: Schema.Types.ObjectId, ref: "Review" },
    completedAt: { type: Date },
    /** Đã ghi có thu nhập vào ví mentor (tránh cộng trùng). */
    earningsClearAt: { type: Date },
    earningsClearedAt: { type: Date },
    earningsClearFailedAt: { type: Date },
    earningsNetAmount: { type: Number },
    mentorEarningsCreditedAt: { type: Date },
    /** Ảnh check-in webcam mentor trước khi vào phòng họp. */
    mentorCheckInImageUrl: { type: String, default: "" },
    mentorCheckInAt: { type: Date },
    mentorCheckInUserId: { type: Schema.Types.ObjectId, ref: "User" },
    /** Lần đầu job phát hiện buổi đã trả tiền quá giờ nhưng chưa ghi nhận kết quả. */
    staleFlaggedAt: { type: Date },
    /** Ghi chú live mentor trong buổi (STT / tag nhanh) — promote sang MentorKnowledge khi complete. */
    mentorSessionCapture: {
      transcript: { type: String, default: "" },
      questionsAsked: [{ type: String, trim: true }],
      commonMistakes: [{ type: String, trim: true }],
      keyInsights: [{ type: String, trim: true }],
      updatedAt: { type: Date },
    },
  },
  { collection: "bookings", timestamps: true }
);

bookingSchema.index({ userId: 1, status: 1 });
bookingSchema.index({ learningPathId: 1, createdAt: 1 }, { partialFilterExpression: { learningPathId: { $type: "objectId" } } });
/**
 * LP-02: mỗi yêu cầu mentor chỉ có 1 booking "thường" đang sống, nhưng buổi đánh giá 0đ
 * (`sessionType: "assessment"`) được gắn thêm cùng request. Buổi lộ trình (kể cả học lại)
 * KHÔNG gắn `mentorshipRequestId`, chỉ gắn `learningPathId`, nên không rơi vào index này.
 *
 * partialFilterExpression không hỗ trợ `$ne`/`$nin`, nên liệt kê các loại buổi bị chặn trùng
 * bằng `$in`. Thêm sessionType mới thì cân nhắc có đưa vào danh sách này không.
 * Index đổi tên (khác `mentorshipRequestId_1` cũ) → chạy `npm run db:sync-booking-indexes`
 * để drop index cũ trên DB thật.
 */
export const REQUEST_UNIQUE_SESSION_TYPES = ["mock_interview", "cv_review", "career_consulting", "custom"];
export const REQUEST_UNIQUE_INDEX_NAME = "mentorshipRequestId_regular_unique";
export const LEGACY_REQUEST_INDEX_NAME = "mentorshipRequestId_1";
bookingSchema.index(
  { mentorshipRequestId: 1 },
  {
    name: REQUEST_UNIQUE_INDEX_NAME,
    unique: true,
    partialFilterExpression: {
      mentorshipRequestId: { $type: "objectId" },
      status: { $in: ["pending", "confirmed", "in_progress", "completed", "rescheduled"] },
      sessionType: { $in: REQUEST_UNIQUE_SESSION_TYPES },
    },
  },
);
bookingSchema.index({ mentorId: 1, date: 1 });
bookingSchema.index({ status: 1 });
// Ngăn double-booking cùng mentor/ngày/giờ khi có race condition
bookingSchema.index(
  { mentorId: 1, date: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ["pending", "confirmed", "in_progress"] } } },
);
// Mã CK (paymentRef) sinh ngẫu nhiên 6 số — chặn 2 booking đang "pending" trùng mã cùng lúc,
// tránh webhook SePay khớp nhầm tiền của người này cho đơn của người khác.
bookingSchema.index(
  { paymentRef: 1 },
  { unique: true, partialFilterExpression: { paymentRef: { $gt: "" }, paymentStatus: "pending" } },
);

export const Booking = mongoose.models.Booking ?? mongoose.model("Booking", bookingSchema);
