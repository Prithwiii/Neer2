import Notice from "../models/Notice.js";
import { hasCommitteePrivileges } from "../middleware/roleMiddleware.js";
import {
    decryptFeatureData,
    encryptFeatureData
} from "../services/keyManagement.js";

const exposeNotice = async (notice) => ({
    _id: notice._id,
    ...(await decryptFeatureData(notice.encryptedData)),
    postedBy: notice.postedBy,
    createdAt: notice.createdAt,
    updatedAt: notice.updatedAt
});

const getNotices = async (req, res) => {
    try {
        const notices = await Notice.find()
            .populate("postedBy", "username")
            .sort({ createdAt: -1 });
        res.status(200).json(await Promise.all(notices.map(exposeNotice)));
    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch notices",
            error: error.message
        });
    }
};

const createNotice = async (req, res) => {
    try {
        if (!hasCommitteePrivileges(req.user.role)) {
            return res.status(403).json({
                message: "Only committee members can post notices"
            });
        }

        const { title, description, category } = req.body;
        if (
            typeof title !== "string" ||
            !title.trim() ||
            typeof description !== "string" ||
            !description.trim()
        ) {
            return res.status(400).json({
                message: "Title and description are required"
            });
        }
        if (category && !["General", "Maintenance", "Emergency", "Event"].includes(category)) {
            return res.status(400).json({
                message: "Notice category is invalid"
            });
        }

        const notice = await Notice.create({
            encryptedData: await encryptFeatureData({
                title: title.trim(),
                description: description.trim(),
                category: category || "General"
            }),
            postedBy: req.user._id,
        });

        await notice.populate("postedBy", "username");
        res.status(201).json(await exposeNotice(notice));
    } catch (error) {
        res.status(500).json({
            message: "Failed to create notice",
            error: error.message
        });
    }
};

export {
    getNotices,
    createNotice
};