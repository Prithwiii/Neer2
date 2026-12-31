import express from "express";

import {
    registerUser,
    loginUser,
    verifyLoginTotp,
    getTotpStatus,
    beginTotpSetup,
    enableTotp,
    disableTotp,
    getProfile,
    getCurrentSession,
    logoutUser,
    refreshSessionActivity
} from "../controller/authController.js";
import protect, { protectWithoutTouch } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/login/totp", verifyLoginTotp);
router.get("/session", protectWithoutTouch, getCurrentSession);
router.post("/session/activity", protect, refreshSessionActivity);
router.post("/logout", logoutUser);
router.get("/profile", protect, getProfile);
router.get("/totp", protect, getTotpStatus);
router.post("/totp/setup", protect, beginTotpSetup);
router.post("/totp/enable", protect, enableTotp);
router.post("/totp/disable", protect, disableTotp);

export default router;