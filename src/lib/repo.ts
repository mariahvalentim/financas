// Operações de leitura e escrita nos dados do app.
import { db, TABLES } from './db';
import { addMonths, currentMonth, monthDiff } from './months';
import { BB_CATEGORY_MAP, KEYWORD_RULES, normalizeText, type Category } from './categories';
import { merchantKey, stripInstallment, type ParsedInvoice } from '../import/bbParser';

export type FixedBill = {
  id: number;
  name: string;
  default_amount: number;
  due_day: number | null;
  category_id: number | null;
  active: number;
  sort: number;
  is_income: number;
};

export type Entry = {
  id: number;
  month: string;
  kind: 'fixa' | 'pontual' | 'parcela' | 'renda' | 'renda_extra' | 'investimento';
  description: string;
  amount: number;
  category_id: number | null;
  paid: number;
  fixed_bill_id: number | null;
  source_invoice_id: number | null;
  group_id: string | null;
  inst_n: number | null;
  inst_total: number | null;
};

export type Invoice = {
  id: number;
  month: string;
  closing_date: string | null;
  total: number;
  paid: number;
  imported_at: string;
};

export type CardItem = {
  id: number;
  invoice_id: number;
  date: string;
  description: string;
  merchant_key: string;
  amount: number;
  bank_category: string | null;
  category_id: number | null;
  inst_n: number | null;
  inst_total: number | null;
};

// ---------- categorias ----------

export function listCategories(): Category[] {
  return db.getAllSync<Category>('SELECT * FROM categories ORDER BY name COLLATE NOCASE');
}

export function addCategory(name: string, color: string) {
  db.runSync('INSERT OR IGNORE INTO categories (name, color) VALUES (?, ?)', name.trim(), color);
}

function categoryIdByName(name: string): number | null {
  return db.getFirstSync<{ id: number }>('SELECT id FROM categories WHERE name = ?', name)?.id ?? null;
}

// ---------- contas fixas ----------

/** Contas fixas (income = false) ou entradas fixas, como salário (income = true). */
export function listFixedBills(income: boolean | 'all' = false): FixedBill[] {
  const where = income === 'all' ? '' : `AND is_income = ${income ? 1 : 0}`;
  return db.getAllSync<FixedBill>(`SELECT * FROM fixed_bills WHERE active = 1 ${where} ORDER BY sort, id`);
}

export function saveFixedBill(bill: {
  id?: number;
  name: string;
  default_amount: number;
  due_day: number | null;
  category_id: number | null;
  is_income?: number;
}) {
  const thisMonth = currentMonth();
  if (bill.id) {
    const old = db.getFirstSync<FixedBill>('SELECT * FROM fixed_bills WHERE id = ?', bill.id);
    db.runSync(
      'UPDATE fixed_bills SET name = ?, default_amount = ?, due_day = ?, category_id = ? WHERE id = ?',
      bill.name,
      bill.default_amount,
      bill.due_day,
      bill.category_id,
      bill.id,
    );
    // Atualiza os meses futuros já gerados que ainda tinham o valor antigo e não foram pagos.
    db.runSync(
      `UPDATE entries SET description = ?, category_id = ?,
         amount = CASE WHEN amount = ? THEN ? ELSE amount END
       WHERE fixed_bill_id = ? AND paid = 0 AND month >= ?`,
      bill.name,
      bill.category_id,
      old?.default_amount ?? 0,
      bill.default_amount,
      bill.id,
      thisMonth,
    );
  } else {
    const max = db.getFirstSync<{ m: number | null }>('SELECT MAX(sort) AS m FROM fixed_bills')?.m ?? 0;
    const res = db.runSync(
      'INSERT INTO fixed_bills (name, default_amount, due_day, category_id, sort, is_income) VALUES (?, ?, ?, ?, ?, ?)',
      bill.name,
      bill.default_amount,
      bill.due_day,
      bill.category_id,
      max + 1,
      bill.is_income ?? 0,
    );
    // Inclui a nova conta nos meses a partir de agora que já foram abertos.
    const months = db.getAllSync<{ month: string }>(
      "SELECT DISTINCT month FROM entries WHERE kind IN ('fixa', 'renda') AND month >= ?",
      thisMonth,
    );
    for (const { month } of months) {
      insertFixedEntry(month, { ...bill, is_income: bill.is_income ?? 0, id: Number(res.lastInsertRowId) });
    }
  }
}

export function archiveFixedBill(id: number) {
  db.withTransactionSync(() => {
    db.runSync('UPDATE fixed_bills SET active = 0 WHERE id = ?', id);
    db.runSync('DELETE FROM entries WHERE fixed_bill_id = ? AND paid = 0 AND month > ?', id, currentMonth());
  });
}

