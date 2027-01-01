import crypto from "crypto";
import bcrypt from "bcryptjs";
import Guest from "../models/Guest.js";
import {
    decryptFeatureData,
    encryptFeatureData
} from "../services/keyManagement.js";

const generatePasscode = () => {
    return crypto.randomInt(100000, 1000000).toString();
};

const readGuestData = (body) => {
    const fields = ["residentName", "flatNumber", "guestName", "guestPhone"];
    const values = {};

    for (const field of fields) {
        if (typeof body?.[field] !== "string" || !body[field].trim()) {
            return null;
        }
        values[field] = body[field].trim();
    }

    if (typeof body.visitDate !== "string" || !body.visitDate.trim()) {
        return null;
    }

    const visitDate = new Date(body.visitDate);
    if (Number.isNaN(visitDate.getTime())) {
        return null;
    }

    values.visitDate = visitDate.toISOString();
    return values;
};

export const registerGuest = async (req, res) => {
    try {
        const guestData = readGuestData(req.body);
        if (!guestData) {
            return res.status(400).json({
                message: "All fields are required and visit date must be valid."
            });
        }

        const passcode = generatePasscode();
        const passcodeHash = await bcrypt.hash(passcode, 10);
        const guest = await Guest.create({
            encryptedData: await encryptFeatureData(guestData),
            passcodeHash,
            registeredBy: req.user._id
        });

        res.status(201).json({
            message: "Guest registered successfully.",
            guestId: guest._id,
            passcode
        });
    } catch (error) {
        console.error("Register guest error:", error);
        res.status(500).json({
            message: "Failed to register guest."
        });
    }
};

export const validateGuest = async (req, res) => {
    try {
        const { residentName, flatNumber, guestPhone, passcode } = req.body || {};
        if (
            typeof residentName !== "string" ||
            !residentName.trim() ||
            typeof flatNumber !== "string" ||
            !flatNumber.trim() ||
            typeof guestPhone !== "string" ||
            !guestPhone.trim() ||
            typeof passcode !== "string" ||
            !passcode
        ) {
            return res.status(400).json({
                message: "All fields are required."});
        }

        let matchedGuest = null;
        let matchingDetailsFound = false;
        const guests = await Guest.find();
        for (const guest of guests) {
            const guestData = await decryptFeatureData(guest.encryptedData);
            if (
                guestData.residentName !== residentName.trim() ||
                guestData.flatNumber !== flatNumber.trim() ||
                guestData.guestPhone !== guestPhone.trim()
            ) {
                continue;
            }

            matchingDetailsFound = true;
            const validPasscode = await bcrypt.compare(
                passcode, guest.passcodeHash
            );

            if (validPasscode) {
                matchedGuest = guest;
                break;
            }
        }

        if (!matchingDetailsFound) {
            return res.status(404).json({
                message: "No matching guest registration found."
            });
        }

        if (!matchedGuest) {
            return res.status(401).json({
                message: "Invalid guest passcode."
            });
        }

        if (matchedGuest.checkedIn) {
            return res.status(409).json({
                message: "This guest pass has already been used."
            });
        }

        res.status(200).json({
            message: "Guest validated successfully.",
            guest: {
                _id: matchedGuest._id,
                ...(await decryptFeatureData(matchedGuest.encryptedData)),
                checkedIn: matchedGuest.checkedIn
            }
        });

    } catch (error) {
        console.error("Validate guest error:", error);

        res.status(500).json({
            message: "Failed to validate guest."
        });
    }
};

export const confirmGuestVisit = async (req, res) => {
    try {
        const {id} = req.params;
        const guest = await Guest.findById(id);

        if(!guest){
            return res.status(404).json({
                message: "Guest registration not found."
            });
        }

        if(guest.checkedIn) {
            return res.status(409).json({
                message: "This guest has already checked in."
            });
        }

        guest.checkedIn = true;
        guest.checkedInAt = new Date();

        await guest.save();
        const guestData = await decryptFeatureData(guest.encryptedData);

        res.status(200).json({
            message: "Guest visit confirmed successfully.",
            guest: {
                _id: guest._id,
                guestName: guestData.guestName,
                residentName: guestData.residentName,
                flatNumber: guestData.flatNumber,
                checkedIn: guest.checkedIn,
                checkedInAt: guest.checkedInAt
            }
        });

    } catch (error) {
        console.error("Confirm guest visit error:", error);

        res.status(500).json({
            message: "Failed to confirm guest visit."
        });
    } 
};