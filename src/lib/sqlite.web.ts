// Versão web do banco: SQLite (sql.js, em WebAssembly) rodando dentro do navegador.
// O banco fica em memória enquanto o app está aberto e é salvo no IndexedDB do próprio
// aparelho logo depois de cada alteração. Nada é enviado para servidor nenhum.
import type { SQLiteDatabase } from 'expo-sqlite';

type Param = string | number | null | Uint8Array;
type SqlJsDb = {
  exec(sql: string, params?: Param[]): { columns: string[]; values: unknown[][] }[];
  run(sql: string, params?: Param[]): void;
  prepare(sql: string): {
    bind(params: Param[]): void;
    step(): boolean;
    getAsObject(): Record<string, unknown>;
    free(): void;
  };
  getRowsModified(): number;
  export(): Uint8Array;
};

declare global {
  interface Window {
    initSqlJs?: (cfg: { locateFile: (f: string) => string }) => Promise<{ Database: new (data?: Uint8Array) => SqlJsDb }>;
  }
}

const IDB_NAME = 'financas';
const IDB_STORE = 'db';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key: string): Promise<Uint8Array | undefined> {
  const d = await idb();
  return new Promise((resolve, reject) => {
    const req = d.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key: string, value: Uint8Array): Promise<void> {
  const d = await idb();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Não consegui carregar ${src}`));
    document.head.appendChild(s);
  });
}

const base = () => new URL('.', document.baseURI).href;

class WebDatabase {
  private inner: SqlJsDb | null = null;
  private key = '';
  private txDepth = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;

  async open(key: string) {
    this.key = key;
    if (!window.initSqlJs) await loadScript(`${base()}sqljs/sql-wasm.js`);
    const SQL = await window.initSqlJs!({ locateFile: (f) => `${base()}sqljs/${f}` });
    const saved = await idbGet(key);
    this.inner = new SQL.Database(saved);
    // Pede ao Safari para não apagar os dados do app quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {});
    const flush = () => this.flushNow();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
    window.addEventListener('pagehide', flush);
  }

  private get d(): SqlJsDb {
    if (!this.inner) throw new Error('Banco ainda não carregado');
    return this.inner;
  }

  private changed() {
    this.dirty = true;
    if (this.txDepth > 0) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushNow(), 150);
  }

  private flushNow() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.dirty || this.txDepth > 0 || !this.inner) return;
    this.dirty = false;
    // export() reabre o banco internamente, então ligamos as chaves estrangeiras de novo.
    const bytes = this.inner.export();
    this.inner.run('PRAGMA foreign_keys = ON');
    idbPut(this.key, bytes).catch((e) => {
      this.dirty = true;
      console.error('Falha ao salvar o banco', e);
    });
  }

  execSync(sql: string) {
    // WAL não existe no navegador; o resto do PRAGMA vale.
    this.d.exec(sql.replace(/PRAGMA\s+journal_mode\s*=\s*WAL\s*;?/i, ''));
    if (!/^\s*(PRAGMA\s+foreign_keys[^;]*;?\s*)$/i.test(sql)) this.changed();
  }

  getAllSync<T>(sql: string, ...params: Param[]): T[] {
    const st = this.d.prepare(sql);
    try {
      if (params.length) st.bind(params);
      const rows: T[] = [];
      while (st.step()) rows.push(st.getAsObject() as T);
      return rows;
    } finally {
      st.free();
    }
  }

  getFirstSync<T>(sql: string, ...params: Param[]): T | null {
    return this.getAllSync<T>(sql, ...params)[0] ?? null;
  }

  runSync(sql: string, ...params: Param[]) {
    this.d.run(sql, params);
    const changes = this.d.getRowsModified();
    const id = this.d.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0];
    this.changed();
    return { changes, lastInsertRowId: Number(id ?? 0) };
  }

  withTransactionSync(fn: () => void) {
    this.d.run('BEGIN');
    this.txDepth++;
    try {
      fn();
      this.d.run('COMMIT');
    } catch (e) {
      this.d.run('ROLLBACK');
      throw e;
    } finally {
      this.txDepth--;
    }
    this.changed();
  }
}

const databases: { name: string; db: WebDatabase }[] = [];

export function openDatabaseSync(name: string): SQLiteDatabase {
  const db = new WebDatabase();
  databases.push({ name, db });
  return db as unknown as SQLiteDatabase;
}

let preparing: Promise<void> | null = null;

export function prepareDatabase(): Promise<void> | null {
  preparing ??= Promise.all(databases.map(({ name, db }) => db.open(name))).then(() => {});
  return preparing;
}
