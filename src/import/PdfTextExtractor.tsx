// Extrai o texto (com posições) de um PDF usando o pdf.js dentro de uma WebView invisível.
// O pdf.js é carregado da CDN jsDelivr, então a importação da fatura precisa de internet.
// O arquivo da fatura em si não sai do celular: ele é lido dentro da WebView.

import { forwardRef, useImperativeHandle, useRef, useState, type ComponentType } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { TextItem } from './bbParser';

const PDFJS_VERSION = '6.5.438';
const BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/`;

const HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<script type="module">
const send = (msg) => window.ReactNativeWebView.postMessage(JSON.stringify(msg));
try {
  const pdfjs = await import('${BASE}pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '${BASE}pdf.worker.min.mjs';
  window.extractPdf = async (id, b64, password) => {
    try {
      const bin = atob(b64);
      const data = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
      const doc = await pdfjs.getDocument({ data, password: password || undefined }).promise;
      const items = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        for (const it of content.items) {
          if (!it.str || !it.str.trim()) continue;
          items.push({ p, x: Math.round(it.transform[4] * 10) / 10, y: Math.round(it.transform[5] * 10) / 10, s: it.str });
        }
      }
      send({ type: 'result', id, items });
    } catch (e) {
      const needsPassword = e && e.name === 'PasswordException';
      send({ type: 'error', id, needsPassword, message: String(e && e.message || e) });
    }
  };
  send({ type: 'ready' });
} catch (e) {
  send({ type: 'fatal', message: String(e && e.message || e) });
}
</script></body></html>`;

// A tipagem do react-native-webview não combina com a do React 19; o componente funciona normalmente.
const WebViewAny = WebView as unknown as ComponentType<any>;

export class PdfPasswordError extends Error {}

export type PdfTextExtractorHandle = {
  extract: (base64: string, password?: string) => Promise<TextItem[]>;
};

type Pending = { resolve: (items: TextItem[]) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

export const PdfTextExtractor = forwardRef<PdfTextExtractorHandle>(function PdfTextExtractor(_, ref) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const ready = useRef(false);
  const queue = useRef<(() => void)[]>([]);
  const pending = useRef(new Map<number, Pending>());
  const nextId = useRef(1);
  const [key, setKey] = useState(0);
  const broken = useRef(false);

  useImperativeHandle(ref, () => ({
    extract(base64, password) {
      return new Promise<TextItem[]>((resolve, reject) => {
        const id = nextId.current++;
        const timer = setTimeout(() => {
          pending.current.delete(id);
          reject(new Error('A leitura do PDF demorou demais. Confira se o celular está com internet e tente de novo.'));
          broken.current = true;
        }, 45000);
        pending.current.set(id, { resolve, reject, timer });
        const run = () => {
          const call = `window.extractPdf(${id}, ${JSON.stringify(base64)}, ${JSON.stringify(password ?? '')}); true;`;
          web.current?.injectJavaScript(call);
        };
        if (broken.current) {
          // a última carga falhou: recarrega a WebView e roda quando ficar pronta
          broken.current = false;
          ready.current = false;
          setKey((k) => k + 1);
          queue.current.push(run);
        } else if (ready.current) run();
        else queue.current.push(run);
      });
    },
  }));

  const onMessage = (event: WebViewMessageEvent) => {
    let msg: any;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === 'ready') {
      ready.current = true;
      const q = queue.current;
      queue.current = [];
      q.forEach((fn) => fn());
    } else if (msg.type === 'fatal') {
      const err = new Error('Não consegui carregar o leitor de PDF. Confira se o celular está com internet.');
      for (const [id, p] of pending.current) {
        clearTimeout(p.timer);
        p.reject(err);
        pending.current.delete(id);
      }
      queue.current = [];
      broken.current = true;
    } else if (msg.type === 'result' || msg.type === 'error') {
      const p = pending.current.get(msg.id);
      if (!p) return;
      clearTimeout(p.timer);
      pending.current.delete(msg.id);
      if (msg.type === 'result') p.resolve(msg.items as TextItem[]);
      else if (msg.needsPassword) p.reject(new PdfPasswordError('O PDF está protegido por senha.'));
      else p.reject(new Error(`Não consegui ler o PDF: ${msg.message}`));
    }
  };

  return (
    <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} pointerEvents="none">
      <WebViewAny
        key={key}
        ref={web}
        originWhitelist={['*']}
        source={{ html: HTML, baseUrl: 'https://cdn.jsdelivr.net/' }}
        onMessage={onMessage}
        javaScriptEnabled
      />
    </View>
  );
});
