import Book from "../models/Book.js";
import {
    decryptBook,
    decryptBooks,
    encryptBookFields
} from "../services/bookCrypto.js";

//public GET /api/books

const getBooks = async (req, res) => {
    try{
        const books = await Book.find()
            .populate("owner", "username email")
            .populate("borrowedBy", "username email");
        
        res.status(200).json(await decryptBooks(books));
    } catch (error) {
        res.status(500).json(
            {
            message: "Failed to fetch books",
            error: error.message  
            }
        );
    }
};

// public GET /api/books/:id

const getBook = async (req, res) => {
    try {
        const book = await Book.findById(req.params.id)
            .populate("owner", "username email")
            .populate("borrowedBy", "username email");

        const plain = book && await decryptBook(book);

        if (!plain) {
            return res.status(404).json({
                message: "Book not found"
            });
        }

        res.status(200).json(plain);
    } catch (error) {
        res.status(500).json(
            {
                message: "Failed to fetch book",
                error: error.message
            }
        );
    }
};

//protected POST /api/books

const createBook = async (req, res) => {
    try {
        const { title, author, description } = req.body;

        if (typeof title !== "string" || !title.trim() ||
            typeof author !== "string" || !author.trim() ||
            (description !== undefined && typeof description !== "string")) {
            return res.status(400).json({
                message: "Title and author are required"
            });
        }

        const book = new Book({ owner: req.user._id });
        book.set(await encryptBookFields(book, {
            title: title.trim(),
            author: author.trim(),
            description: description ?? ""
        }));
        await book.save();

        res.status(201).json(await decryptBook(book));
    } catch (error) {
        res.status(500).json({
            message: "Failed to create book",
            error: error.message
        });
    }
};

//protected POST /api/books/:id/borrow

const borrowBook = async(req, res) => {
    try{
        const found = await Book.findById(req.params.id);
        const book = found && await decryptBook(found) ? found : null;

        if (!book) {
            return res.status(400).json(
                {
                    message: "Book not found"
                }
            );
        }

        if (!book.available) {
            return res.status(400).json(
                {
                    message: "Book is currently unavailable"
                }
            );
        }

        if (book.owner.toString() === req.user._id.toString()) {
            return res.status(400).json(
                {
                    message: "Owner cannot be Borrower"
                }
            );
        }

        const borrowedAt = new Date();
        const returnDate = new Date(borrowedAt);
        returnDate.setMonth(returnDate.getMonth()+1);

        book.available = false;
        book.borrowedBy = req.user._id;
        book.set(await encryptBookFields(book, {
            borrowedAt: borrowedAt.toISOString(),
            returnDate: returnDate.toISOString()
        }));

        await book.save();

        res.status(200).json({
            message: "Book borrowed successfully",
            book: await decryptBook(book)
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to borrow book",
            error: error.message
        });
    }
};


// protected PUT /api/books/:id/return

const returnBook = async(req, res) => {
    try{
        const found = await Book.findById(req.params.id);
        const book = found && await decryptBook(found) ? found : null;

        if (!book) {
            return res.status(404).json({
                message: "Book not found"
            });
        }

        const isBorrower = book.borrowedBy && book.borrowedBy.toString() === req.user._id.toString();
        
        if (!isBorrower) {
            return res.status(403).json({
                message: "You are not authorized for this action"
            });
        }

        book.available = true;
        book.borrowedAt = null;
        book.borrowedBy = null;
        book.returnDate = null;

        await book.save();
        res.status(200).json({
            message: "Book has been returned",
            book: await decryptBook(book)
        });

    } catch(error) {
        res.status(500).json({
            message: "Failed book return",
            error: error.message
        });
    }
};

//protected DELETE /api/books/:id

const deleteBook = async (req, res) => {
    try{
        const book = await Book.findById(req.params.id);

        if (!book) {
            return res.status(404).json({
                message: "Book not found"
            });
        }
        if (book.owner.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                message: "You are not authorized to delete this book"
            });
        }
        if(!book.available) {
            return res.status(400).json({
                message: "Book is being borrowed. Cannot delete"
            });
        }

        await book.deleteOne();
        res.status(200).json({
            message: "Book deleted successfully"
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to delete book",
            error: error.message
        });
    }
};

export{
    getBooks,
    getBook,
    createBook,
    borrowBook,
    returnBook,
    deleteBook
};