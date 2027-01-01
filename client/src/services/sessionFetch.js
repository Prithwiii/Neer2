import axios from "axios";

const SESSION_EXPIRED_EVENT = "neer:session-expired";
const SESSION_EXPIRY_EVENT = "neer:session-expiry";

const isAuthenticationEndpoint = (url) => {
  try {
    return /\/api\/auth\/(login(?:\/totp)?|register|activate|setup-code|password-reset\/(?:request|redeem)|totp\/(?:setup|enable|complete))$/.test(
      new URL(url, window.location.href).pathname
    );
  } catch {
    return false;
  }
};

const notifySessionExpired = () => {
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
};

export const notifySessionExpiry = (expiresAt) => {
  if (expiresAt) {
    window.dispatchEvent(
      new CustomEvent(SESSION_EXPIRY_EVENT, { detail: expiresAt })
    );
  }
};

export const notifySessionExpiryFromResponse = (response) => {
  const expiresAt = response.headers?.get?.("X-Session-Expires-At")
    || response.headers?.["x-session-expires-at"];
  notifySessionExpiry(expiresAt);
};

export const notifySessionExpiredFromResponse = (response, url) => {
  if (response.status === 401 && !isAuthenticationEndpoint(url)) {
    notifySessionExpired();
  }
};

export const sessionFetch = async (url, options = {}) => {
  const headers = new Headers(options.headers);
  // Strip legacy bearer headers so only the HttpOnly cookie authenticates API calls.
  headers.delete("Authorization");

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  notifySessionExpiryFromResponse(response);
  notifySessionExpiredFromResponse(response, url);
  return response;
};

export const createSessionAxios = () => {
  const client = axios.create({ withCredentials: true });

  client.interceptors.response.use(
    (response) => {
      notifySessionExpiryFromResponse(response);
      return response;
    },
    (error) => {
      const url = error.config?.url || "";
      if (error.response) {
        notifySessionExpiredFromResponse(error.response, url);
      }
      return Promise.reject(error);
    }
  );

  return client;
};

export { SESSION_EXPIRED_EVENT, SESSION_EXPIRY_EVENT };

