// The accounting spreadsheets.
import { csv } from "../csv";
import { METHOD_NAMES, netProfit } from "./rules";
import type { Close, Expense, Month } from "./store";

export const expenseRows = (expenses: Expense[]) =>
  csv([
    ["Date", "Branch", "For", "Paid to", "Note", "Amount", "Paid how", "Due date", "Recorded by"],
    ...expenses.map((e) => [e.date, e.branchName ?? "Whole business", e.category, e.payee, e.note, e.amount, e.method ? METHOD_NAMES[e.method] : "Not paid", e.dueDate, e.who]),
  ]);

export const profitRows = (months: Month[]) =>
  csv([
    ["Month", "Sales", "Ingredient cost", "Waste", "Stock count differences", "Expenses", "Net profit", "Sales with a missing cost"],
    ...months.map((m) => [m.month, m.sales, m.cost, m.waste, m.counts, m.expenses, netProfit(m), m.uncosted]),
  ]);

/** `day` turns a moment into the restaurant's date. Money out is negative. */
export const closeRows = (closes: Close[], day: (at: Date) => string) =>
  csv([
    ["Date", "Branch", "Counted by", "Started with", "Cash sales", "Paid to suppliers", "Cash expenses", "Put in", "Taken out", "Later corrections", "Should be there", "Counted", "Difference", "Note"],
    ...closes.map((c) => [day(c.at), c.branchName, c.who, c.opening, c.sales, c.suppliers, c.expenses, c.cashIn, c.cashOut, c.corrections, c.expected, c.counted, Math.round((c.counted - c.expected) * 100) / 100, c.note]),
  ]);