function insertFixedEntry(
  month: string,
  bill: { id: number; name: string; default_amount: number; category_id: number | null; is_income: number },
) {
  db.runSync(
    'INSERT INTO entries (month, kind, description, amount, category_id, fixed_bill_id) VALUES (?, ?, ?, ?, ?, ?)',
    month,
    bill.is_income ? 'renda' : 'fixa',
    bill.name,
    bill.default_amount,
    bill.category_id,
    bill.id,
  );
}

/** Cria as contas fixas do mês (copiando o modelo) na primeira vez que o mês é aberto. */
export function ensureMonth(month: string) {
  const has = db.getFirstSync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM entries WHERE month = ? AND kind IN ('fixa', 'renda')",
    month,
  );
  if (has && has.n > 0) return;
  // Meses muito antigos não são criados automaticamente.
  if (monthDiff(month, currentMonth()) > 1) return;
  db.withTransactionSync(() => {
    for (const bill of listFixedBills('all')) insertFixedEntry(month, bill);
  });
}

// ---------- lançamentos do mês ----------

export function listEntries(month: string): Entry[] {
  return db.getAllSync<Entry>(
    `SELECT e.* FROM entries e
     LEFT JOIN fixed_bills f ON f.id = e.fixed_bill_id
     WHERE e.month = ?
     ORDER BY e.kind, COALESCE(f.sort, 999), e.id`,
    month,
  );
}

