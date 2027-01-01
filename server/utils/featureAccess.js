import { hasCommitteePrivileges } from "../middleware/roleMiddleware.js";

const idString = (value) => String(value?._id || value);

export const getFamilySheetAccess = (sheet, memberIds, userId) => {
    const requestedUserId = idString(userId);
    const isOwner = idString(sheet.owner) === requestedUserId;
    const isMember = (memberIds || []).some(
        (member) => idString(member) === requestedUserId
    );

    return { isOwner, isMember, canAccess: isOwner || isMember };
};

export const canEditFamilyExpense = (isOwner, addedBy, userId) =>
    isOwner || idString(addedBy) === idString(userId);

export const canEditHousehelpPosting = (postedBy, user) =>
    Boolean(postedBy && user?._id) &&
    idString(postedBy) === idString(user._id);

export const canDeleteHousehelpPosting = (postedBy, user) =>
    canEditHousehelpPosting(postedBy, user) ||
    hasCommitteePrivileges(user?.role);

export const upsertProposalVote = (votes, residentId, vote) => {
    const existing = votes.find(
        (item) => idString(item.resident) === idString(residentId)
    );
    if (existing) {
        existing.vote = vote;
    } else {
        votes.push({ resident: residentId, vote });
    }
    return votes;
};
