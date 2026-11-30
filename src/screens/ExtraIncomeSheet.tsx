import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Field, Sheet, colors, styles } from '../components/ui';
import { parseBRL } from '../lib/money';
import { monthKey, splitMonth } from '../lib/months';
import { addExtraIncome } from '../lib/repo';

const SUGGESTIONS = ['Férias', '13º salário (1ª parcela)', '13º salário (2ª parcela)', 'PLR', 'Restituição do IR', 'Freela'];
const NAMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function ExtraIncomeSheet({
  visible,
  month,
  onClose,
  onSaved,
}: {
  visible: boolean;
  month: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [year, setYear] = useState(splitMonth(month).year);
  const [selected, setSelected] = useState<string[]>([month]);
  const [repeat, setRepeat] = useState(false);

  useEffect(() => {
    if (visible) {
      setDescription('');
      setAmount('');
      setYear(splitMonth(month).year);
      setSelected([month]);
      setRepeat(false);
    }
  }, [visible, month]);

  const cents = parseBRL(amount || '');
  const valid = description.trim().length > 0 && cents !== null && cents > 0 && selected.length > 0;
  const toggle = (m: string) => setSelected((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m].sort()));

  return (
    <Sheet visible={visible} title="Entrada extra" onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
        {SUGGESTIONS.map((name) => (
          <Button key={name} title={name} kind="secondary" small onPress={() => setDescription(name)} />
        ))}
      </View>
      <Field label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: Férias" />
      <Field label="Valor em cada mês (R$)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />

      <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>Em quais meses? Toque para marcar um ou mais.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
        <Pressable hitSlop={12} onPress={() => setYear(year - 1)}>
          <Text style={styles.monthArrow}>‹</Text>
        </Pressable>
        <Text style={[styles.monthLabel, { minWidth: 80 }]}>{year}</Text>
        <Pressable hitSlop={12} onPress={() => setYear(year + 1)}>
          <Text style={styles.monthArrow}>›</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
        {NAMES.map((n, i) => {
          const key = monthKey(year, i + 1);
          const on = selected.includes(key);
          return (
            <Pressable
              key={key}
              onPress={() => toggle(key)}
              style={[styles.chip, { borderColor: colors.primary, width: '22%', alignItems: 'center' }, on && { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: on ? '#fff' : colors.text }}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      {selected.length > 0 ? (
        <Text style={{ color: colors.muted, marginBottom: 10 }}>
          Selecionados: {selected.map((m) => `${NAMES[splitMonth(m).month - 1]}/${String(splitMonth(m).year).slice(2)}`).join(', ')}
        </Text>
      ) : null}

      <Pressable onPress={() => setRepeat(!repeat)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
        <View style={[styles.check, repeat && styles.checkOn]}>{repeat ? <Text style={{ color: '#fff', fontWeight: '700' }}>✓</Text> : null}</View>
        <Text style={{ color: colors.text, flex: 1 }}>Repetir nesses meses nos próximos 4 anos</Text>
      </Pressable>

      <Button
        title="Adicionar entrada"
        disabled={!valid}
        onPress={() => {
          if (!valid || cents === null) return;
          addExtraIncome({ description: description.trim(), amount: cents, months: selected, repeatYears: repeat ? 4 : 0 });
          onSaved();
        }}
      />
    </Sheet>
  );
}
