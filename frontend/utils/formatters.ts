export function formatCAD(amount: number): string {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(amount);
}

export function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

export function formatShortDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

export function formatMonthYear(dateStr: string): string {
  try {
    const [year, month] = dateStr.split('-');
    const d = new Date(parseInt(year), parseInt(month) - 1);
    return d.toLocaleDateString('en-CA', { month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

export function daysUntil(dateStr: string): number {
  const now = new Date();
  const d = new Date(dateStr);
  const diff = d.getTime() - now.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function formatPercent(n: number): string {
  const sign = n >= 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

export const CATEGORIES = [
  'Food & Dining', 'Shopping', 'Transportation', 'Entertainment',
  'Health & Fitness', 'Bills & Utilities', 'Income', 'Transfers',
  'Travel', 'Education', 'Gifts & Donations', 'Personal Care',
  'Home', 'Business', 'Other'
];

export const CATEGORY_ICONS: Record<string, string> = {
  'Food & Dining': '🍔', 'Shopping': '🛍️', 'Transportation': '🚌',
  'Entertainment': '🎬', 'Health & Fitness': '💪', 'Bills & Utilities': '⚡',
  'Income': '💰', 'Transfers': '🔄', 'Travel': '✈️', 'Education': '📚',
  'Gifts & Donations': '🎁', 'Personal Care': '💅', 'Home': '🏠',
  'Business': '💼', 'Other': '📌'
};
