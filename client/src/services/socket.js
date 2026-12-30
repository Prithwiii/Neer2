import { io } from "socket.io-client";
import API_URL from "../config/api";

let socket = null;

// The browser attaches the HttpOnly session cookie to the socket handshake.
export function getSocket() {
  if (socket) return socket;

  socket = io(API_URL, {
    withCredentials: true,
    autoConnect: true,
  });

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}