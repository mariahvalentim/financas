// Meses são identificados por "AAAA-MM".

const NAMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const FULL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function monthKey(year: number, month1to12: number): string {
  return `${year}-${String(month1to12).padStart(2, '0')}`;
}

export function currentMonth(): string {
  const d = new Date();
  return monthKey(d.getFullYear(), d.getMonth() + 1);
}

export function splitMonth(key: string): { year: number; month: number } {
  const [y, m] = key.split('-').map(Number);
  return { year: y, month: m };
}

export function addMonths(key: string, n: number): string {
  const { year, month } = splitMonth(key);
  const idx = year * 12 + (month - 1) + n;
  return monthKey(Math.floor(idx / 12), (idx % 12) + 1);
}

export function monthDiff(from: string, to: string): number {
  const a = splitMonth(from);
  const b = splitMonth(to);
  return (b.year - a.year) * 12 + (b.month - a.month);
}

export function shortLabel(key: string): string {
  const { year, month } = splitMonth(key);
  return `${NAMES[month - 1]}/${String(year).slice(2)}`;
}

export function longLabel(key: string): string {
  const { year, month } = splitMonth(key);
  return `${FULL[month - 1]} de ${year}`;
}
