// No celular o banco é o SQLite nativo do expo-sqlite.
// Na versão web (sqlite.web.ts) o mesmo banco roda no navegador.
export { openDatabaseSync } from 'expo-sqlite';

/** Na web carrega o banco salvo no aparelho; no celular não há nada a esperar. */
export function prepareDatabase(): Promise<void> | null {
  return null;
}
