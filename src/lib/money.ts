// Valores são guardados em centavos (inteiros) para evitar erros de arredondamento.

const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(cents: number): string {
  return formatter.format(cents / 100);
}

/** Converte textos como "R$ -5.591,75", "1234,5" ou "89.90" em centavos. */
export function parseBRL(text: string): number | null {
  let t = text.replace(/R\$/g, '').replace(/\s/g, '');
  if (!t) return null;
  const negative = t.startsWith('-');
  t = t.replace(/^[-+]/, '');
  if (t.includes(',')) {
    // formato brasileiro: ponto separa milhar, vírgula separa centavos
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    // "1.234" sem vírgula: milhar
    t = t.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const cents = Math.round(parseFloat(t) * 100);
  return negative ? -cents : cents;
}

/** Texto para preencher um campo de edição: 123456 -> "1234,56". */
export function centsToInput(cents: number): string {
  if (!cents) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}
