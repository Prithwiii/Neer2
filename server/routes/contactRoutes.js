import express from "express";

import protect from "../middleware/authMiddleware.js";
import requireRole from "../middleware/roleMiddleware.js";
import {
  getContacts,
  getContactsByCategory,
  createContact,
  updateContact,
  deleteContact,
} from "../controller/contactController.js";

const router = express.Router();
// the controller then checks which categories this role may change
const managers = [protect, requireRole("admin", "committee", "staff")];

router.get("/", protect, getContacts);
router.get("/:category", protect, getContactsByCategory);
router.post("/", managers, createContact);
router.put("/:id", managers, updateContact);
router.delete("/:id", managers, deleteContact);

export default router;
