export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Groceries',
  'Utilities & Bills',
  'Subscriptions',
  'Loan / Installment',
  'Child Care',
  'Shopping',
  'Entertainment',
  'Health & Medical',
  'Other',
] as const;

export const COMMON_CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Groceries',
  'Utilities & Bills',
  'Subscriptions',
  'Loan / Installment',
  'Child Care',
  'Shopping',
  'Entertainment',
  'Health & Medical',
  'Salary',
  'Freelance / Sideline',
  'Allowance',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
