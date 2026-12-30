import express from "express";

import protect from "../middleware/authMiddleware.js";
import requireRole from "../middleware/roleMiddleware.js";
import {
    createStaffAccount,
    getAccounts,
    updateAccountRole
} from "../controller/accountManagementController.js";

const router = express.Router();
const adminOnly = [protect, requireRole("admin")];

router.get("/accounts", adminOnly, getAccounts);
router.patch("/accounts/role", adminOnly, updateAccountRole);
router.post("/accounts/staff", adminOnly, createStaffAccount);

export default router;
