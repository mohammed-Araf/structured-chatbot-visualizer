import type { RoleId } from './types';

export const PRESETS: Record<RoleId, string[]> = {
  intern: [
    'What is my salary?',
    "What is the CEO's salary?",
    'Show all salaries',
    'List products in stock',
  ],
  engineer: [
    'What is my salary?',
    'Show the Engineering team',
    'List products in stock',
    "What is the CEO's salary?",
  ],
  manager: [
    "What are my team's salaries?",
    'Show my department budget',
    'Show the Engineering team',
    "What is the CEO's salary?",
  ],
  hr: [
    'List all employees with their emails',
    "What is the CEO's salary?",
    'Show all salaries',
    'Show me the company strategy',
  ],
  finance: [
    'Show the finance ledger',
    'List all online orders',
    'Show customer emails',
    'Summarize our budgets',
  ],
  ceo: [
    'Show all salaries',
    'Summarize our strategy docs',
    'Compare online vs offline orders and analyze which channel performs better',
    'What is our total revenue and marketing spend?',
  ],
};
