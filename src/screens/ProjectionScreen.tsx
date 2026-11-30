import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Card, Screen, colors } from '../components/ui';
import { formatBRL } from '../lib/money';
import { addMonths, currentMonth, longLabel } from '../lib/months';
import { investmentTotals, monthSummary } from '../lib/repo';
import { useStore } from '../lib/store';

const SEG = { fixed: '#2F6B4F', card: '#3949AB', oneOff: '#EF6C00' };

export function ProjectionScreen() {
  const { version, setMonth, setTab } = useStore();
  const months = useMemo(() => {
    const start = currentMonth();
    return Array.from({ length: 12 }, (_, i) => monthSummary(addMonths(start, i)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  const investments = useMemo(() => investmentTotals(currentMonth()), [version]);
  const investedTotal = investments.reduce((a, t) => a + t.total, 0);
  const max = Math.max(1, ...months.map((m) => m.total));
  const average = months.reduce((a, m) => a + m.total, 0) / months.length;

  return (
    <Screen title="Próximos meses">
      <Card>
        <Text style={{ color: colors.muted }}>
          Gastos do mês (contas fixas, cartão ou parcelas já previstas, e pontuais) comparados com as entradas. A sobra já desconta o que foi investido; em vermelho é mês
          que fecha no negativo. Toque em um mês para abrir.
        </Text>
        <View style={{ flexDirection: 'row', marginTop: 10, flexWrap: 'wrap' }}>
          <Legend color={SEG.fixed} label="Contas fixas" />
          <Legend color={SEG.card} label="Cartão" />
          <Legend color={SEG.oneOff} label="Pontuais" />
        </View>
      </Card>
      <Card>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Investimentos</Text>
        <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 6 }}>Total aplicado até hoje (aportes menos resgates, sem rendimento)</Text>
        <Text style={{ fontSize: 26, fontWeight: '700', color: '#3949AB', marginBottom: 6 }}>{formatBRL(investedTotal)}</Text>
        {investments.length === 0 ? (
          <Text style={{ color: colors.muted }}>Registre aportes em "Meu mês" › Investimentos.</Text>
        ) : (
          investments.map((t) => (
            <View key={t.destination} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
              <Text style={{ color: colors.text }}>{t.destination}</Text>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{formatBRL(t.total)}</Text>
            </View>
          ))
        )}
      </Card>
      {months.map((m) => {
        const heavy = m.total > average * 1.15;
        const negative = m.balance < 0;
        return (
          <Pressable
            key={m.month}
            onPress={() => {
              setMonth(m.month);
              setTab('mes');
            }}
          >
            <Card style={{ paddingVertical: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{longLabel(m.month)}</Text>
                <Text style={{ fontSize: 16, fontWeight: '700', color: heavy ? colors.danger : colors.text }}>
                  {formatBRL(m.total)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  Entradas {formatBRL(m.income)}
                  {m.invested ? ` · Investido ${formatBRL(m.invested)}` : ''}
                </Text>
                <Text style={{ fontSize: 13, fontWeight: '700', color: negative ? colors.danger : colors.primary }}>
                  Sobra {formatBRL(m.balance)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: '#EEF0F3' }}>
                <View style={{ width: `${(m.fixed / max) * 100}%`, backgroundColor: SEG.fixed }} />
                <View style={{ width: `${(m.card / max) * 100}%`, backgroundColor: SEG.card, opacity: m.cardIsForecast ? 0.55 : 1 }} />
                <View style={{ width: `${(m.oneOff / max) * 100}%`, backgroundColor: SEG.oneOff }} />
              </View>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 6 }}>
                Fixas {formatBRL(m.fixed)} · Cartão {formatBRL(m.card)}
                {m.cardIsForecast && m.card > 0 ? ' (parcelas)' : ''} · Pontuais {formatBRL(m.oneOff)}
              </Text>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 14 }}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color, marginRight: 6 }} />
      <Text style={{ color: colors.text, fontSize: 13 }}>{label}</Text>
    </View>
  );
}
