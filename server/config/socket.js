import { Server } from "socket.io";
import Message from "../models/Message.js";
import { CLIENT_ORIGIN, SESSION_COOKIE_NAME } from "../config/session.js";
import {
  getActiveSessionExpiry,
  isSessionActive,
  readCookie,
  resolveUserSession
} from "../services/serverSession.js";
import {
  encryptChatMessage,
  verifyChatIntegrity
} from "../services/chatCrypto.js";
import { getStoredEncryptedUserField } from "../services/userDataCrypto.js";

let io;

export const setIO = (socketIO) => {
  io = socketIO;
};

export const getIO = () => {
  return io;
};

// Wraps the existing HTTP server with a single shared Socket.io server
// used by three features: Intercom ("register" event), community Chat
// ("sendMessage"/"newMessage"), and Alerts/Messages (via req.app.get("io")
// in server.js, using the same io instance set here).
export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      // Use the same exact frontend origin as the REST API.
      origin: CLIENT_ORIGIN,
      credentials: true,
    },
  });

  // The HttpOnly session cookie authenticates sockets without exposing the
  // session credential to client JavaScript.
  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      if (origin && origin !== CLIENT_ORIGIN) {
        return next(new Error("Request origin is not allowed"));
      }

      const token = readCookie(
        socket.handshake.headers.cookie,
        SESSION_COOKIE_NAME
      );
      if (!token) {
        return next();
      }

      const resolved = await resolveUserSession(token, { touch: false });
      if (!resolved) {
        return next(new Error("Session expired or invalid"));
      }
      socket.user = resolved.user;
      socket.data.sessionId = resolved.session._id;
      next();
    } catch (error) {
      next(error);
    }
  });

  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.user?.username || socket.id}`);
    if (socket.data.sessionId) {
      socket.join(`session-${socket.data.sessionId}`);
      let expiryTimer;
      const scheduleExpiryCheck = async () => {
        const expiresAt = await getActiveSessionExpiry(socket.data.sessionId);
        if (!expiresAt) {
          socket.disconnect(true);
          return;
        }
        expiryTimer = setTimeout(() => {
          scheduleExpiryCheck().catch((error) => {
            console.error("Could not verify socket session expiry:", error);
            socket.disconnect(true);
          });
        }, Math.max(0, expiresAt.getTime() - Date.now()) + 10);
      };
      scheduleExpiryCheck().catch((error) => {
        console.error("Could not schedule socket session expiry:", error);
        socket.disconnect(true);
      });
      socket.on("disconnect", () => clearTimeout(expiryTimer));
    }

    // --- Community Chat ---
    socket.on("sendMessage", async (payload, callback) => {
      try {
        if (
          !socket.user ||
          !await isSessionActive(socket.data.sessionId)
        ) {
          socket.disconnect(true);
          if (callback) callback({ ok: false, error: "Not authenticated" });
          return;
        }

        const text = typeof payload?.text === "string" ? payload.text.trim() : "";
        if (!text || text.length > 2000) {
          if (callback) {
            callback({
              ok: false,
              error: "Chat messages must contain 1 to 2000 characters"
            });
          }
          return;
        }

        const authenticatedFields = {
          user: socket.user._id,
          username: await getStoredEncryptedUserField(
            "username",
            socket.user._id
          ),
          role: socket.user.role
        };
        const message = new Message(authenticatedFields);
        const encryptedMessage = await encryptChatMessage({
          ...authenticatedFields,
          _id: message._id,
          text
        });
        message.set(encryptedMessage);
        verifyChatIntegrity(message);
        await message.save();

        // Broadcast to everyone connected, so all clients render from
        // the same source of truth.
        io.emit("newMessage", {
          _id: message._id,
          user: message.user,
          username: socket.user.username,
          role: message.role,
          text,
          createdAt: message.createdAt,
        });

        if (callback) callback({ ok: true });
      } catch (error) {
        if (callback) callback({ ok: false, error: error.message });
      }
    });

    // --- Intercom ---
    socket.on("register", async (userId) => {
      try {
        if (
          !socket.user ||
          userId !== socket.user._id.toString() ||
          !await isSessionActive(socket.data.sessionId)
        ) {
          return;
        }
        socket.join(`user-${socket.user._id.toString()}`);
        console.log(`User ${socket.user._id} registered for intercom`);
      } catch (error) {
        console.error("Could not validate socket registration:", error);
        socket.disconnect(true);
      }
    });

    socket.on("disconnect", () => {
      console.log(`Socket disconnected: ${socket.user?.username || socket.id}`);
    });
  });

  setIO(io);
  return io;
}