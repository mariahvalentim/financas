import * as DocumentPicker from 'expo-document-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import {
  Button,
  Card,
  CategoryChips,
  Dot,
  Empty,
  Field,
  Money,
  MonthSwitcher,
  Screen,
  SectionTitle,
  Sheet,
  colors,
  styles,
} from '../components/ui';
import { parseBBInvoice, type ParsedInvoice } from '../import/bbParser';
import { readPickedBase64 } from '../lib/files';
import { PdfPasswordError, PdfTextExtractor, type PdfTextExtractorHandle } from '../import/PdfTextExtractor';
import { formatBRL } from '../lib/money';
import { longLabel, shortLabel } from '../lib/months';
import {
  categoryTotals,
  deleteInvoice,
  getInvoice,
  importInvoice,
  listCardItems,
  listCategories,
  listInvoices,
  recategorize,
  type CardItem,
} from '../lib/repo';
import { useStore } from '../lib/store';

export function CardScreen() {
  const { version, refresh, month, setMonth } = useStore();
  const extractor = useRef<PdfTextExtractorHandle>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ parsed: ParsedInvoice; month: string } | null>(null);
  const [passwordFor, setPasswordFor] = useState<string | null>(null); // base64 do PDF protegido
  const [password, setPassword] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<number | null | 'all'>('all');
  const [recat, setRecat] = useState<CardItem | null>(null);

  const invoices = useMemo(() => listInvoices(), [version]);
  const categories = useMemo(() => listCategories(), [version]);

  // Mostra a fatura do mês aberto em "Meu mês", ou a mais recente.
  useEffect(() => {
    if (invoices.some((i) => i.month === month)) setSelected(month);
    else if (!selected || !invoices.some((i) => i.month === selected)) setSelected(invoices[0]?.month ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, month]);

  const invoice = selected ? getInvoice(selected) : null;
  const items = useMemo(() => (invoice ? listCardItems(invoice.id) : []), [invoice?.id, version]);
  const totals = useMemo(() => (invoice ? categoryTotals(invoice.id) : []), [invoice?.id, version]);
  const cat = (id: number | null) => categories.find((c) => c.id === id);
  const shown = filter === 'all' ? items : items.filter((i) => i.category_id === filter);
  const maxTotal = Math.max(1, ...totals.map((t) => t.total));

  const readPdf = async (base64: string, pwd?: string) => {
    setBusy(true);
    try {
      const textItems = await extractor.current!.extract(base64, pwd);
      const parsed = parseBBInvoice(textItems);
      if (parsed.transactions.length === 0) {
        Alert.alert('Não reconheci a fatura', parsed.warnings.join('\n') || 'Nenhum lançamento encontrado.');
        return;
      }
      setPreview({ parsed, month: parsed.suggestedMonth ?? month });
    } catch (e) {
      if (e instanceof PdfPasswordError) {
        setPassword('');
        setPasswordFor(base64);
      } else {
        Alert.alert('Erro ao ler a fatura', e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const pickPdf = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    try {
      const base64 = await readPickedBase64(res.assets[0]);
      await readPdf(base64);
    } catch (e) {
      Alert.alert('Erro ao abrir o arquivo', e instanceof Error ? e.message : String(e));
    }
  };

  const save = () => {
    if (!preview) return;
    const doSave = () => {
      const { projected } = importInvoice(preview.parsed, preview.month);
      setPreview(null);
      setSelected(preview.month);
      setMonth(preview.month);
      setFilter('all');
      refresh();
      Alert.alert(
        'Fatura importada',
        projected > 0
          ? `${preview.parsed.transactions.length} lançamentos salvos. ${projected} parcelas futuras foram colocadas nos próximos meses.`
          : `${preview.parsed.transactions.length} lançamentos salvos.`,
      );
    };
    if (getInvoice(preview.month)) {
      Alert.alert('Substituir fatura?', `Já existe uma fatura em ${longLabel(preview.month)}. Ela será trocada por esta.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Substituir', style: 'destructive', onPress: doSave },
      ]);
    } else doSave();
  };

  const p = preview?.parsed;
  const installments = p?.transactions.filter((t) => t.installment && t.installment.n < t.installment.total) ?? [];

  return (
    <Screen title="Cartão">
      <PdfTextExtractor ref={extractor} />

      <Card>
        <Text style={{ color: colors.muted, marginBottom: 8 }}>
          Baixe o PDF da fatura no app do BB (Cartões › Fatura › Baixar PDF) e escolha o arquivo aqui. O app separa os gastos por
          categoria e coloca as parcelas restantes nos próximos meses.
        </Text>
        {busy ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={{ marginLeft: 10, color: colors.muted }}>Lendo a fatura...</Text>
          </View>
        ) : (
          <Button title="Importar fatura em PDF" onPress={pickPdf} />
        )}
      </Card>

      {invoices.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
          {invoices.map((i) => (
            <Pressable
              key={i.id}
              onPress={() => {
                setSelected(i.month);
                setFilter('all');
              }}
              style={[styles.chip, { borderColor: colors.primary }, selected === i.month && { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: selected === i.month ? '#fff' : colors.text }}>{shortLabel(i.month)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {invoice ? (
        <>
          <Card>
            <Text style={{ color: colors.muted }}>Fatura de {longLabel(invoice.month)}</Text>
            <Text style={{ fontSize: 28, fontWeight: '700', color: colors.text }}>{formatBRL(invoice.total)}</Text>
            {invoice.closing_date ? (
              <Text style={{ color: colors.muted }}>Fechou em {invoice.closing_date.split('-').reverse().join('/')}</Text>
            ) : null}
          </Card>

          <Card>
            <SectionTitle>Por categoria</SectionTitle>
            {totals.map((t) => {
              const c = cat(t.category_id);
              const on = filter === t.category_id;
              return (
                <Pressable key={String(t.category_id)} onPress={() => setFilter(on ? 'all' : t.category_id)} style={[styles.row, on && { backgroundColor: colors.primarySoft }]}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Dot color={c?.color ?? '#9E9E9E'} />
                      <Text style={styles.rowTitle}>{c?.name ?? 'Sem categoria'}</Text>
                      <Text style={[styles.rowSub, { marginLeft: 6, marginTop: 0 }]}>({t.count})</Text>
                    </View>
                    <View style={{ height: 6, backgroundColor: '#EEF0F3', borderRadius: 3, marginTop: 6, marginRight: 12 }}>
                      <View style={{ height: 6, borderRadius: 3, width: `${(t.total / maxTotal) * 100}%`, backgroundColor: c?.color ?? '#9E9E9E' }} />
                    </View>
                  </View>
                  <Money cents={t.total} />
                </Pressable>
              );
            })}
          </Card>

          <Card>
            <SectionTitle right={filter !== 'all' ? <Button title="Ver todas" kind="link" small onPress={() => setFilter('all')} /> : undefined}>
              {filter === 'all' ? 'Lançamentos' : cat(filter)?.name ?? 'Lançamentos'}
            </SectionTitle>
            <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 4 }}>
              Toque em uma compra para trocar a categoria. O app lembra da escolha nas próximas faturas.
            </Text>
            {shown.length === 0 ? <Empty>Nada aqui.</Empty> : null}
            {shown.map((item) => {
              const c = cat(item.category_id);
              return (
                <Pressable key={item.id} style={styles.row} onPress={() => setRecat(item)}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {item.description}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                      <Dot color={c?.color ?? '#9E9E9E'} />
                      <Text style={styles.rowSub}>
                        {c?.name ?? 'Sem categoria'} · {item.date.slice(8, 10)}/{item.date.slice(5, 7)}
                        {item.inst_total ? ` · parcela ${item.inst_n}/${item.inst_total}` : ''}
                      </Text>
                    </View>
                  </View>
                  <Money cents={item.amount} style={item.amount < 0 ? { color: colors.primary } : undefined} />
                </Pressable>
              );
            })}
          </Card>

          <Button
            title="Apagar esta fatura"
            kind="link"
            onPress={() =>
              Alert.alert('Apagar fatura?', `A fatura de ${longLabel(invoice.month)} e as parcelas previstas por ela serão apagadas.`, [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Apagar',
                  style: 'destructive',
                  onPress: () => {
                    deleteInvoice(invoice.id);
                    setSelected(null);
                    refresh();
                  },
                },
              ])
            }
          />
        </>
      ) : (
        <Empty>Nenhuma fatura importada ainda.</Empty>
      )}

      {/* Conferência antes de salvar */}
      <Sheet visible={!!preview} title="Conferir fatura" onClose={() => setPreview(null)}>
        {p && preview ? (
          <View>
            <Text style={{ fontSize: 26, fontWeight: '700', color: colors.text }}>{formatBRL(p.total ?? 0)}</Text>
            <Text style={{ color: colors.muted, marginBottom: 12 }}>
              {p.transactions.length} lançamentos
              {p.closingDate ? ` · fechou em ${p.closingDate.split('-').reverse().join('/')}` : ''}
            </Text>
            {p.checksumOk ? (
              <Text style={{ color: colors.primary, marginBottom: 12 }}>✓ A soma dos lançamentos bate com o total da fatura.</Text>
            ) : null}
            {p.warnings.map((w) => (
              <Text key={w} style={{ color: colors.warning, backgroundColor: colors.warningSoft, padding: 8, borderRadius: 8, marginBottom: 8 }}>
                {w}
              </Text>
            ))}
            {installments.length > 0 ? (
              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 4 }}>Parcelas que vão para os próximos meses</Text>
                {installments.map((t, i) => (
                  <Text key={i} style={{ color: colors.muted }}>
                    {t.description.replace(/\s+PARC.*$/i, '')}: mais {t.installment!.total - t.installment!.n}x de {formatBRL(t.amount)}
                  </Text>
                ))}
              </View>
            ) : null}
            <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>Em qual mês esta fatura entra no planejamento?</Text>
            <MonthSwitcher month={preview.month} onChange={(m) => setPreview({ ...preview, month: m })} />
            <Button title="Salvar fatura" onPress={save} />
          </View>
        ) : null}
      </Sheet>

      {/* Senha do PDF */}
      <Sheet visible={!!passwordFor} title="PDF com senha" onClose={() => setPasswordFor(null)}>
        <Text style={{ color: colors.muted, marginBottom: 10 }}>Este PDF está protegido. Digite a senha para abrir.</Text>
        <Field label="Senha" value={password} onChangeText={setPassword} autoFocus />
        <Button
          title="Abrir"
          onPress={() => {
            const b64 = passwordFor;
            setPasswordFor(null);
            if (b64) void readPdf(b64, password);
          }}
        />
      </Sheet>

      {/* Trocar categoria */}
      <Sheet visible={!!recat} title="Categoria" onClose={() => setRecat(null)}>
        {recat ? (
          <View>
            <Text style={{ color: colors.text, marginBottom: 4 }}>{recat.description}</Text>
            <Text style={{ color: colors.muted, marginBottom: 12 }}>
              {formatBRL(recat.amount)} · categoria do banco: {recat.bank_category || '—'}
            </Text>
            <CategoryChips
              categories={categories}
              selected={recat.category_id}
              onSelect={(id) => {
                const n = recategorize(recat.id, id);
                setRecat(null);
                refresh();
                if (n > 1) Alert.alert('Categoria atualizada', `${n} compras de "${recat.merchant_key}" mudaram para ${cat(id)?.name}.`);
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
