import express from "express";

import {
    getBook,
    getBooks,
    createBook,
    borrowBook,
    returnBook,
    deleteBook
} from "../controller/bookController.js";

import protect from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", getBooks);
router.get("/:id", getBook);
router.post("/", protect, createBook);
router.post("/:id/borrow", protect, borrowBook);
router.put("/:id/return", protect, returnBook);
router.delete("/:id", protect, deleteBook);

export default router;