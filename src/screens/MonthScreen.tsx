import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, Text, View } from 'react-native';
import {
  AmountSheet,
  Button,
  Card,
  Check,
  Dot,
  Empty,
  Money,
  MonthSwitcher,
  Screen,
  SectionTitle,
  colors,
  styles,
} from '../components/ui';
import { formatBRL } from '../lib/money';
import {
  deleteEntry,
  ensureMonth,
  getInvoice,
  investmentTotals,
  listCategories,
  listDestinations,
  listEntries,
  monthSummary,
  setInvoicePaid,
  updateEntry,
  type Entry,
} from '../lib/repo';
import { useStore } from '../lib/store';
import { ExtraIncomeSheet } from './ExtraIncomeSheet';
import { InvestmentSheet } from './InvestmentSheet';
import { OneOffSheet } from './OneOffSheet';

export function MonthScreen() {
  const { version, refresh, month, setMonth, setTab } = useStore();
  const [editing, setEditing] = useState<Entry | null>(null);
  const [addingOneOff, setAddingOneOff] = useState(false);
  const [addingIncome, setAddingIncome] = useState(false);
  const [addingInvestment, setAddingInvestment] = useState(false);

  const data = useMemo(() => {
    ensureMonth(month);
    const entries = listEntries(month);
    return {
      entries,
      fixed: entries.filter((e) => e.kind === 'fixa'),
      oneOff: entries.filter((e) => e.kind === 'pontual'),
      parcels: entries.filter((e) => e.kind === 'parcela'),
      income: entries.filter((e) => e.kind === 'renda'),
      extraIncome: entries.filter((e) => e.kind === 'renda_extra'),
      investments: entries.filter((e) => e.kind === 'investimento'),
      investedTotal: investmentTotals(month).reduce((a, t) => a + t.total, 0),
      destinations: listDestinations(),
      invoice: getInvoice(month),
      summary: monthSummary(month),
      categories: listCategories(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, version]);

  const catColor = (id: number | null) => data.categories.find((c) => c.id === id)?.color ?? '#9E9E9E';
  const catName = (id: number | null) => data.categories.find((c) => c.id === id)?.name ?? 'Sem categoria';

  const togglePaid = (e: Entry) => {
    updateEntry(e.id, { paid: e.paid ? 0 : 1 });
    refresh();
  };

  const askDelete = (e: Entry) => {
    const isGroup = !!e.group_id && ((e.inst_total ?? 0) > 1 || e.kind === 'renda_extra');
    const doDelete = (all: boolean) => {
      deleteEntry(e.id, all);
      refresh();
    };
    if (Platform.OS === 'ios' && isGroup) {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: e.description,
          options: e.kind === 'renda_extra' ? ['Apagar só deste mês', 'Apagar de todos os meses', 'Cancelar'] : ['Apagar só esta parcela', 'Apagar todas as parcelas', 'Cancelar'],
          destructiveButtonIndex: [0, 1],
          cancelButtonIndex: 2,
        },
        (i) => {
          if (i === 0) doDelete(false);
          if (i === 1) doDelete(true);
        },
      );
      return;
    }
    Alert.alert(e.kind === 'renda_extra' ? 'Apagar entrada?' : e.kind === 'investimento' ? 'Apagar registro?' : 'Apagar gasto?', e.description, [
      { text: 'Cancelar', style: 'cancel' },
      ...(isGroup ? [{ text: e.kind === 'renda_extra' ? 'Todos os meses' : 'Todas as parcelas', style: 'destructive' as const, onPress: () => doDelete(true) }] : []),
      { text: isGroup ? 'Só esta' : 'Apagar', style: 'destructive', onPress: () => doDelete(false) },
    ]);
  };

  const s = data.summary;
  const missing = data.fixed.filter((e) => e.amount === 0).length;
  const missingIncome = data.income.filter((e) => e.amount === 0).length;

  return (
    <Screen title="Meu mês">
      <MonthSwitcher month={month} onChange={setMonth} />

      <Card>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 6 }}>Conta do mês</Text>
        <SumLine label="Entradas" cents={s.income} sign="+" color={colors.primary} />
        <SumLine label="Gastos previstos" cents={s.total} sign="−" />
        <SumLine label={s.invested < 0 ? 'Resgatado de investimentos' : 'Investido'} cents={Math.abs(s.invested)} sign={s.invested < 0 ? '+' : '−'} color="#3949AB" />
        <View style={{ borderTopWidth: 0.5, borderTopColor: colors.border, marginTop: 8, paddingTop: 8 }}>
          <Text style={{ color: colors.muted }}>{s.balance < 0 ? 'Falta no mês' : 'Sobra do mês'}</Text>
          <Text style={{ fontSize: 30, fontWeight: '700', color: s.balance < 0 ? colors.danger : colors.primary }}>{formatBRL(s.balance)}</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          <Text style={{ color: colors.muted }}>Pago: {formatBRL(s.paid)}</Text>
          <Text style={{ color: colors.muted }}>Falta pagar: {formatBRL(s.total - s.paid)}</Text>
        </View>
        {missing + missingIncome > 0 ? (
          <Text style={{ color: colors.warning, marginTop: 8 }}>
            {missing + missingIncome === 1 ? '1 valor fixo está em branco.' : `${missing + missingIncome} valores fixos estão em branco.`} Toque em "Preencher".
          </Text>
        ) : null}
      </Card>

      <Card>
        <SectionTitle right={<Money cents={s.income} muted />}>Entradas</SectionTitle>
        {data.income.length + data.extraIncome.length === 0 ? <Empty>Cadastre o salário e outras entradas fixas em Ajustes.</Empty> : null}
        {[...data.income, ...data.extraIncome].map((e) => (
          <Pressable
            key={e.id}
            style={styles.row}
            onLongPress={e.kind === 'renda_extra' ? () => askDelete(e) : undefined}
            delayLongPress={350}
          >
            <Check checked={!!e.paid} onPress={() => togglePaid(e)} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, e.paid ? { color: colors.muted } : null]}>{e.description}</Text>
              <Text style={styles.rowSub}>{e.kind === 'renda' ? 'Valor deste mês' : 'Entrada extra'}{e.paid ? ' · recebido' : ''}</Text>
            </View>
            <Pressable onPress={() => setEditing(e)} hitSlop={8}>
              {e.amount === 0 ? (
                <Text style={{ color: colors.warning, fontWeight: '600' }}>Preencher</Text>
              ) : (
                <Money cents={e.amount} style={{ color: colors.primary }} />
              )}
            </Pressable>
          </Pressable>
        ))}
        <Button title="+ Entrada extra (férias, 13º...)" kind="secondary" small onPress={() => setAddingIncome(true)} />
      </Card>

      <Card>
        <SectionTitle right={<Money cents={s.fixed} muted />}>Contas fixas</SectionTitle>
        {data.fixed.length === 0 ? <Empty>Nenhuma conta fixa. Cadastre em Ajustes.</Empty> : null}
        {data.fixed.map((e) => (
          <View key={e.id} style={styles.row}>
            <Check checked={!!e.paid} onPress={() => togglePaid(e)} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, e.paid ? { color: colors.muted } : null]}>{e.description}</Text>
              <Text style={styles.rowSub}>{catName(e.category_id)}</Text>
            </View>
            <Pressable onPress={() => setEditing(e)} hitSlop={8}>
              {e.amount === 0 ? (
                <Text style={{ color: colors.warning, fontWeight: '600' }}>Preencher</Text>
              ) : (
                <Money cents={e.amount} />
              )}
            </Pressable>
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle right={<Money cents={s.card} muted />}>Cartão de crédito</SectionTitle>
        {data.invoice ? (
          <View style={styles.row}>
            <Check
              checked={!!data.invoice.paid}
              onPress={() => {
                setInvoicePaid(data.invoice!.id, !data.invoice!.paid);
                refresh();
              }}
            />
            <Pressable style={{ flex: 1 }} onPress={() => setTab('cartao')}>
              <Text style={styles.rowTitle}>Fatura importada</Text>
              <Text style={[styles.rowSub, { color: colors.primary }]}>Ver gastos por categoria ›</Text>
            </Pressable>
            <Money cents={data.invoice.total} />
          </View>
        ) : data.parcels.length > 0 ? (
          <>
            <Text style={{ color: colors.muted, marginBottom: 4 }}>
              Parcelas já previstas. Compras novas entram quando você importar a fatura deste mês.
            </Text>
            {data.parcels.map((e) => (
              <View key={e.id} style={styles.row}>
                <Dot color={catColor(e.category_id)} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{e.description}</Text>
                  <Text style={styles.rowSub}>
                    Parcela {e.inst_n} de {e.inst_total}
                  </Text>
                </View>
                <Money cents={e.amount} />
              </View>
            ))}
          </>
        ) : (
          <Empty>Nenhuma fatura importada nem parcela prevista para este mês.</Empty>
        )}
        {!data.invoice ? <Button title="Importar fatura" kind="secondary" small onPress={() => setTab('cartao')} /> : null}
      </Card>

      <Card>
        <SectionTitle right={<Money cents={s.oneOff} muted />}>Gastos pontuais</SectionTitle>
        {data.oneOff.length === 0 ? <Empty>IPVA, IPTU, seguro... Adicione aqui o que vai cair neste mês.</Empty> : null}
        {data.oneOff.map((e) => (
          <Pressable key={e.id} style={styles.row} onLongPress={() => askDelete(e)} delayLongPress={350}>
            <Check checked={!!e.paid} onPress={() => togglePaid(e)} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, e.paid ? { color: colors.muted } : null]}>{e.description}</Text>
              <Text style={styles.rowSub}>
                {catName(e.category_id)}
                {e.inst_total ? ` · parcela ${e.inst_n} de ${e.inst_total}` : ''}
              </Text>
            </View>
            <Pressable onPress={() => setEditing(e)} hitSlop={8}>
              <Money cents={e.amount} />
            </Pressable>
          </Pressable>
        ))}
        <Button title="+ Gasto pontual" kind="secondary" small onPress={() => setAddingOneOff(true)} />
        {data.oneOff.length > 0 ? (
          <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
            Segure o dedo sobre um gasto para apagar.
          </Text>
        ) : null}
      </Card>

      <Card>
        <SectionTitle right={<Money cents={s.invested} muted />}>Investimentos</SectionTitle>
        {data.investments.length === 0 ? <Empty>Nenhum aporte registrado neste mês.</Empty> : null}
        {data.investments.map((e) => (
          <Pressable key={e.id} style={styles.row} onLongPress={() => askDelete(e)} delayLongPress={350}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{e.description}</Text>
              <Text style={styles.rowSub}>{e.amount < 0 ? 'Resgate' : 'Aporte'}</Text>
            </View>
            <Pressable onPress={() => setEditing(e)} hitSlop={8}>
              <Money cents={e.amount} style={{ color: e.amount < 0 ? colors.danger : '#3949AB' }} />
            </Pressable>
          </Pressable>
        ))}
        <Text style={{ color: colors.muted, marginTop: 8 }}>
          Total investido até este mês: <Text style={{ fontWeight: '700', color: colors.text }}>{formatBRL(data.investedTotal)}</Text>
        </Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>Soma dos aportes menos os resgates, sem rendimento.</Text>
        <Button title="+ Aporte ou resgate" kind="secondary" small onPress={() => setAddingInvestment(true)} />
      </Card>

      <InvestmentSheet
        visible={addingInvestment}
        month={month}
        destinations={data.destinations}
        onClose={() => setAddingInvestment(false)}
        onSaved={() => {
          setAddingInvestment(false);
          refresh();
        }}
      />
      <AmountSheet
        visible={!!editing}
        title={editing?.description ?? ''}
        initial={Math.abs(editing?.amount ?? 0)}
        onClose={() => setEditing(null)}
        onSave={(cents) => {
          if (editing) {
            // resgates ficam negativos mesmo quando você digita o valor sem sinal
            const value = editing.kind === 'investimento' && editing.amount < 0 ? -Math.abs(cents) : cents;
            updateEntry(editing.id, { amount: value });
          }
          setEditing(null);
          refresh();
        }}
      />
      <ExtraIncomeSheet
        visible={addingIncome}
        month={month}
        onClose={() => setAddingIncome(false)}
        onSaved={() => {
          setAddingIncome(false);
          refresh();
        }}
      />
      <OneOffSheet
        visible={addingOneOff}
        month={month}
        categories={data.categories}
        onClose={() => setAddingOneOff(false)}
        onSaved={() => {
          setAddingOneOff(false);
          refresh();
        }}
      />
    </Screen>
  );
}

function SumLine({ label, cents, sign, color }: { label: string; cents: number; sign: '+' | '−'; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: colors.text, fontSize: 16 }}>{label}</Text>
      <Text style={{ color: color ?? colors.text, fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
        {sign} {formatBRL(cents)}
      </Text>
    </View>
  );
}
