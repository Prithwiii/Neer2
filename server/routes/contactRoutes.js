import express from "express";

import protect from "../middleware/authMiddleware.js";
import {
  getContacts,
  getContactsByCategory,
  createContact,
  updateContact,
  deleteContact,
} from "../controller/contactController.js";

const router = express.Router();
// any logged-in user may call these; the controller checks what they may change
router.get("/", protect, getContacts);
router.get("/:category", protect, getContactsByCategory);
router.post("/", protect, createContact);
router.put("/:id", protect, updateContact);
router.delete("/:id", protect, deleteContact);

export default router;
