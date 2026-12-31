import API_URL from "../config/api";
import { sessionFetch } from "./sessionFetch";

// const API_URL = "http://localhost:5000/api/books";

//GET all books
export const getBooks = async() => {
    const response = await sessionFetch(`${API_URL}/api/books`);

    if(!response.ok) {
        throw new Error("Failed to fetch books");
    }
    
    return response.json();
}

//GET one book
export const getBook = async(id) => {
    const response = await sessionFetch(`${API_URL}/api/books/${id}`);

    if(!response.ok) {
        throw new Error("Failed to fetch book");
    }
    
    return response.json();
};

//POST/create a book
export const createBook = async(bookData) => {
    const response = await sessionFetch(`${API_URL}/api/books`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bookData)
    });

    if (!response.ok) {
        throw new Error("Failed to create book");
    }
    return response.json();
};

//POST/borrow a book
export const borrowBook = async (bookId) => {
    const response = await sessionFetch(
        `${API_URL}/api/books/${bookId}/borrow`,
        {
            method: "POST",
        });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to borrow book");
    }

    return data;
};

//PUT/return book
export const returnBook = async (bookId) => {
    const response = await sessionFetch(
        `${API_URL}/api/books/${bookId}/return`,
        {
            method: "PUT",
        });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to return book");
    }

    return data;
};

//DELETE book
export const deleteBook = async (bookId) => {
    const response = await sessionFetch(
        `${API_URL}/api/books/${bookId}`,
        {
            method: "DELETE"
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to delete book");
    }

    return data; 
};