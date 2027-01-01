import mongoose from "mongoose";

import Contact, {
  CONTACT_CATEGORIES,
  ENCRYPTED_CONTACT_FIELDS,
  contactScope,
} from "../models/Contact.js";
import { decryptRecords, encryptFields } from "../services/eciesService.js";

const MAX_TEXT_LENGTH = 100;
const PHONE_NUMBER = /^\+?[0-9][0-9 ()-]{1,19}$/;

// Which categories each role may add contacts to. Only admins handle emergency
// contacts. The client has the same list in pages/ContactDirectory.jsx.
const MANAGED_CATEGORIES = {
  admin: ["emergency", "committee", "other"],
  committee: ["committee", "other"],
  staff: ["staff", "other"],
  resident: ["other"],
};

const canManage = (user, category) =>
  Boolean(MANAGED_CATEGORIES[user.role]?.includes(category));

// Any admin may change any emergency contact. Every other contact can only be
// changed by the account that added it. Contacts with no owner (the built-in
// ones) are looked after by admins.
const canModify = (user, { category, createdBy }) => {
  if (category === "emergency" || !createdBy) return user.role === "admin";
  return (
    canManage(user, category) && String(createdBy) === String(user._id)
  );
};

const forbid = (res) =>
  res
    .status(403)
    .json({ message: "You are not allowed to change this contact" });

const readContacts = async (filter, user) => {
  const documents = await Contact.find(filter).lean();
  const details = await decryptRecords(
    documents,
    contactScope,
    ENCRYPTED_CONTACT_FIELDS
  );

  return documents
    .map((document, index) => ({
      _id: document._id,
      category: document.category,
      canEdit: canModify(user, document),
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      ...(details[index] || { unreadable: true }),
    }))
    .sort(
      (left, right) =>
        left.category.localeCompare(right.category) ||
        (left.name || "").localeCompare(right.name || "")
    );
};

// Returns { category, details } or { message } when the input is not valid.
const parseContact = (body = {}) => {
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  const category = text(body.category).toLowerCase();
  const details = {
    name: text(body.name),
    phone: text(body.phone),
    designation: text(body.designation),
  };

  if (!CONTACT_CATEGORIES.includes(category)) {
    return { message: "Invalid contact category" };
  }
  if (!details.name || !details.phone || !details.designation) {
    return { message: "Name, phone and designation are required" };
  }
  if (
    details.name.length > MAX_TEXT_LENGTH ||
    details.designation.length > MAX_TEXT_LENGTH
  ) {
    return {
      message: `Name and designation must be ${MAX_TEXT_LENGTH} characters or fewer`,
    };
  }
  if (!PHONE_NUMBER.test(details.phone)) {
    return { message: "Enter a valid phone number" };
  }
  return { category, details };
};

const encryptAndSave = async (contact, { category, details }) => {
  contact.category = category;
  contact.set(
    await encryptFields(contactScope(contact), contact._id, details)
  );
  await contact.save();
  return { _id: contact._id, category, ...details };
};

const findContact = (id) =>
  mongoose.isValidObjectId(id) ? Contact.findById(id) : null;

const sendError = (res, message, error) => {
  console.error(`${message}:`, error.message);
  res.status(500).json({ message });
};

const getContacts = async (req, res) => {
  try {
    res.json(await readContacts({}, req.user));
  } catch (error) {
    sendError(res, "Failed to load contact directory", error);
  }
};

const getContactsByCategory = async (req, res) => {
  try {
    const category = req.params.category.toLowerCase();

    if (!CONTACT_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Invalid contact category" });
    }

    res.json(await readContacts({ category }, req.user));
  } catch (error) {
    sendError(res, "Failed to load contact list", error);
  }
};

const createContact = async (req, res) => {
  try {
    const input = parseContact(req.body);
    if (input.message) return res.status(400).json({ message: input.message });
    if (!canManage(req.user, input.category)) return forbid(res);

    const contact = new Contact({ createdBy: req.user._id });
    res.status(201).json(await encryptAndSave(contact, input));
  } catch (error) {
    sendError(res, "Failed to add contact", error);
  }
};

const updateContact = async (req, res) => {
  try {
    const input = parseContact(req.body);
    if (input.message) return res.status(400).json({ message: input.message });

    const contact = await findContact(req.params.id);
    if (!contact) return res.status(404).json({ message: "Contact not found" });
    // checks both where the contact is now and where it is being moved to
    if (
      !canModify(req.user, contact) ||
      !canModify(req.user, {
        category: input.category,
        createdBy: contact.createdBy,
      })
    ) {
      return forbid(res);
    }

    res.json(await encryptAndSave(contact, input));
  } catch (error) {
    sendError(res, "Failed to update contact", error);
  }
};

const deleteContact = async (req, res) => {
  try {
    const contact = await findContact(req.params.id);
    if (!contact) return res.status(404).json({ message: "Contact not found" });

    if (!canModify(req.user, contact)) return forbid(res);

    await contact.deleteOne();
    res.json({ message: "Contact deleted" });
  } catch (error) {
    sendError(res, "Failed to delete contact", error);
  }
};

export {
  getContacts,
  getContactsByCategory,
  createContact,
  updateContact,
  deleteContact,
};
