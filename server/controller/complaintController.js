import Complaint from "../models/Complaint.js";
import {
  decryptFeatureData,
  encryptFeatureData,
} from "../services/keyManagement.js";
import { COMMITTEE_ROLES } from "../middleware/roleMiddleware.js";

const REVIEWER_ROLES = ["staff", ...COMMITTEE_ROLES];

const populateComplaintUsers = (complaint) =>
  complaint
    .populate("complainant", "username email role")
    .then((populated) => populated.populate("verifiedBy", "username"))
    .then((populated) => populated.populate("rejectedBy", "username"));

const exposeComplaint = async (complaint) => ({
  _id: complaint._id,
  ...(await decryptFeatureData(complaint.encryptedData)),
  complainant: complaint.complainant,
  status: complaint.status,
  verifiedBy: complaint.verifiedBy,
  verifiedAt: complaint.verifiedAt,
  rejectedBy: complaint.rejectedBy,
  rejectedAt: complaint.rejectedAt,
  createdAt: complaint.createdAt,
  updatedAt: complaint.updatedAt,
});

const isOwner = (complaint, user) =>
  complaint.complainant.toString() === user._id.toString();

const getComplaintData = (body) => {
  const { title, description, flatNumber } = body || {};
  if (
    typeof title !== "string" ||
    !title.trim() ||
    typeof description !== "string" ||
    !description.trim() ||
    typeof flatNumber !== "string" ||
    !flatNumber.trim()
  ) {
    return null;
  }

  return {
    title: title.trim(),
    description: description.trim(),
    flatNumber: flatNumber.trim(),
  };
};

const getComplaints = async (req, res) => {
  try {
    const query = REVIEWER_ROLES.includes(req.user.role)
      ? {}
      : { $or: [{ status: "verified" }, { complainant: req.user._id }] };
    const complaints = await Complaint.find(query)
      .populate("complainant", "username email role")
      .populate("verifiedBy", "username")
      .populate("rejectedBy", "username")
      .sort({ createdAt: -1 });

    res.json(await Promise.all(complaints.map(exposeComplaint)));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch complaints", error: error.message });
  }
};

const createComplaint = async (req, res) => {
  try {
    const complaintData = getComplaintData(req.body);
    if (!complaintData) {
      return res.status(400).json({
        message: "Title, description and flat number are required",
      });
    }

    const complaint = await Complaint.create({
      encryptedData: await encryptFeatureData(complaintData),
      complainant: req.user._id,
    });

    await populateComplaintUsers(complaint);
    res.status(201).json(await exposeComplaint(complaint));
  } catch (error) {
    res.status(500).json({ message: "Failed to submit complaint", error: error.message });
  }
};

const updateComplaint = async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ message: "Complaint not found" });
    if (!isOwner(complaint, req.user)) {
      return res.status(403).json({ message: "You can only edit your own complaints" });
    }
    if (complaint.status !== "pending") {
      return res.status(400).json({ message: "Only pending complaints can be edited" });
    }

    const complaintData = getComplaintData(req.body);
    if (!complaintData) {
      return res.status(400).json({
        message: "Title, description and flat number are required",
      });
    }

    complaint.encryptedData = await encryptFeatureData(complaintData);
    await complaint.save();
    await populateComplaintUsers(complaint);
    res.json(await exposeComplaint(complaint));
  } catch (error) {
    res.status(500).json({ message: "Failed to edit complaint", error: error.message });
  }
};

const updateComplaintStatus = (status) => async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ message: "Complaint not found" });
    if (complaint.status !== "pending") {
      return res.status(400).json({ message: "Only pending complaints can be reviewed" });
    }

    complaint.status = status;
    if (status === "verified") {
      complaint.verifiedBy = req.user._id;
      complaint.verifiedAt = new Date();
      complaint.rejectedBy = null;
      complaint.rejectedAt = null;
    } else {
      complaint.rejectedBy = req.user._id;
      complaint.rejectedAt = new Date();
      complaint.verifiedBy = null;
      complaint.verifiedAt = null;
    }

    await complaint.save();
    await populateComplaintUsers(complaint);
    res.json(await exposeComplaint(complaint));
  } catch (error) {
    res.status(500).json({ message: "Failed to update complaint", error: error.message });
  }
};

const deleteComplaint = async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }
    if (!isOwner(complaint, req.user)) {
      return res.status(403).json({ message: "You can only delete your own complaints" });
    }

    await complaint.deleteOne();
    res.json({ message: "Complaint deleted", id: req.params.id });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete complaint", error: error.message });
  }
};

export {
  getComplaints,
  createComplaint,
  updateComplaint,
  updateComplaintStatus,
  deleteComplaint,
};
