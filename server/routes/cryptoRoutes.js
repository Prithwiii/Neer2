import express from "express";
import { getEccPublicKeyDistribution } from "../services/eccKeyManagement.js";
import { getPublicKeyDistribution } from "../services/keyManagement.js";

const router = express.Router();

router.get("/public-keys", async (_req, res) => {
    try {
        res.status(200).json(await getPublicKeyDistribution());
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.get("/public-keys/ecc", async (_req, res) => {
    try {
        res.status(200).json(await getEccPublicKeyDistribution());
    } catch (error) {
        console.error("ECC public keys unavailable:", error.message);
        res.status(500).json({ message: "ECC public keys are unavailable" });
    }
});

export default router;
