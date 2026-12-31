import API_URL from "../config/api";
import { sessionFetch } from "./sessionFetch";

const LOST_FOUND_API = `${API_URL}/api/lost-found`;

//GET the board, filters and the search term are all optional
export const getLostFoundPosts = async (filters) => {
    const query = new URLSearchParams();

    if (filters.search) query.set("search", filters.search);
    if (filters.type && filters.type !== "All") query.set("type", filters.type);
    if (filters.category && filters.category !== "All") {
        query.set("category", filters.category);
    }
    if (filters.status && filters.status !== "All") {
        query.set("status", filters.status);
    }

    const suffix = query.toString() ? `?${query.toString()}` : "";

    const response = await sessionFetch(`${LOST_FOUND_API}${suffix}`);

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to load the lost and found board");
    }

    return data;
};

//GET one post, this is the only response that carries the picture
export const getLostFoundPost = async (postId) => {
    const response = await sessionFetch(`${LOST_FOUND_API}/${postId}`);

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to load the post");
    }

    return data;
};

//POST/report a lost or found item
export const createLostFoundPost = async (postData) => {
    const response = await sessionFetch(LOST_FOUND_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(postData)
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to create the post");
    }

    return data;
};

//PUT/edit your own post
export const updateLostFoundPost = async (postId, postData) => {
    const response = await sessionFetch(`${LOST_FOUND_API}/${postId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(postData)
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to save the post");
    }

    return data;
};

//PATCH/mark the item as returned
export const resolveLostFoundPost = async (postId) => {
    const response = await sessionFetch(`${LOST_FOUND_API}/${postId}/resolve`, {
        method: "PATCH"
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to mark the item as returned");
    }

    return data;
};

//PATCH/put the post back on the board as active
export const reopenLostFoundPost = async (postId) => {
    const response = await sessionFetch(`${LOST_FOUND_API}/${postId}/reopen`, {
        method: "PATCH"
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to reopen the post");
    }

    return data;
};

//DELETE a post
export const deleteLostFoundPost = async (postId) => {
    const response = await sessionFetch(`${LOST_FOUND_API}/${postId}`, {
        method: "DELETE"
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to delete the post");
    }

    return data;
};
