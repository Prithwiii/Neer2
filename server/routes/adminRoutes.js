import express from "express";

import protect from "../middleware/authMiddleware.js";
import requireRole from "../middleware/roleMiddleware.js";
import {
    createStaffAccount,
    getAccounts,
    resetStaffTwoFactor,
    updateAccountRole
} from "../controller/accountManagementController.js";
import {
    approvePasswordResetRequest,
    getPasswordResetRequests,
    rejectPasswordResetRequest
} from "../controller/passwordResetController.js";

const router = express.Router();
const adminOnly = [protect, requireRole("admin")];

router.get("/accounts", adminOnly, getAccounts);
router.patch("/accounts/role", adminOnly, updateAccountRole);
router.post("/accounts/staff", adminOnly, createStaffAccount);
router.post("/accounts/:id/reset-2fa", adminOnly, resetStaffTwoFactor);
router.get("/password-reset-requests", adminOnly, getPasswordResetRequests);
router.post(
    "/password-reset-requests/:id/approve",
    adminOnly,
    approvePasswordResetRequest
);
router.post(
    "/password-reset-requests/:id/reject",
    adminOnly,
    rejectPasswordResetRequest
);

export default router;
