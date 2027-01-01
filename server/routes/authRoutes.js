import express from "express";

import {
    registerUser,
    loginUser,
    activateStaffAccount,
    verifyLoginTotp,
    verifySetupCode,
    getTotpStatus,
    beginTotpSetup,
    enableTotp,
    completeTotpEnrollment,
    disableTotp,
    getProfile,
    getCurrentSession,
    logoutUser,
    refreshSessionActivity
} from "../controller/authController.js";
import protect, { protectWithoutTouch } from "../middleware/authMiddleware.js";
import { requireAuthChallenge } from "../middleware/authChallengeMiddleware.js";
import {
    redeemPasswordResetCode,
    submitPasswordResetRequest
} from "../controller/passwordResetController.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/activate", activateStaffAccount);
router.post("/login", loginUser);
router.post("/password-reset/request", submitPasswordResetRequest);
router.post("/password-reset/redeem", redeemPasswordResetCode);
router.post("/login/totp", requireAuthChallenge("login"), verifyLoginTotp);
router.post("/setup-code", requireAuthChallenge("setup_code"), verifySetupCode);
router.get("/session", protectWithoutTouch, getCurrentSession);
router.post("/session/activity", protect, refreshSessionActivity);
router.post("/logout", logoutUser);
router.get("/profile", protect, getProfile);
router.get("/totp", protect, getTotpStatus);
router.post("/totp/setup", requireAuthChallenge("enroll"), beginTotpSetup);
router.post("/totp/enable", requireAuthChallenge("enroll"), enableTotp);
router.post(
    "/totp/complete",
    requireAuthChallenge("complete_enrollment"),
    completeTotpEnrollment
);
router.post("/totp/disable", protect, disableTotp);

export default router;