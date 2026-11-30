// Leitura da fatura do cartão do Banco do Brasil (Ourocard) a partir do texto do PDF.
// O PDF é lido pelo pdf.js (ver PdfTextExtractor.tsx), que devolve cada pedaço de texto
// com a posição na página. Aqui juntamos os pedaços em linhas e reconhecemos os lançamentos.

import { parseBRL } from '../lib/money';
import { addMonths, monthKey } from '../lib/months';

export type TextItem = { p: number; x: number; y: number; s: string };

export type ParsedTransaction = {
  /** Data da compra, AAAA-MM-DD. Nas compras parceladas é a data da compra original. */
  date: string;
  description: string;
  /** Centavos. Positivo é gasto, negativo é crédito ou estorno. */
  amount: number;
  /** Categoria que o banco colocou na fatura, como "Restaurantes". */
  bankCategory: string;
  installment: { n: number; total: number } | null;
  holder: string | null;
};

export type ParsedInvoice = {
  closingDate: string | null; // AAAA-MM-DD
  nextClosingDate: string | null;
  /** Mês sugerido para a fatura (mês do vencimento, logo depois do fechamento). */
  suggestedMonth: string | null;
  total: number | null;
  previousBalance: number;
  payments: number;
  transactions: ParsedTransaction[];
  /** Soma dos lançamentos lidos, para conferir com o total da fatura. */
  checksumOk: boolean;
  warnings: string[];
};

type Line = { p: number; y: number; cells: { x: number; s: string }[]; text: string };

export function itemsToLines(items: TextItem[], tolerance = 2.5): Line[] {
  const sorted = [...items].sort((a, b) => a.p - b.p || b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const it of sorted) {
    const s = it.s.trim();
    if (!s) continue;
    const last = lines[lines.length - 1];
    if (last && last.p === it.p && Math.abs(last.y - it.y) <= tolerance) {
      last.cells.push({ x: it.x, s });
    } else {
      lines.push({ p: it.p, y: it.y, cells: [{ x: it.x, s }], text: '' });
    }
  }
  for (const l of lines) {
    l.cells.sort((a, b) => a.x - b.x);
    l.text = l.cells.map((c) => c.s).join('  ');
  }
  return lines;
}

const DATE_RE = /^(\d{2})\/(\d{2})$/;
const MONEY_RE = /^R\$\s*-?[\d.]+,\d{2}$/;
const FULL_DATE_RE = /(\d{2})\/(\d{2})\/(\d{4})/;
const INSTALLMENT_RE = /\bPARC\s*(\d{1,2})\s*\/\s*(\d{1,2})\b/i;
const COUNTRY_RE = /^[A-Z]{2}$/;

function isoDate(d: string, m: string, y: string | number) {
  return `${y}-${m}-${d}`;
}

function findFullDateAfter(lines: Line[], label: RegExp): string | null {
  for (const l of lines) {
    if (label.test(l.text)) {
      const m = l.text.match(FULL_DATE_RE);
      if (m) return isoDate(m[1], m[2], m[3]);
    }
  }
  return null;
}

