import API_URL from "../config/api";
import { createSessionAxios } from "./sessionFetch";

const BASE = `${API_URL}/api/maintenance`;

const client = createSessionAxios();

export const getMaintenanceItems = async () => {
  const res = await client.get(BASE);
  return res.data;
};

export const getReminders = async () => {
  const res = await client.get(`${BASE}/reminders`);
  return res.data;
};

export const createMaintenanceItem = async (data) => {
  const res = await client.post(BASE, data);
  return res.data;
};

export const updateMaintenanceItem = async (id, data) => {
  const res = await client.put(`${BASE}/${id}`, data);
  return res.data;
};

export const deleteMaintenanceItem = async (id) => {
  const res = await client.delete(`${BASE}/${id}`);
  return res.data;
};