import express from "express";
import { getPublicKeyDistribution } from "../services/keyManagement.js";

const router = express.Router();

router.get("/public-keys", async (_req, res) => {
    try {
        res.status(200).json(await getPublicKeyDistribution());
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

export default router;
