import * as companyService from "../services/companyService.js";
import { cancelPracticesOfSuspendedCompany } from "../services/companyPracticeAdminService.js";
import { CompanyInvite } from "../models/CompanyInvite.js";
import { User } from "../models/User.js";
import { sendCompanyInviteEmail } from "../services/emailService.js";

export const AdminCompanyController = {
  async list(req, res) {
    const { page, limit, search, status } = req.query;
    const result = await companyService.listCompanies({ page, limit, search, status });
    return res.json({ success: true, ...result });
  },

  async create(req, res) {
    const company = await companyService.createCompany(req.body);
    return res.status(201).json({
      success: true,
      message: "Tạo công ty thành công.",
      company,
    });
  },

  async getById(req, res) {
    const company = await companyService.getCompanyById(req.params.id);
    const [invites, moderators] = await Promise.all([
      CompanyInvite.find({ companyId: req.params.id }).sort({ createdAt: -1 }).limit(10).lean(),
      User.find({ companyId: req.params.id, role: "company_moderator" }).select("name email createdAt isActive").lean(),
    ]);
    return res.json({ success: true, company, invites, moderators });
  },

  async update(req, res) {
    const company = await companyService.updateCompany(req.params.id, req.body);
    return res.json({
      success: true,
      message: "Cập nhật thông tin công ty thành công.",
      company,
    });
  },

  async toggleStatus(req, res) {
    const { status } = req.body;
    // A-02: khóa công ty hủy gói luyện và hoàn tiền ứng viên, nên bắt buộc lý do để đối soát về sau.
    const reason = String(req.body?.reason ?? "").trim();
    if (status === "suspended" && reason.length < 5) {
      return res.status(400).json({ success: false, error: "Nhập lý do tạm khóa công ty (ít nhất 5 ký tự)." });
    }
    if (reason.length > 500) return res.status(400).json({ success: false, error: "Lý do tối đa 500 ký tự." });
    const company = await companyService.setCompanyStatus(req.params.id, status);
    // CP-09b (Q20): khoá công ty thì huỷ mọi gói luyện đang chạy, hoàn phần các vòng chưa xong.
    const practices = status === "suspended"
      ? await cancelPracticesOfSuspendedCompany(company._id, { adminUserId: req.userId })
      : { cancelled: 0, refundTotal: 0 };
    res.locals.auditSummary = status === "suspended"
      ? `Tạm khóa ${company.name}${practices.cancelled ? `, hủy ${practices.cancelled} gói luyện` : ""}. Lý do: ${reason}`
      : `Mở khóa ${company.name}${reason ? `. Ghi chú: ${reason}` : ""}`;
    return res.json({
      success: true,
      message: status === "suspended"
        ? `Đã tạm khóa công ty.${practices.cancelled ? ` Đã huỷ ${practices.cancelled} gói luyện đang chạy.` : ""}`
        : "Đã mở khóa công ty.",
      company,
      cancelledPractices: practices,
    });
  },

  async inviteModerator(req, res) {
    const { email } = req.body;
    const result = await companyService.inviteCompanyModerator(req.params.id, email, req.userId);
    const baseUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
    const inviteUrl = `${baseUrl}/company-invite/${result.rawToken}`;
    const to = result.invite.email;

    // Gửi email tự động; lỗi mail không làm hỏng lời mời: admin vẫn có liên kết để gửi tay.
    const company = await companyService.getCompanyById(req.params.id);
    const mail = await sendCompanyInviteEmail(to, { companyName: company.name, inviteUrl, expiresAt: result.expiresAt });
    res.locals.auditSummary = `Mời HR ${to} cho ${company.name}${mail.ok ? " (đã gửi email)" : " (gửi email lỗi)"}`;

    return res.status(201).json({
      success: true,
      message: mail.ok ? `Đã gửi lời mời tới ${to}.` : `Đã tạo lời mời cho ${to}, nhưng gửi email lỗi. Sao chép liên kết để gửi tay.`,
      invite: result.invite,
      inviteUrl,
      expiresAt: result.expiresAt,
      emailSent: mail.ok,
      emailError: mail.ok ? null : mail.error || "Gửi email lỗi.",
    });
  },

  async revokeInvite(req, res) {
    const invite = await companyService.revokeCompanyInvite(req.params.id, req.params.inviteId);
    return res.json({ success: true, message: `Đã thu hồi lời mời gửi tới ${invite.email}.`, invite });
  },

  async listInvites(req, res) {
    const invites = await CompanyInvite.find({ companyId: req.params.id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, invites });
  },
};
