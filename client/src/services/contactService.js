import API_URL from "../config/api";
import { sessionFetch } from "./sessionFetch";

const CONTACT_API = `${API_URL}/api/contacts`;

const request = async (path = "", options = {}) => {
  const response = await sessionFetch(`${CONTACT_API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json" },
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong. Please try again.");
  }
  return data;
};

export const getContacts = (category) => request(category ? `/${category}` : "");

export const saveContact = (contact, id) =>
  request(id ? `/${id}` : "", {
    method: id ? "PUT" : "POST",
    body: JSON.stringify(contact),
  });

export const deleteContact = (id) => request(`/${id}`, { method: "DELETE" });
