// Na web o Alert do React Native não mostra nada. Aqui ele vira uma caixa de diálogo
// no estilo do iPhone, com os mesmos botões (Cancelar, Apagar...), para as telas
// funcionarem igual ao app.
import { Alert, type AlertButton } from 'react-native';

function showAlert(title: string, message?: string, buttons?: AlertButton[]) {
  const list: AlertButton[] = buttons?.length ? buttons : [{ text: 'OK' }];
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:99999;padding:24px;font-family:-apple-system,system-ui,sans-serif;';
  const box = document.createElement('div');
  box.setAttribute('role', 'alertdialog');
  box.style.cssText =
    'background:#F2F2F7;border-radius:14px;width:100%;max-width:290px;overflow:hidden;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.25);';
  const body = document.createElement('div');
  body.style.cssText = 'padding:18px 16px 14px;';
  const h = document.createElement('div');
  h.textContent = title;
  h.style.cssText = 'font-weight:600;font-size:17px;color:#000;';
  body.appendChild(h);
  if (message) {
    const m = document.createElement('div');
    m.textContent = message;
    m.style.cssText = 'font-size:13px;color:#333;margin-top:4px;white-space:pre-wrap;';
    body.appendChild(m);
  }
  box.appendChild(body);
  const row = document.createElement('div');
  const vertical = list.length > 2;
  row.style.cssText = `display:flex;flex-direction:${vertical ? 'column' : 'row'};border-top:0.5px solid #C6C6C8;`;
  // como no iPhone: com dois botões o Cancelar fica à esquerda; com três, embaixo
  const ordered = vertical
    ? [...list.filter((b) => b.style !== 'cancel'), ...list.filter((b) => b.style === 'cancel')]
    : list;
  ordered.forEach((b, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = b.text ?? 'OK';
    const color = b.style === 'destructive' ? '#FF3B30' : '#007AFF';
    const sep = i > 0 ? (vertical ? 'border-top:0.5px solid #C6C6C8;' : 'border-left:0.5px solid #C6C6C8;') : '';
    btn.style.cssText = `flex:1;background:none;border:0;${sep}padding:11px 8px;font-size:17px;color:${color};font-weight:${b.style === 'cancel' ? 600 : 400};font-family:inherit;cursor:pointer;`;
    btn.onclick = () => {
      overlay.remove();
      b.onPress?.();
    };
    row.appendChild(btn);
  });
  box.appendChild(row);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
}

(Alert as unknown as { alert: typeof showAlert }).alert = showAlert;
