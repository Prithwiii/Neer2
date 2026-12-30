import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { CLIENT_ORIGIN } from "./config/session.js";

import authRoutes from "./routes/authRoutes.js";
import bookRoutes from "./routes/bookRoutes.js";
import complaintRoutes from "./routes/complaintRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import guestRoutes from "./routes/guestRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

const app = express();
app.use(cors({
  origin: CLIENT_ORIGIN,
  credentials: true,
  exposedHeaders: ["X-Session-Expires-At"]
}));
app.use((req, res, next) => {
  const mutatingMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
  const origin = req.get("origin");
  if (mutatingMethod && origin && origin !== CLIENT_ORIGIN) {
    return res.status(403).json({ message: "Request origin is not allowed" });
  }
  next();
});
app.use(cookieParser());

// the default 100kb body is too small for the optional lost and found photo,
// which is shrunk in the browser and sent inline as a data URI
app.use(express.json({ limit: "1mb" }));

app.use("/api/auth", authRoutes);
app.use("/api/books", bookRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/contacts", contactRoutes);
app.use("/api/guests", guestRoutes);
app.use("/api/admin", adminRoutes);

export default app;
