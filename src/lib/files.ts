// Leitura e gravação de arquivos escolhidos pelo usuário (fatura em PDF, backup).
// A versão web fica em files.web.ts.
import type { DocumentPickerAsset } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export function readPickedBase64(asset: DocumentPickerAsset): Promise<string> {
  return new File(asset.uri).base64();
}

export function readPickedText(asset: DocumentPickerAsset): Promise<string> {
  return new File(asset.uri).text();
}

export async function shareJsonFile(name: string, content: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Salvar backup' });
}
