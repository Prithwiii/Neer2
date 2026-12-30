import API_URL from "../config/api";
import { createSessionAxios } from "./sessionFetch";

const BASE = `${API_URL}/api/messages`;

const client = createSessionAxios();

export const getMessages = async () => {
  const res = await client.get(BASE);
  return res.data;
};
