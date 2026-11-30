# Finanças

App de celular para acompanhar as finanças do mês, feito com Expo (React Native).
Todos os dados ficam só no celular, num banco SQLite local.

## O que o app faz

- **Meu mês**: contas fixas (luz, água, internet, celular, terapia, academia...) copiadas automaticamente
  para cada mês. Você preenche os valores que variam e marca o que já pagou. Mostra também
  a fatura do cartão e os gastos pontuais do mês.
- **Entradas**: salário e outras entradas aparecem em todos os meses sem valor, para você preencher
  o quanto recebeu (ou espera receber) em cada mês. Férias, 13º e outras entradas extras entram só nos
  meses que você escolher. O mês mostra o saldo previsto (entradas menos gastos).
- **Investimentos**: registre o que aplicou (aporte) ou tirou (resgate) em cada mês e onde. O app mostra
  o total investido acumulado por investimento, sem calcular rendimento. A conta do mês fica:
  entradas − gastos − investido = sobra do mês.
- **Gastos pontuais**: IPVA, IPTU, seguro do carro etc., à vista ou parcelados, no mês em que vão cair.
- **Cartão**: importa o PDF da fatura do Banco do Brasil, separa os gastos por categoria e coloca
  as parcelas que faltam das compras parceladas nos meses seguintes. Quando você troca a categoria
  de uma compra, o app guarda a escolha para as próximas faturas.
- **Projeção**: os próximos 12 meses, com gastos (contas fixas, cartão ou parcelas previstas, pontuais), entradas e saldo.
- **Ajustes**: cadastro de contas fixas e categorias, e backup (exportar e restaurar um arquivo).

## Como rodar no iPhone (modo de teste)

1. No computador, instale o **Node.js LTS**: https://nodejs.org
2. No iPhone, instale o app **Expo Go** pela App Store.
3. Abra o terminal (PowerShell) nesta pasta e rode, só na primeira vez:
   ```
   npm install
   ```
4. Para abrir o app:
   ```
   npx expo start
   ```
5. Com o iPhone na mesma rede Wi-Fi do computador, aponte a câmera para o QR code que aparece
   no terminal. O app abre dentro do Expo Go.

Se o iPhone não conectar (rede da faculdade, por exemplo), use `npx expo start --tunnel`.

Para importar a fatura, baixe o PDF no app do BB e salve em Arquivos. Na aba Cartão, toque em
"Importar fatura em PDF". A leitura do PDF precisa de internet, porque o leitor (pdf.js) é carregado
da internet; o arquivo da fatura não é enviado para lugar nenhum.

## Versão web (para usar no iPhone sem computador)

O mesmo app roda no Safari e pode ser adicionado à tela inicial. Os dados ficam salvos só no
aparelho (banco SQLite em WebAssembly, guardado no armazenamento do Safari), e o app abre mesmo sem internet.

Para gerar os arquivos do site (pasta `dist`):
```
npm run build:web
```
O endereço é configurado em `app.json` (`experiments.baseUrl`, hoje `/financas`, para o GitHub Pages).

Arquivos só da web: `src/lib/sqlite.web.ts` (banco), `src/lib/files.web.ts` (abrir e salvar arquivos),
`src/lib/setupWeb.web.ts` (caixas de confirmação), `src/import/PdfTextExtractor.web.tsx` (leitura do PDF),
`public/` (ícones, manifest, pdf.js e sql.js) e `scripts/make-sw.js` (funcionamento offline).

Importante: dados da versão web e do Expo Go são separados. Para levar de um para o outro, use
Ajustes › Backup e depois Restaurar.

## Estrutura do código

```
App.tsx                      abas e inicialização do banco
src/lib/db.ts                tabelas do SQLite
src/lib/repo.ts              regras: contas do mês, gastos pontuais, importação da fatura, projeção, backup
src/lib/categories.ts        categorias padrão e regras automáticas de categoria
src/import/bbParser.ts       leitura da fatura do Banco do Brasil
src/import/PdfTextExtractor.tsx  extrai o texto do PDF usando pdf.js numa WebView
src/screens/                 telas
```

## Verificações

```
npx tsc --noEmit
```

## Próximos passos possíveis

- Metas (reserva, teto de gasto por categoria)
- Instalar como app definitivo no iPhone (precisa da conta de desenvolvedor da Apple e de um build pelo EAS)
