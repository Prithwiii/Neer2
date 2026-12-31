import API_URL from "../config/api";
import { sessionFetch } from "./sessionFetch";

const FAMILY_API = `${API_URL}/api/family-expenses`;

//GET the sheets the signed in user owns or has access to
export const getFamilySheets = async () => {
    const response = await sessionFetch(`${FAMILY_API}/sheets`);

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to load your family sheets");
    }

    return data;
};

//POST/create a family expense sheet
export const createFamilySheet = async (sheetData) => {
    const response = await sessionFetch(`${FAMILY_API}/sheets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sheetData)
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to create the family sheet");
    }

    return data;
};

//GET one family expense sheet
export const getFamilySheet = async (sheetId) => {
    const response = await sessionFetch(`${FAMILY_API}/sheets/${sheetId}`);

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to load the family sheet");
    }

    return data;
};

//PUT/rename a family expense sheet
export const updateFamilySheet = async (sheetId, sheetData) => {
    const response = await sessionFetch(`${FAMILY_API}/sheets/${sheetId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sheetData)
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to save the family sheet");
    }

    return data;
};

//DELETE a family expense sheet and everything on it
export const deleteFamilySheet = async (sheetId) => {
    const response = await sessionFetch(`${FAMILY_API}/sheets/${sheetId}`, {
        method: "DELETE"
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to delete the family sheet");
    }

    return data;
};

//GET the residents the owner can still add to the sheet
export const getAvailableMembers = async (sheetId, search) => {
    const query = search ? `?search=${encodeURIComponent(search)}` : "";

    const response = await sessionFetch(
        `${FAMILY_API}/sheets/${sheetId}/members/available${query}`
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to load the resident list");
    }

    return data;
};

//POST/give a resident access to the sheet
export const addFamilyMember = async (sheetId, userId) => {
    const response = await sessionFetch(`${FAMILY_API}/sheets/${sheetId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId })
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to add the family member");
    }

    return data;
};

//DELETE a member's access to the sheet
export const removeFamilyMember = async (sheetId, userId) => {
    const response = await sessionFetch(
        `${FAMILY_API}/sheets/${sheetId}/members/${userId}`,
        {
            method: "DELETE"
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to remove the family member");
    }

    return data;
};

//GET the expenses for one month, together with the summary figures
export const getFamilyExpenses = async (sheetId, month) => {
    const query = month ? `?month=${month}` : "";

    const response = await sessionFetch(
        `${FAMILY_API}/sheets/${sheetId}/expenses${query}`
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to load the expenses");
    }

    return data;
};

//POST/add an expense to the sheet
export const createFamilyExpense = async (sheetId, expenseData) => {
    const response = await sessionFetch(
        `${FAMILY_API}/sheets/${sheetId}/expenses`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(expenseData)
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to add the expense");
    }

    return data;
};

//PUT/edit an expense
export const updateFamilyExpense = async (expenseId, expenseData) => {
    const response = await sessionFetch(`${FAMILY_API}/expenses/${expenseId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(expenseData)
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to save the expense");
    }

    return data;
};

//DELETE an expense
export const deleteFamilyExpense = async (expenseId) => {
    const response = await sessionFetch(`${FAMILY_API}/expenses/${expenseId}`, {
        method: "DELETE"
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to delete the expense");
    }

    return data;
};