export function updateEntry(id: number, fields: Partial<Pick<Entry, 'amount' | 'paid' | 'description' | 'category_id'>>) {
  const keys = Object.keys(fields) as (keyof typeof fields)[];
  if (!keys.length) return;
  db.runSync(
    `UPDATE entries SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
    ...keys.map((k) => fields[k] as number | string | null),
    id,
  );
}

export function deleteEntry(id: number, wholeGroup = false) {
  const e = db.getFirstSync<Entry>('SELECT * FROM entries WHERE id = ?', id);
  if (!e) return;
  if (wholeGroup && e.group_id) db.runSync('DELETE FROM entries WHERE group_id = ?', e.group_id);
  else db.runSync('DELETE FROM entries WHERE id = ?', id);
}

/** Gasto pontual, à vista ou parcelado em meses seguidos. */
export function addOneOff(input: {
  description: string;
  amount: number; // valor de cada parcela
  month: string; // mês da primeira parcela
  category_id: number | null;
  installments: number;
}) {
  const n = Math.max(1, input.installments);
  const group = n > 1 ? `pontual-${Date.now()}` : null;
  db.withTransactionSync(() => {
    for (let i = 0; i < n; i++) {
      db.runSync(
        `INSERT INTO entries (month, kind, description, amount, category_id, group_id, inst_n, inst_total)
         VALUES (?, 'pontual', ?, ?, ?, ?, ?, ?)`,
        addMonths(input.month, i),
        input.description,
        input.amount,
        input.category_id,
        group,
        n > 1 ? i + 1 : null,
        n > 1 ? n : null,
      );
    }
  });
}

/**
 * Entrada extra (férias, 13º, PLR...) em cada um dos meses escolhidos.
 * Com repeatYears > 0, repete nos mesmos meses dos anos seguintes.
 */
export function addExtraIncome(input: { description: string; amount: number; months: string[]; repeatYears: number }) {
  const group = `renda-${Date.now()}`;
  db.withTransactionSync(() => {
    for (let y = 0; y <= input.repeatYears; y++) {
      for (const m of input.months) {
        db.runSync(
          "INSERT INTO entries (month, kind, description, amount, group_id) VALUES (?, 'renda_extra', ?, ?, ?)",
          addMonths(m, 12 * y),
          input.description,
          input.amount,
          group,
        );
      }
    }
  });
}

// ---------- investimentos ----------
// Só registra o dinheiro que entra (aporte) e sai (resgate). Não calcula rendimento.

/** amount positivo = aporte, negativo = resgate. */
export function addInvestment(input: { destination: string; amount: number; month: string }) {
  db.runSync(
    "INSERT INTO entries (month, kind, description, amount, paid) VALUES (?, 'investimento', ?, ?, 1)",
    input.month,
    input.destination,
    input.amount,
  );
}

export function listDestinations(): string[] {
  return db
    .getAllSync<{ description: string }>(
      "SELECT description FROM entries WHERE kind = 'investimento' GROUP BY description ORDER BY MAX(month) DESC",
    )
    .map((r) => r.description);
}

/** Total aplicado até o fim do mês (aportes menos resgates), por destino. */
export function investmentTotals(upToMonth: string): { destination: string; total: number; lastMonth: string }[] {
  return db.getAllSync(
    `SELECT description AS destination, SUM(amount) AS total, MAX(month) AS lastMonth
     FROM entries WHERE kind = 'investimento' AND month <= ?
     GROUP BY description ORDER BY total DESC`,
    upToMonth,
  );
}

// ---------- fatura do cartão ----------

export function listInvoices(): Invoice[] {
  return db.getAllSync<Invoice>('SELECT * FROM invoices ORDER BY month DESC');
}

export function getInvoice(month: string): Invoice | null {
  return db.getFirstSync<Invoice>('SELECT * FROM invoices WHERE month = ?', month);
}

export function setInvoicePaid(id: number, paid: boolean) {
  db.runSync('UPDATE invoices SET paid = ? WHERE id = ?', paid ? 1 : 0, id);
}

export function listCardItems(invoiceId: number): CardItem[] {
  return db.getAllSync<CardItem>('SELECT * FROM card_items WHERE invoice_id = ? ORDER BY date, id', invoiceId);
}

export function deleteInvoice(id: number) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM card_items WHERE invoice_id = ?', id);
    db.runSync("DELETE FROM entries WHERE kind = 'parcela' AND source_invoice_id = ?", id);
    db.runSync('DELETE FROM invoices WHERE id = ?', id);
  });
}

/** Escolhe a categoria: primeiro suas regras, depois palavras-chave, depois a categoria do banco. */
export function classify(description: string, bankCategory: string): number | null {
  const key = merchantKey(description);
  const rule = db.getFirstSync<{ category_id: number }>(
    'SELECT category_id FROM category_rules WHERE merchant_key = ?',
    key,
  );
  if (rule) return rule.category_id;
  const upper = description.toUpperCase();
  for (const r of KEYWORD_RULES) {
    if (r.pattern.test(upper)) {
      const id = categoryIdByName(r.category);
      if (id) return id;
    }
  }
  const mapped = BB_CATEGORY_MAP[normalizeText(bankCategory)];
  if (mapped) return categoryIdByName(mapped);
  return categoryIdByName('Outros');
}

/**
 * Salva a fatura no mês escolhido. Se já houver fatura nesse mês, ela é substituída.
 * As compras parceladas geram parcelas previstas nos meses seguintes.
 */
export function importInvoice(parsed: ParsedInvoice, month: string): { invoiceId: number; projected: number } {
  let invoiceId = 0;
  let projected = 0;
  db.withTransactionSync(() => {
    const existing = getInvoice(month);
    if (existing) {
      db.runSync('DELETE FROM card_items WHERE invoice_id = ?', existing.id);
      db.runSync("DELETE FROM entries WHERE kind = 'parcela' AND source_invoice_id = ?", existing.id);
      db.runSync('DELETE FROM invoices WHERE id = ?', existing.id);
    }
    const res = db.runSync(
      'INSERT INTO invoices (month, closing_date, total, imported_at) VALUES (?, ?, ?, ?)',
      month,
      parsed.closingDate,
      parsed.total ?? parsed.transactions.reduce((a, t) => a + t.amount, 0),
      new Date().toISOString(),
    );
    invoiceId = Number(res.lastInsertRowId);

    for (const t of parsed.transactions) {
      db.runSync(
        `INSERT INTO card_items (invoice_id, date, description, merchant_key, amount, bank_category, category_id, inst_n, inst_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        invoiceId,
        t.date,
        t.description,
        merchantKey(t.description),
        t.amount,
        t.bankCategory,
        classify(t.description, t.bankCategory),
        t.installment?.n ?? null,
        t.installment?.total ?? null,
      );
    }

    // A fatura mais recente é a que sabe quais parcelas ainda faltam. Se esta é a mais
    // recente, ela substitui as previsões feitas pelas faturas anteriores.
    const latest = db.getFirstSync<{ m: string }>('SELECT MAX(month) AS m FROM invoices')?.m;
    if (latest === month) {
      db.runSync("DELETE FROM entries WHERE kind = 'parcela' AND month >= ?", month);
      for (const t of parsed.transactions) {
        if (!t.installment || t.installment.n >= t.installment.total) continue;
        const base = stripInstallment(t.description);
        const group = `parc-${base}-${t.date}-${t.installment.total}-${t.amount}`;
        const categoryId = classify(t.description, t.bankCategory);
        for (let k = t.installment.n + 1; k <= t.installment.total; k++) {
          db.runSync(
            `INSERT INTO entries (month, kind, description, amount, category_id, source_invoice_id, group_id, inst_n, inst_total)
             VALUES (?, 'parcela', ?, ?, ?, ?, ?, ?, ?)`,
            addMonths(month, k - t.installment.n),
            base,
            t.amount,
            categoryId,
            invoiceId,
            group,
            k,
            t.installment.total,
          );
          projected += 1;
        }
      }
    }
  });
  return { invoiceId, projected };
}

