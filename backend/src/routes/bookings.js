import { invoiceHandler } from "../controllers/invoiceController.js";
import { Router } from "express";
import { authJwt } from "../middleware/authJwt.js";
import { requireVerifiedEmail } from "../middleware/requireVerifiedEmail.js";
import { requireMentor } from "../middleware/requireMentor.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { BookingsController } from "../controllers/bookingsController.js";

export const bookingsRouter = Router();

bookingsRouter.get("/", authJwt, asyncHandler(BookingsController.list));
bookingsRouter.post("/", authJwt, requireVerifiedEmail(), asyncHandler(BookingsController.create));
bookingsRouter.get("/mentor/list", authJwt, requireMentor, asyncHandler(BookingsController.listForMentor));
bookingsRouter.get("/mentor/:id", authJwt, requireMentor, asyncHandler(BookingsController.getByIdForMentor));
bookingsRouter.patch("/mentor/:id/start", authJwt, requireMentor, asyncHandler(BookingsController.startMeetingForMentor));
bookingsRouter.patch("/mentor/:id/check-in", authJwt, requireMentor, asyncHandler(BookingsController.checkInForMentor));
bookingsRouter.patch("/mentor/:id/session-capture", authJwt, requireMentor, asyncHandler(BookingsController.saveSessionCaptureForMentor));
bookingsRouter.patch("/mentor/:id/reschedule", authJwt, requireMentor, asyncHandler(BookingsController.rescheduleForMentor));
bookingsRouter.patch("/mentor/:id/cancel", authJwt, requireMentor, asyncHandler(BookingsController.cancelForMentor));
bookingsRouter.patch("/:id/submit-transfer", authJwt, asyncHandler(BookingsController.submitTransfer));
bookingsRouter.patch("/:id/confirm", authJwt, requireMentor, asyncHandler(BookingsController.confirmForMentor));
bookingsRouter.patch("/:id/start", authJwt, asyncHandler(BookingsController.startMeeting));
bookingsRouter.patch("/:id/complete", authJwt, requireMentor, asyncHandler(BookingsController.completeForMentor));
bookingsRouter.patch("/:id/prep-note", authJwt, requireMentor, asyncHandler(BookingsController.updatePrepNoteForMentor));
bookingsRouter.patch("/:id/notes", authJwt, requireMentor, asyncHandler(BookingsController.updateNotesForMentor));
bookingsRouter.patch("/:id/reschedule", authJwt, asyncHandler(BookingsController.reschedule));
bookingsRouter.patch("/:id/refund-destination", authJwt, asyncHandler(BookingsController.updateRefundDestination));
bookingsRouter.patch("/:id/mentor-cancel-resolution", authJwt, asyncHandler(BookingsController.resolveMentorCancel));
bookingsRouter.post("/:id/report-no-show", authJwt, asyncHandler(BookingsController.reportNoShow));
bookingsRouter.get("/:id/rebook-credit", authJwt, asyncHandler(BookingsController.getRebookCredit));
bookingsRouter.post("/:id/review", authJwt, asyncHandler(BookingsController.createReviewForBooking));
bookingsRouter.post("/:id/mentor-knowledge", authJwt, requireMentor, asyncHandler(BookingsController.saveMentorKnowledge));
bookingsRouter.get("/:id", authJwt, asyncHandler(BookingsController.getById));
bookingsRouter.delete("/:id", authJwt, asyncHandler(BookingsController.cancel));
bookingsRouter.get("/mentor/:id/booked-slots", asyncHandler(BookingsController.getBookedSlots));

bookingsRouter.get("/:id/invoice", authJwt, asyncHandler(invoiceHandler("booking")));