export function parseBBInvoice(items: TextItem[]): ParsedInvoice {
  const lines = itemsToLines(items);
  const warnings: string[] = [];

  const closingDate = findFullDateAfter(lines, /Fatura fechada em/i);
  const nextClosingDate = findFullDateAfter(lines, /Fechamento da pr[oó]xima fatura/i);
  const dueDate = findFullDateAfter(lines, /Vencimento/i);

  let closingYear: number;
  let closingMonth: number;
  if (closingDate) {
    closingYear = Number(closingDate.slice(0, 4));
    closingMonth = Number(closingDate.slice(5, 7));
  } else {
    const now = new Date();
    closingYear = now.getFullYear();
    closingMonth = now.getMonth() + 1;
    warnings.push('Não encontrei a data de fechamento da fatura. Confira o mês antes de salvar.');
  }

  let suggestedMonth: string | null = null;
  if (dueDate) suggestedMonth = dueDate.slice(0, 7);
  else if (closingDate) suggestedMonth = addMonths(monthKey(closingYear, closingMonth), 1);

  const yearFor = (month: number) => (month > closingMonth ? closingYear - 1 : closingYear);

  let total: number | null = null;
  let previousBalance = 0;
  let payments = 0;
  let inTable = false;
  let section = '';
  let holder: string | null = null;
  const transactions: ParsedTransaction[] = [];

  for (const line of lines) {
    const text = line.text;
    const first = line.cells[0].s;
    const lastCell = line.cells[line.cells.length - 1].s;

    if (/^Data\s+Descri[cç][aã]o/i.test(text)) {
      inTable = true;
      continue;
    }
    if (/Total da Fatura/i.test(text)) {
      const m = text.match(/R\$\s*-?[\d.]+,\d{2}/);
      if (m) total = parseBRL(m[0]);
      inTable = false;
      continue;
    }
    const holderMatch = text.match(/^(.+?)\s*\(Cart[aã]o\s*(\d{4})\)/i);
    if (holderMatch) {
      holder = `${holderMatch[1].trim()} (final ${holderMatch[2]})`;
      continue;
    }
    if (!inTable) continue;
    if (/^P[aá]gina\s+\d+/i.test(text)) continue;

    if (/SALDO FATURA ANTERIOR/i.test(text)) {
      if (MONEY_RE.test(lastCell)) previousBalance = parseBRL(lastCell) ?? 0;
      continue;
    }

    const dm = first.match(DATE_RE);
    if (dm && MONEY_RE.test(lastCell)) {
      const amount = parseBRL(lastCell);
      if (amount === null) continue;
      // células do meio: descrição (pode vir em mais de um pedaço) e país
      const middle = line.cells.slice(1, -1).map((c) => c.s);
      if (middle.length > 1 && COUNTRY_RE.test(middle[middle.length - 1])) middle.pop();
      const description = middle.join(' ').replace(/\s+/g, ' ').trim();

      if (/^pagamentos/i.test(section)) {
        payments += amount;
        continue;
      }

      const day = dm[1];
      const month = Number(dm[2]);
      const inst = description.match(INSTALLMENT_RE);
      transactions.push({
        date: isoDate(day, dm[2], yearFor(month)),
        description,
        amount,
        bankCategory: section,
        installment: inst ? { n: Number(inst[1]), total: Number(inst[2]) } : null,
        holder,
      });
      continue;
    }

    // Linha só com texto dentro da tabela: é o título de uma seção (Lazer, Restaurantes...)
    if (line.cells.length === 1 && !MONEY_RE.test(first) && !DATE_RE.test(first)) {
      section = first;
    }
  }

  const sum = transactions.reduce((acc, t) => acc + t.amount, 0);
  const checksumOk = total !== null && sum + previousBalance + payments === total;
  if (total === null) warnings.push('Não encontrei o total da fatura.');
  else if (!checksumOk) {
    warnings.push('A soma dos lançamentos lidos não bate com o total da fatura. Pode ter faltado alguma linha.');
  }
  if (transactions.length === 0) warnings.push('Nenhum lançamento encontrado. Este PDF é mesmo uma fatura do BB?');

  return {
    closingDate,
    nextClosingDate,
    suggestedMonth,
    total,
    previousBalance,
    payments,
    transactions,
    checksumOk,
    warnings,
  };
}

/** Descrição sem "PARC 03/10", para reconhecer a mesma compra parcelada entre faturas. */
export function stripInstallment(description: string): string {
  return description.replace(INSTALLMENT_RE, '').replace(/\s+/g, ' ').trim();
}

/**
 * Chave do estabelecimento, usada nas regras de categoria.
 * "DL     *UberRides Sao Paulo" -> "DL*UBERRIDES SAO"
 */
export function merchantKey(description: string): string {
  const clean = stripInstallment(description)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*\*\s*/g, '*')
    .replace(/[0-9.\-\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.split(' ').slice(0, 2).join(' ');
}
