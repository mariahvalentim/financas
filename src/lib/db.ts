import type { SQLiteDatabase } from 'expo-sqlite';
import { openDatabaseSync } from './sqlite';
import { DEFAULT_CATEGORIES } from './categories';

// Todos os dados ficam neste arquivo SQLite, dentro do próprio celular.
export const db: SQLiteDatabase = openDatabaseSync('financas.db');

const MIGRATIONS: string[] = [
  `
  CREATE TABLE categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL
  );

  -- Contas fixas: o modelo que é copiado para cada mês.
  CREATE TABLE fixed_bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    default_amount INTEGER NOT NULL DEFAULT 0,
    due_day INTEGER,
    category_id INTEGER REFERENCES categories(id),
    active INTEGER NOT NULL DEFAULT 1,
    sort INTEGER NOT NULL DEFAULT 0
  );

  -- Tudo o que entra no planejamento de um mês:
  --   kind = 'fixa'    conta fixa copiada do modelo
  --   kind = 'pontual' gasto pontual (IPVA, IPTU, seguro...)
  --   kind = 'parcela' parcela de cartão prevista para um mês cuja fatura ainda não foi importada
  CREATE TABLE entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month TEXT NOT NULL,
    kind TEXT NOT NULL,
    description TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    category_id INTEGER REFERENCES categories(id),
    paid INTEGER NOT NULL DEFAULT 0,
    fixed_bill_id INTEGER REFERENCES fixed_bills(id),
    source_invoice_id INTEGER,
    group_id TEXT,
    inst_n INTEGER,
    inst_total INTEGER
  );
  CREATE INDEX entries_month ON entries(month);

  CREATE TABLE invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month TEXT NOT NULL UNIQUE,
    closing_date TEXT,
    total INTEGER NOT NULL,
    paid INTEGER NOT NULL DEFAULT 0,
    imported_at TEXT NOT NULL
  );

  CREATE TABLE card_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    description TEXT NOT NULL,
    merchant_key TEXT NOT NULL,
    amount INTEGER NOT NULL,
    bank_category TEXT,
    category_id INTEGER REFERENCES categories(id),
    inst_n INTEGER,
    inst_total INTEGER
  );
  CREATE INDEX card_items_invoice ON card_items(invoice_id);

  -- Regras aprendidas quando você corrige a categoria de uma compra.
  CREATE TABLE category_rules (
    merchant_key TEXT PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories(id)
  );
  `,
  // v2: receitas. Contas fixas com is_income = 1 são entradas recorrentes (salário...).
  //   kind = 'renda'       entrada fixa copiada do modelo
  //   kind = 'renda_extra' entrada num mês escolhido (férias, 13º...)
  `
  ALTER TABLE fixed_bills ADD COLUMN is_income INTEGER NOT NULL DEFAULT 0;
  `,
  // v3: conta fixa "Celular" (inserida no código abaixo)
  `SELECT 1;`,
];

export function migrate() {
  db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    db.withTransactionSync(() => {
      db.execSync(MIGRATIONS[version]);
      if (version === 0) seed();
      if (version === 2) addCelular();
      if (version === 1) {
        const res = db.runSync("INSERT INTO fixed_bills (name, default_amount, is_income, sort) VALUES ('Salário', 0, 1, 0)");
        // meses que já foram abertos também ganham a linha do salário
        const months = db.getAllSync<{ month: string }>("SELECT DISTINCT month FROM entries WHERE kind = 'fixa'");
        for (const { month } of months) {
          db.runSync(
            "INSERT INTO entries (month, kind, description, amount, fixed_bill_id) VALUES (?, 'renda', 'Salário', 0, ?)",
            month,
            Number(res.lastInsertRowId),
          );
        }
      }
    });
    version += 1;
    db.execSync(`PRAGMA user_version = ${version}`);
  }
}

function addCelular() {
  const exists = db.getFirstSync<{ id: number }>("SELECT id FROM fixed_bills WHERE name = 'Celular' AND active = 1");
  if (exists) return;
  const cat = db.getFirstSync<{ id: number }>("SELECT id FROM categories WHERE name = 'Contas da casa'")?.id ?? null;
  const sort = (db.getFirstSync<{ m: number | null }>('SELECT MAX(sort) AS m FROM fixed_bills WHERE is_income = 0')?.m ?? 0) + 1;
  const res = db.runSync(
    'INSERT INTO fixed_bills (name, default_amount, category_id, sort, is_income) VALUES (?, 0, ?, ?, 0)',
    'Celular',
    cat,
    sort,
  );
  // meses já abertos, a partir do mês atual, também ganham a linha
  const d = new Date();
  const thisMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const months = db.getAllSync<{ month: string }>(
    "SELECT DISTINCT month FROM entries WHERE kind IN ('fixa', 'renda') AND month >= ?",
    thisMonth,
  );
  for (const { month } of months) {
    db.runSync(
      "INSERT INTO entries (month, kind, description, amount, category_id, fixed_bill_id) VALUES (?, 'fixa', 'Celular', 0, ?, ?)",
      month,
      cat,
      Number(res.lastInsertRowId),
    );
  }
}

function seed() {
  for (const c of DEFAULT_CATEGORIES) {
    db.runSync('INSERT INTO categories (name, color) VALUES (?, ?)', c.name, c.color);
  }
  const cat = (name: string) =>
    db.getFirstSync<{ id: number }>('SELECT id FROM categories WHERE name = ?', name)?.id ?? null;
  // Contas fixas iniciais, com valor zero para você preencher.
  const bills: [string, string][] = [
    ['Luz', 'Contas da casa'],
    ['Água', 'Contas da casa'],
    ['Internet', 'Contas da casa'],
    ['Terapia', 'Saúde'],
    ['Academia', 'Academia e bem-estar'],
  ];
  bills.forEach(([name, category], i) => {
    db.runSync(
      'INSERT INTO fixed_bills (name, default_amount, category_id, sort) VALUES (?, 0, ?, ?)',
      name,
      cat(category),
      i,
    );
  });
}

export const TABLES = ['categories', 'fixed_bills', 'invoices', 'card_items', 'entries', 'category_rules'] as const;
