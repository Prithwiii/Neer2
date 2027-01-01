import {
    ENCRYPTED_BOOK_FIELDS,
    ENCRYPTED_LOAN_FIELDS,
    bookScope
} from "../models/Book.js";
import { decryptRecords, encryptFields } from "./eciesService.js";

export const encryptBookFields = (book, values) =>
    encryptFields(bookScope(book), book._id, values);

// Returns plain objects. Damaged or unencrypted books are left out.
export const decryptBooks = async (books) => {
    const decrypted = new Map();
    for (const onLoan of [false, true]) {
        const group = books.filter((book) => Boolean(book.returnDate) === onLoan);
        if (!group.length) continue;
        const fields = onLoan
            ? [...ENCRYPTED_BOOK_FIELDS, ...ENCRYPTED_LOAN_FIELDS]
            : ENCRYPTED_BOOK_FIELDS;
        const values = await decryptRecords(group, bookScope, fields);
        group.forEach((book, index) => {
            if (values[index]) decrypted.set(String(book._id), values[index]);
        });
    }

    return books
        .filter((book) => decrypted.has(String(book._id)))
        .map((book) => ({ ...book.toObject(), ...decrypted.get(String(book._id)) }));
};

export const decryptBook = async (book) => (await decryptBooks([book]))[0];
