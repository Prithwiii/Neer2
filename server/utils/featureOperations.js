export const selectBillsForMonth = (bills, month) =>
    bills.filter((bill) => bill.month === month);

export const summarizeExpenses = (expenses, month = "") => {
    const monthlyExpenses = expenses
        .filter((expense) => !month || expense.month === month)
        .sort((left, right) => {
            const byDate = right.date.localeCompare(left.date);
            return byDate || right.createdAt - left.createdAt;
        });
    const categoryTotals = {};
    let monthTotal = 0;
    let allTimeTotal = 0;

    for (const expense of expenses) {
        allTimeTotal += Number(expense.amount);
    }
    for (const expense of monthlyExpenses) {
        monthTotal += Number(expense.amount);
        categoryTotals[expense.category] =
            Math.round(
                ((categoryTotals[expense.category] || 0) +
                    Number(expense.amount)) *
                    100
            ) / 100;
    }

    return {
        monthlyExpenses,
        summary: {
            month,
            monthTotal: Math.round(monthTotal * 100) / 100,
            monthCount: monthlyExpenses.length,
            allTimeTotal: Math.round(allTimeTotal * 100) / 100,
            allTimeCount: expenses.length,
            categoryTotals
        }
    };
};

export const maintenanceStatus = (nextMaintenance, now = new Date()) => {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const due = new Date(nextMaintenance);
    due.setHours(0, 0, 0, 0);
    const diffDays = Math.round((due - today) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return "Overdue";
    if (diffDays <= 7) return "Due";
    return "Upcoming";
};

export const maintenanceReminders = (items) =>
    items.filter((item) => item.status !== "Upcoming");
