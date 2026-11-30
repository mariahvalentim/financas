// Versão web: o pdf.js roda direto na página, a partir de uma cópia hospedada junto com o app
// (pasta public/pdfjs). Assim a leitura da fatura funciona até sem internet.
// O arquivo da fatura não sai do aparelho.

import { forwardRef, useImperativeHandle } from 'react';
import type { TextItem } from './bbParser';

export class PdfPasswordError extends Error {}

export type PdfTextExtractorHandle = {
  extract: (base64: string, password?: string) => Promise<TextItem[]>;
};

// import() feito em tempo de execução, para o empacotador não tentar embutir o pdf.js.
const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
let pdfjsPromise: Promise<any> | null = null;

function loadPdfjs() {
  if (!pdfjsPromise) {
    const base = new URL('pdfjs/', document.baseURI).href;
    pdfjsPromise = dynamicImport(`${base}pdf.min.mjs`).then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
      return pdfjs;
    });
    pdfjsPromise.catch(() => (pdfjsPromise = null));
  }
  return pdfjsPromise;
}

async function extract(b64: string, password?: string): Promise<TextItem[]> {
  let pdfjs: any;
  try {
    pdfjs = await loadPdfjs();
  } catch {
    throw new Error('Não consegui carregar o leitor de PDF. Confira a internet e tente de novo.');
  }
  const bin = atob(b64);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  try {
    const doc = await pdfjs.getDocument({ data, password: password || undefined }).promise;
    const items: TextItem[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      for (const it of content.items as any[]) {
        if (!it.str || !it.str.trim()) continue;
        items.push({ p, x: Math.round(it.transform[4] * 10) / 10, y: Math.round(it.transform[5] * 10) / 10, s: it.str } as TextItem);
      }
    }
    await doc.destroy?.();
    return items;
  } catch (e: any) {
    if (e && e.name === 'PasswordException') throw new PdfPasswordError('O PDF está protegido por senha.');
    throw new Error(`Não consegui ler o PDF: ${String((e && e.message) || e)}`);
  }
}

export const PdfTextExtractor = forwardRef<PdfTextExtractorHandle>(function PdfTextExtractor(_, ref) {
  useImperativeHandle(ref, () => ({ extract }));
  return null;
});
