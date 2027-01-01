import HousehelpPosting from "../models/HousehelpPosting.js";
import mongoose from "mongoose";
import {
    decryptFeatureData,
    encryptFeatureData,
} from "../services/keyManagement.js";
import { hasCommitteePrivileges } from "../middleware/roleMiddleware.js";
import {
    canDeleteHousehelpPosting,
    canEditHousehelpPosting,
} from "../utils/featureAccess.js";

const exposePosting = async (posting) => ({
    _id: posting._id,
    ...(await decryptFeatureData(posting.encryptedData)),
    status: posting.status,
    postedBy: posting.postedBy,
    closedAt: posting.closedAt,
    createdAt: posting.createdAt,
    updatedAt: posting.updatedAt,
});

const getPostingData = (body) => {
    const fields = ["residentName", "flatNumber", "hours", "mobileNumber"];
    const values = {};

    for (const field of fields) {
        if (typeof body?.[field] !== "string" || !body[field].trim()) {
            return null;
        }
        values[field] = body[field].trim();
    }

    return values;
};

export const getHousehelpPostings = async (req, res) => {
    try {
        const postings = await HousehelpPosting.find()
            .populate("postedBy", "username role")
            .sort({ createdAt: -1});

        res.status(200).json(await Promise.all(postings.map(exposePosting)));
    } catch (error) {
        console.error("Error fetching househelp postings: ", error);
        res.status(500).json({
            message: "Failed to fetch househelp postings",
        });
    }
};

export const createHousehelpPosting = async(req, res) => {
    try {
        const postingData = getPostingData(req.body);
        if (!postingData) {
            return res.status(400).json({
                message: "All fields are required",
            });
        }

        const posting = await HousehelpPosting.create({
            encryptedData: await encryptFeatureData(postingData),
            postedBy: req.user._id,
        });

        await posting.populate("postedBy", "username role");
        res.status(201).json({
            message: "Househelp posting created successfully",
            posting: await exposePosting(posting),
            });
        } catch (error) {
            console.error("Error creating househelp posting:", error);
            res.status(500).json({
            message: "Failed to create househelp posting",
            // error: error.message,
            });
    }
};

export const updateHousehelpPosting = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: "Posting not found" });
        }

        const posting = await HousehelpPosting.findById(req.params.id);
        if (!posting) {
            return res.status(404).json({ message: "Posting not found" });
        }

        if (!canEditHousehelpPosting(posting.postedBy, req.user)) {
            return res.status(403).json({
                message: "You can only edit your own househelp postings",
            });
        }

        const postingData = getPostingData(req.body);
        if (!postingData) {
            return res.status(400).json({
                message: "All fields are required",
            });
        }

        posting.encryptedData = await encryptFeatureData(postingData);
        await posting.save();
        await posting.populate("postedBy", "username role");

        res.status(200).json(await exposePosting(posting));
    } catch (error) {
        console.error("Error updating househelp posting:", error);
        res.status(500).json({ message: "Failed to update househelp posting" });
    }
};

export const deleteHousehelpPosting = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: "Posting not found" });
        }

        const posting = await HousehelpPosting.findById(req.params.id);
        if (!posting) {
            return res.status(404).json({ message: "Posting not found" });
        }

        if (!canDeleteHousehelpPosting(posting.postedBy, req.user)) {
            return res.status(403).json({
                message: "You are not authorized to delete this posting",
            });
        }

        await posting.deleteOne();
        res.status(200).json({ message: "Househelp posting deleted" });
    } catch (error) {
        console.error("Error deleting househelp posting:", error);
        res.status(500).json({ message: "Failed to delete househelp posting" });
    }
};

export const closeHousehelpPosting = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Posting not found" });
    }

    const posting = await HousehelpPosting.findById(req.params.id);

    if (!posting) {
      return res.status(404).json({
        message: "Posting not found",
      });
    }

    const isOwner =
      posting.postedBy.toString() === req.user._id.toString();

    const canModerate =
      req.user.role === "staff" || hasCommitteePrivileges(req.user.role);

    if (!isOwner && !canModerate) {
      return res.status(403).json({
        message: "You are not authorized to close this posting",
      });
    }

    if (posting.status === "closed") {
      return res.status(400).json({
        message: "Posting is already closed",
      });
    }

    posting.status = "closed";
    posting.closedAt = new Date();

    await posting.save();
    await posting.populate("postedBy", "username role");

    res.status(200).json({
      message: "Posting closed successfully",
      posting: await exposePosting(posting),
    });
  } catch (error) {
    console.error("Error closing househelp posting:", error);
    res.status(500).json({
      message: "Failed to close posting",
    });
  }
};