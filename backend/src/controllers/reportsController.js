import * as reportsService from "../services/reportsService.js";

export class ReportsController {
  static async create(req, res, next) {
    try {
      const result = await reportsService.createReport(req.userId, req.body ?? {});
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.status(201).json({
        success: true,
        reportId: result.reportId,
        ...(result.moderationItemId && { moderationItemId: result.moderationItemId }),
      });
    } catch (e) {
      next(e);
    }
  }

  /** GET /api/reports/mentor-eligibility/:mentorId — FE ẩn nút "Báo cáo mentor" khi người xem không có quan hệ với mentor. */
  static async mentorEligibility(req, res) {
    const result = await reportsService.mentorReportEligibility(req.userId, req.params.mentorId);
    if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
    res.json({ success: true, eligibility: { canReport: result.canReport, reason: result.reason } });
  }
}
