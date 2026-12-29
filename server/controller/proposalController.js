import Proposal from "../models/proposal.js";
import {
  decryptFeatureData,
  encryptFeatureData,
} from "../services/keyManagement.js";
import { upsertProposalVote } from "../utils/featureAccess.js";

const PROPOSAL_TYPES = [
  "Budget Approval",
  "Rule Change",
  "Vendor Selection",
];

const exposeProposal = async (proposal) => ({
  _id: proposal._id,
  createdBy: proposal.createdBy,
  ...(await decryptFeatureData(proposal.encryptedData)),
  createdAt: proposal.createdAt,
  updatedAt: proposal.updatedAt,
});

const createProposal = async (req, res) => {
  try {
    const { title, description, type } = req.body;
    if (
      typeof title !== "string" ||
      !title ||
      typeof description !== "string" ||
      !description ||
      !PROPOSAL_TYPES.includes(type)
    ) {
      return res.status(400).json({ message: "Proposal details are invalid" });
    }

    const proposal = await Proposal.create({
      createdBy: req.user._id,
      encryptedData: await encryptFeatureData({
        title,
        description,
        type,
        votes: [],
      }),
    });

    res.status(201).json(await exposeProposal(proposal));
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

const getProposals = async (req, res) => {
  try {
    const proposals = await Proposal.find()
      .populate("createdBy", "username")
      .sort({ createdAt: -1 });

    res.json(await Promise.all(proposals.map(exposeProposal)));
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

const voteOnProposal = async (req, res) => {
  try {
    const { vote } = req.body;
    if (vote !== "Yes" && vote !== "No") {
      return res.status(400).json({ message: "Vote must be Yes or No" });
    }

    const proposal = await Proposal.findById(req.params.id);

    if (!proposal) {
      return res.status(404).json({
        message: "Proposal not found",
      });
    }

    const data = await decryptFeatureData(proposal.encryptedData);
    data.votes = data.votes || [];
    upsertProposalVote(data.votes, req.user._id, vote);
    proposal.encryptedData = await encryptFeatureData(data);
    await proposal.save();

    res.json(await exposeProposal(proposal));
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

export { createProposal, getProposals, voteOnProposal };
