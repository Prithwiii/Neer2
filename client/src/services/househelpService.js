import API_URL from "../config/api";
import { sessionFetch } from "./sessionFetch";

const HH_URL = `${API_URL}/api/househelp`;

const getAuthHeaders = () => {
    return { "Content-Type": "application/json" };
};

export const getHousehelpPostings = async () => {
    const response = await sessionFetch(HH_URL, {
        method: "GET",
        headers: getAuthHeaders(),
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to fetch postings");
    }

    return data;
};

export const createHousehelpPosting = async (postingData) => {
  const response = await sessionFetch(HH_URL, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(postingData),
  });

  const data = await response.json();
//
//   const text = await response.text();

//   console.log("Status:", response.status);
//   console.log("Response:", text);

//   let data;

//   try {
//     data = JSON.parse(text);
//   } catch {
//     throw new Error(
//       `Server returned non-JSON response (${response.status}): ${text}`
//     );
//   }
//
  if (!response.ok) {
    throw new Error(data.message || "Failed to create posting");
  }

  return data;
};

export const updateHousehelpPosting = async (postingId, postingData) => {
  const response = await sessionFetch(`${HH_URL}/${postingId}`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(postingData),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to update posting");
  }

  return data;
};

export const deleteHousehelpPosting = async (postingId) => {
  const response = await sessionFetch(`${HH_URL}/${postingId}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to delete posting");
  }

  return data;
};

export const closeHousehelpPosting = async (postingId) => {
  const response = await sessionFetch(`${HH_URL}/${postingId}/close`, {
    method: "PATCH",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to close posting");
  }

  return data;
};