/**
 * Corrige a categoria de uma compra e guarda a regra, para que compras do mesmo
 * estabelecimento venham com esta categoria nas próximas faturas.
 */
export function recategorize(itemId: number, categoryId: number): number {
  const item = db.getFirstSync<CardItem>('SELECT * FROM card_items WHERE id = ?', itemId);
  if (!item) return 0;
  let changed = 0;
  db.withTransactionSync(() => {
    db.runSync(
      'INSERT INTO category_rules (merchant_key, category_id) VALUES (?, ?) ON CONFLICT(merchant_key) DO UPDATE SET category_id = excluded.category_id',
      item.merchant_key,
      categoryId,
    );
    changed = db.runSync('UPDATE card_items SET category_id = ? WHERE merchant_key = ?', categoryId, item.merchant_key).changes;
    if (item.inst_total) {
      db.runSync(
        "UPDATE entries SET category_id = ? WHERE kind = 'parcela' AND description = ?",
        categoryId,
        stripInstallment(item.description),
      );
    }
  });
  return changed;
}

// ---------- resumos ----------

export type MonthSummary = {
  month: string;
  fixed: number;
  oneOff: number;
  card: number; // fatura importada, ou parcelas previstas se ainda não houver fatura
  cardIsForecast: boolean;
  total: number; // total de gastos
  paid: number;
  income: number; // total de entradas
  received: number;
  invested: number; // aportes - resgates do mês
  balance: number; // entradas - gastos - investido
};

export function monthSummary(month: string): MonthSummary {
  const sums = db.getAllSync<{ kind: string; total: number; paid: number }>(
    'SELECT kind, SUM(amount) AS total, SUM(CASE WHEN paid = 1 THEN amount ELSE 0 END) AS paid FROM entries WHERE month = ? GROUP BY kind',
    month,
  );
  const by = (k: string) => sums.find((s) => s.kind === k) ?? { total: 0, paid: 0 };
  const opened = sums.some((s) => s.kind === 'fixa' || s.kind === 'renda');
  // Para meses ainda não abertos, usa o valor padrão das contas e entradas fixas.
  const fixedTotal = opened ? by('fixa').total : listFixedBills(false).reduce((a, b) => a + b.default_amount, 0);
  const recurringIncome = opened ? by('renda').total : listFixedBills(true).reduce((a, b) => a + b.default_amount, 0);
  const income = recurringIncome + by('renda_extra').total;
  const invoice = getInvoice(month);
  const card = invoice ? invoice.total : by('parcela').total;
  const total = fixedTotal + by('pontual').total + card;
  const paid = by('fixa').paid + by('pontual').paid + (invoice?.paid ? invoice.total : 0);
  return {
    month,
    fixed: fixedTotal,
    oneOff: by('pontual').total,
    card,
    cardIsForecast: !invoice,
    total,
    paid,
    income,
    received: by('renda').paid + by('renda_extra').paid,
    invested: by('investimento').total,
    balance: income - total - by('investimento').total,
  };
}

export function categoryTotals(invoiceId: number): { category_id: number | null; total: number; count: number }[] {
  return db.getAllSync(
    'SELECT category_id, SUM(amount) AS total, COUNT(*) AS count FROM card_items WHERE invoice_id = ? AND amount > 0 GROUP BY category_id ORDER BY total DESC',
    invoiceId,
  );
}

// ---------- backup ----------

export function exportAll(): string {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = db.getAllSync(`SELECT * FROM ${t}`);
  return JSON.stringify({ app: 'financas', version: 1, exportedAt: new Date().toISOString(), data });
}

export function importAll(json: string) {
  const parsed = JSON.parse(json);
  if (parsed?.app !== 'financas' || !parsed.data) throw new Error('Este arquivo não é um backup do app.');
  db.withTransactionSync(() => {
    for (const t of [...TABLES].reverse()) db.runSync(`DELETE FROM ${t}`);
    for (const t of TABLES) {
      const rows = (parsed.data[t] ?? []) as Record<string, string | number | null>[];
      for (const row of rows) {
        const cols = Object.keys(row);
        db.runSync(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          ...cols.map((c) => row[c]),
        );
      }
    }
  });
}
