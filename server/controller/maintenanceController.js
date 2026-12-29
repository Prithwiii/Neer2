import Maintenance from "../models/Maintenance.js";
import {
  decryptFeatureData,
  encryptFeatureData,
} from "../services/keyManagement.js";
import {
  maintenanceReminders,
  maintenanceStatus,
} from "../utils/featureOperations.js";

const CATEGORIES = ["Appliance", "Car", "Electronics", "Other"];

const readItem = async (item) => {
  const data = await decryptFeatureData(item.encryptedData);
  return {
    _id: item._id,
    user: item.user,
    ...data,
    status: maintenanceStatus(data.nextMaintenance),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
};

const storeItem = async (item, data) => {
  item.encryptedData = await encryptFeatureData(data);
  await item.save();
  return readItem(item);
};

const nextDateFrom = (lastServiced, intervalDays) => {
  const base = lastServiced ? new Date(lastServiced) : new Date();
  if (Number.isNaN(base.getTime())) {
    throw new Error("Last serviced date is invalid");
  }
  base.setDate(base.getDate() + intervalDays);
  return base.toISOString();
};

const loadItems = async (userId) => {
  const storedItems = await Maintenance.find({ user: userId });
  const items = await Promise.all(storedItems.map(readItem));
  return items.sort(
    (left, right) =>
      new Date(left.nextMaintenance) - new Date(right.nextMaintenance)
  );
};

export const getMaintenanceItems = async (req, res) => {
  try {
    res.status(200).json(await loadItems(req.user._id));
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch maintenance items",
      error: error.message,
    });
  }
};

export const getReminders = async (req, res) => {
  try {
    const items = await loadItems(req.user._id);
    res.status(200).json(maintenanceReminders(items));
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch reminders",
      error: error.message,
    });
  }
};

export const createMaintenanceItem = async (req, res) => {
  try {
    const { itemName, category, lastServiced, intervalDays, notes } = req.body;
    if (typeof itemName !== "string" || !itemName.trim()) {
      return res.status(400).json({ message: "Item name is required" });
    }

    const days =
      intervalDays === undefined || intervalDays === ""
        ? 90
        : Number(intervalDays);
    if (!Number.isInteger(days) || days < 1) {
      return res.status(400).json({ message: "Interval must be a positive number of days" });
    }

    const itemData = {
      itemName: itemName.trim(),
      category: category || "Appliance",
      lastServiced: lastServiced ? new Date(lastServiced).toISOString() : null,
      intervalDays: days,
      nextMaintenance: nextDateFrom(lastServiced, days),
      notes: typeof notes === "string" ? notes.trim() : "",
    };
    if (!CATEGORIES.includes(itemData.category)) {
      return res.status(400).json({ message: "Category is invalid" });
    }

    const item = await Maintenance.create({
      user: req.user._id,
      encryptedData: await encryptFeatureData(itemData),
    });
    res.status(201).json(await readItem(item));
  } catch (error) {
    res.status(500).json({
      message: "Failed to create maintenance item",
      error: error.message,
    });
  }
};

export const updateMaintenanceItem = async (req, res) => {
  try {
    const item = await Maintenance.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!item) {
      return res.status(404).json({ message: "Maintenance item not found" });
    }

    const current = await decryptFeatureData(item.encryptedData);
    const updates = {};
    for (const field of [
      "itemName",
      "category",
      "lastServiced",
      "intervalDays",
      "nextMaintenance",
      "notes",
    ]) {
      if (Object.hasOwn(req.body, field)) updates[field] = req.body[field];
    }

    const updated = { ...current, ...updates };
    if (Object.hasOwn(updates, "lastServiced") && !Object.hasOwn(updates, "nextMaintenance")) {
      updated.nextMaintenance = nextDateFrom(
        updated.lastServiced,
        updated.intervalDays
      );
    }
    if (Object.hasOwn(updates, "category") && !CATEGORIES.includes(updated.category)) {
      return res.status(400).json({ message: "Category is invalid" });
    }
    if (
      Object.hasOwn(updates, "intervalDays") &&
      (!Number.isInteger(Number(updated.intervalDays)) ||
        Number(updated.intervalDays) < 1)
    ) {
      return res.status(400).json({
        message: "Interval must be a positive number of days",
      });
    }
    if (Object.hasOwn(updates, "intervalDays")) {
      updated.intervalDays = Number(updated.intervalDays);
    }
    if (Object.hasOwn(updates, "itemName")) {
      if (typeof updated.itemName !== "string" || !updated.itemName.trim()) {
        return res.status(400).json({ message: "Item name is required" });
      }
      updated.itemName = updated.itemName.trim();
    }
    if (Object.hasOwn(updates, "lastServiced")) {
      if (updated.lastServiced) {
        const lastServiced = new Date(updated.lastServiced);
        if (Number.isNaN(lastServiced.getTime())) {
          return res.status(400).json({ message: "Last serviced date is invalid" });
        }
        updated.lastServiced = lastServiced.toISOString();
      } else {
        updated.lastServiced = null;
      }
    }
    if (Object.hasOwn(updates, "nextMaintenance")) {
      const nextMaintenance = new Date(updated.nextMaintenance);
      if (Number.isNaN(nextMaintenance.getTime())) {
        return res.status(400).json({ message: "Next maintenance date is invalid" });
      }
      updated.nextMaintenance = nextMaintenance.toISOString();
    }
    if (Object.hasOwn(updates, "notes") && typeof updated.notes !== "string") {
      return res.status(400).json({ message: "Notes must be text" });
    }
    if (Object.hasOwn(updates, "notes")) updated.notes = updated.notes.trim();

    res.status(200).json(await storeItem(item, updated));
  } catch (error) {
    res.status(500).json({
      message: "Failed to update maintenance item",
      error: error.message,
    });
  }
};

export const deleteMaintenanceItem = async (req, res) => {
  try {
    const item = await Maintenance.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!item) {
      return res.status(404).json({ message: "Maintenance item not found" });
    }

    res.status(200).json({ message: "Maintenance item deleted" });
  } catch (error) {
    res.status(500).json({
      message: "Failed to delete maintenance item",
      error: error.message,
    });
  }
};
