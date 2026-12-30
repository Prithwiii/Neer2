import express from "express";
import protect from "../middleware/authMiddleware.js";
import requireRole, { COMMITTEE_ROLES } from "../middleware/roleMiddleware.js";
import {
  getComplaints,
  createComplaint,
  updateComplaint,
  updateComplaintStatus,
  deleteComplaint,
} from "../controller/complaintController.js";

const router = express.Router();

router.get("/", protect, getComplaints);
router.post("/", protect, requireRole("resident", ...COMMITTEE_ROLES), createComplaint);
router.put("/:id", protect, updateComplaint);
router.patch("/:id/verify", protect, requireRole("staff", ...COMMITTEE_ROLES), updateComplaintStatus("verified"));
router.patch("/:id/reject", protect, requireRole("staff", ...COMMITTEE_ROLES), updateComplaintStatus("rejected"));
router.delete("/:id", protect, deleteComplaint);

export default router;
