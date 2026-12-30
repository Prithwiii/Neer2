import express from "express";
import Bill from "../models/Bill.js";
import protect from "../middleware/authMiddleware.js";
import { decryptFeatureData, encryptFeatureData } from "../services/keyManagement.js";
import { selectBillsForMonth } from "../utils/featureOperations.js";

const router = express.Router();
const CATEGORIES = [
  "Electricity",
  "Gas",
  "Water",
  "Internet",
  "Maintenance Fee",
  "Security Fee",
  "Other",
];

const lastDayOfMonth = (year, monthIndex) =>
  new Date(year, monthIndex + 1, 0).getDate();

const shiftDueDateToMonth = (dueDate, targetMonth) => {
  const day = Number(dueDate.slice(8, 10));
  const [year, month] = targetMonth.split("-").map(Number);
  const safeDay = Math.min(day, lastDayOfMonth(year, month - 1));
  return `${targetMonth}-${String(safeDay).padStart(2, "0")}`;
};

const readBillData = (bill) => decryptFeatureData(bill.encryptedData);

const readBill = async (bill) => ({
  _id: bill._id,
  user: bill.user,
  ...(await readBillData(bill)),
  createdAt: bill.createdAt,
  updatedAt: bill.updatedAt,
});

const writeBill = async (bill, data) => {
  bill.encryptedData = await encryptFeatureData(data);
  await bill.save();
  return readBill(bill);
};

const createBill = async (userId, data) =>
  Bill.create({
    user: userId,
    encryptedData: await encryptFeatureData(data),
  });

const generateRecurringBills = async (userId, month, today) => {
  const storedBills = await Bill.find({ user: userId });
  const previous = [];

  for (const bill of storedBills) {
    const data = await readBill(bill);
    if (data.recurring && data.month < month) previous.push(data);
  }
  previous.sort((left, right) => right.month.localeCompare(left.month));

  const latestByName = new Map();
  for (const bill of previous) {
    if (!latestByName.has(bill.name)) latestByName.set(bill.name, bill);
  }

  const created = [];
  for (const template of latestByName.values()) {
    const dueDate = shiftDueDateToMonth(template.dueDate, month);
    const status = dueDate < today ? "overdue" : "pending";
    const bill = await createBill(userId, {
      name: template.name,
      amount: template.amount,
      category: template.category,
      dueDate,
      month,
      status,
      paidDate: null,
      note: template.note,
      recurring: true,
    });
    created.push(await readBill(bill));
  }

  created.sort((left, right) => left.dueDate.localeCompare(right.dueDate));
  return created;
};

router.get("/", protect, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const month =
      typeof req.query.month === "string"
        ? req.query.month
        : today.slice(0, 7);
    const storedBills = await Bill.find({ user: req.user._id });
    const userBills = [];

    for (const storedBill of storedBills) {
      userBills.push({ storedBill, data: await readBillData(storedBill) });
    }
    const billsForMonth = selectBillsForMonth(
      userBills.map(({ storedBill, data }) => ({ storedBill, ...data })),
      month
    );
    const bills = [];

    for (const billForMonth of billsForMonth) {
      const { storedBill, ...data } = billForMonth;
      if (data.status === "pending" && data.dueDate < today) {
        data.status = "overdue";
        bills.push(await writeBill(storedBill, data));
      } else {
        bills.push(await readBill(storedBill));
      }
    }

    if (bills.length === 0) {
      return res.json(await generateRecurringBills(req.user._id, month, today));
    }

    bills.sort((left, right) => left.dueDate.localeCompare(right.dueDate));
    res.json(bills);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/", protect, async (req, res) => {
  try {
    const { name, amount, category, dueDate, note, recurring } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !amount ||
      typeof dueDate !== "string" ||
      !dueDate
    ) {
      return res.status(400).json({
        message: "name, amount and dueDate are required",
      });
    }
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }
    if (category && !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Category is invalid" });
    }

    const today = new Date().toISOString().slice(0, 10);
    const bill = await createBill(req.user._id, {
      name: name.trim(),
      amount: Number(amount),
      category: category || "Other",
      dueDate,
      month: dueDate.slice(0, 7),
      status: dueDate < today ? "overdue" : "pending",
      paidDate: null,
      note: typeof note === "string" ? note.trim() : "",
      recurring: !!recurring,
    });

    res.status(201).json(await readBill(bill));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put("/:id", protect, async (req, res) => {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }
    if (bill.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only edit your own bills" });
    }

    const current = await readBillData(bill);
    const { name, amount, category, dueDate, note, recurring } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !amount ||
      typeof dueDate !== "string" ||
      !dueDate
    ) {
      return res.status(400).json({
        message: "name, amount and dueDate are required",
      });
    }
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }
    if (category && !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Category is invalid" });
    }

    const today = new Date().toISOString().slice(0, 10);
    const updated = {
      ...current,
      name: name.trim(),
      amount: Number(amount),
      category: category || "Other",
      dueDate,
      month: dueDate.slice(0, 7),
      note: typeof note === "string" ? note.trim() : "",
      recurring: !!recurring,
    };
    if (updated.status !== "paid") {
      updated.status = dueDate < today ? "overdue" : "pending";
    }

    res.json(await writeBill(bill, updated));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/:id/pay", protect, async (req, res) => {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }
    if (bill.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only update your own bills" });
    }

    const data = await readBillData(bill);
    data.status = "paid";
    data.paidDate = new Date().toISOString().slice(0, 10);
    res.json(await writeBill(bill, data));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/:id/unpay", protect, async (req, res) => {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }
    if (bill.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only update your own bills" });
    }

    const data = await readBillData(bill);
    const today = new Date().toISOString().slice(0, 10);
    data.status = data.dueDate < today ? "overdue" : "pending";
    data.paidDate = null;
    res.json(await writeBill(bill, data));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.delete("/:id", protect, async (req, res) => {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }
    if (bill.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only delete your own bills" });
    }

    await bill.deleteOne();
    res.json({ message: "Bill deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
