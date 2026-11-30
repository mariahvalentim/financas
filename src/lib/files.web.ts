// Versão web: os arquivos são lidos e salvos pelo próprio navegador.
import type { DocumentPickerAsset } from 'expo-document-picker';

async function blobOf(asset: DocumentPickerAsset): Promise<Blob> {
  if (asset.file) return asset.file;
  return (await fetch(asset.uri)).blob();
}

export async function readPickedBase64(asset: DocumentPickerAsset): Promise<string> {
  const bytes = new Uint8Array(await (await blobOf(asset)).arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function readPickedText(asset: DocumentPickerAsset): Promise<string> {
  return (await blobOf(asset)).text();
}

export async function shareJsonFile(name: string, content: string): Promise<void> {
  const file = new File([content], name, { type: 'application/json' });
  // No iPhone abre a folha de compartilhar, com "Salvar em Arquivos".
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup Finanças' });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
