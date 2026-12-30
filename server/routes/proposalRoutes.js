import express from "express";
import protect from "../middleware/authMiddleware.js";
import requireRole, { COMMITTEE_ROLES } from "../middleware/roleMiddleware.js";
import {
  createProposal,
  getProposals,
  voteOnProposal,
} from "../controller/proposalController.js";

const router = express.Router();

router.post("/", protect, requireRole(...COMMITTEE_ROLES), createProposal);
router.get("/", protect, getProposals);
router.post("/:id/vote", protect, voteOnProposal);

export default router;