import mongoose from "mongoose";

// These are stored as ECIES ciphertext strings. The loan fields are only set
// while a book is borrowed.
export const ENCRYPTED_BOOK_FIELDS = ["title", "author", "description"];
export const ENCRYPTED_LOAN_FIELDS = ["borrowedAt", "returnDate"];

// populated() gives the stored ID even if the owner's account no longer exists
export const bookScope = (book) =>
    `books/${book.populated?.("owner") ?? book.owner?._id ?? book.owner}`;

const bookSchema = new mongoose.Schema(
    {
        title: { type: String, required: true },
        author: { type: String, required: true },
        description: { type: String, required: true },

        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        available: {
            type: Boolean,
            default: true
        },

        borrowedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        borrowedAt: {
            type: String,
            default: null
        },

        returnDate: {
            type: String,
            default: null
        }
    },
    {
        timestamps: true
    }
);

const Book = mongoose.model("Book", bookSchema);
export default Book;