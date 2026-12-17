import mongoose from "mongoose";
import * as mentorDashboardService from "../services/mentorDashboardService.js";
import { notifyActiveAdmins } from "../services/notificationDeliveryService.js";

/** Khung giá mentor đề xuất (VND/giờ): chặn số lẻ và số vô lý; Admin vẫn duyệt từng yêu cầu. */
const MENTOR_PRICE_MIN = 10_000;
const MENTOR_PRICE_MAX = 100_000_000;

export class MentorController {
  static async dashboard(req, res, next) {
    try {
      const result = await mentorDashboardService.getMentorDashboard(req.userId);
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, dashboard: result.dashboard });
    } catch (e) {
      next(e);
    }
  }

  static async finance(req, res, next) {
    try {
      const result = await mentorDashboardService.getMentorFinance(req.userId);
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, finance: result.finance });
    } catch (e) {
      next(e);
    }
  }

  static async analytics(req, res, next) {
    try {
      const result = await mentorDashboardService.getMentorAnalytics(req.userId);
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, analytics: result.analytics });
    } catch (e) {
      next(e);
    }
  }

  static async payout(req, res, next) {
    try {
      const result = await mentorDashboardService.requestPayout(req.userId, req.body ?? {});
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.status(201).json({ success: true, payout: result.payout });
    } catch (e) {
      next(e);
    }
  }

  static async payoutHistory(req, res, next) {
    try {
      const result = await mentorDashboardService.getMentorPayoutHistory(req.userId);
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, items: result.items });
    } catch (e) {
      next(e);
    }
  }

  static async payoutAccount(req, res, next) {
    try {
      const result = await mentorDashboardService.updatePayoutAccount(req.userId, req.body ?? {});
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, payoutAccount: result.payoutAccount });
    } catch (e) {
      next(e);
    }
  }

  static async reviews(req, res, next) {
    try {
      const result = await mentorDashboardService.getMentorReviews(req.userId);
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, items: result.items, summary: result.summary || null });
    } catch (e) {
      next(e);
    }
  }

  static async requestPriceChange(req, res, next) {
    try {
      const { newPrice } = req.body ?? {};
      if (!Number.isSafeInteger(newPrice) || newPrice < MENTOR_PRICE_MIN || newPrice > MENTOR_PRICE_MAX) {
        return res.status(400).json({
          success: false,
          error: `Mức giá phải là số nguyên từ ${MENTOR_PRICE_MIN.toLocaleString("vi-VN")}₫ đến ${MENTOR_PRICE_MAX.toLocaleString("vi-VN")}₫ mỗi giờ.`,
        });
      }

      const Mentor = mongoose.model("Mentor");
      const mentor = await Mentor.findOne({ userId: req.userId }).select("_id name pricePerHour pendingPricePerHour").lean();
      if (!mentor) {
        return res.status(404).json({ success: false, error: "Không tìm thấy hồ sơ Mentor." });
      }
      if (newPrice === mentor.pricePerHour) {
        return res.status(400).json({ success: false, error: "Mức giá mới trùng mức giá hiện tại." });
      }

      // Chỉ ghi khi chưa có yêu cầu chờ duyệt: ghi đè lúc Admin đang xem thì Admin duyệt mức giá mình chưa thấy.
      const updated = await Mentor.updateOne(
        { _id: mentor._id, pendingPricePerHour: { $in: [null, 0] } },
        { $set: { pendingPricePerHour: newPrice } },
      );
      if (updated.modifiedCount !== 1) {
        return res.status(409).json({ success: false, error: "Bạn đã có yêu cầu đổi giá đang chờ Admin duyệt." });
      }

      try {
        const name = String(mentor.name || "").trim() || "Một mentor";
        await notifyActiveAdmins({
          type: "mentor_application_submitted",
          adminPrefKey: "mentor_application_submitted",
          title: "Có yêu cầu đổi giá mentor",
          body: `${name} đề xuất đổi giá từ ${Number(mentor.pricePerHour || 0).toLocaleString("vi-VN")}₫ sang ${newPrice.toLocaleString("vi-VN")}₫ mỗi giờ, đang chờ duyệt.`,
          metadata: { mentorId: mentor._id, actionUrl: `/admin/mentors/${mentor._id}` },
        });
      } catch {
        /* không chặn yêu cầu đổi giá nếu báo admin lỗi */
      }

      res.json({ success: true, pendingPricePerHour: newPrice });
    } catch (e) {
      next(e);
    }
  }
}

