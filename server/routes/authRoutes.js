import express from "express";

import {
    registerUser,
    loginUser,
    getProfile,
    getCurrentSession,
    logoutUser,
    refreshSessionActivity
} from "../controller/authController.js";
import protect, { protectWithoutTouch } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/session", protectWithoutTouch, getCurrentSession);
router.post("/session/activity", protect, refreshSessionActivity);
router.post("/logout", logoutUser);
router.get("/profile", protect, getProfile);

export default router;