import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, CategoryChips, Field, MonthSwitcher, Sheet, colors } from '../components/ui';
import type { Category } from '../lib/categories';
import { formatBRL, parseBRL } from '../lib/money';
import { addOneOff } from '../lib/repo';

const SUGGESTIONS: [string, string][] = [
  ['IPVA', 'Impostos'],
  ['IPTU', 'Impostos'],
  ['Seguro do carro', 'Seguros'],
  ['Licenciamento', 'Carro'],
  ['Revisão do carro', 'Carro'],
  ['Material escolar', 'Educação'],
];

export function OneOffSheet({
  visible,
  month,
  categories,
  onClose,
  onSaved,
}: {
  visible: boolean;
  month: string;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [installments, setInstallments] = useState('1');
  const [start, setStart] = useState(month);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [totalMode, setTotalMode] = useState(true);

  useEffect(() => {
    if (visible) {
      setDescription('');
      setAmount('');
      setInstallments('1');
      setStart(month);
      setCategoryId(null);
      setTotalMode(true);
    }
  }, [visible, month]);

  const cents = parseBRL(amount || '');
  const n = Math.max(1, Math.min(48, parseInt(installments || '1', 10) || 1));
  const perInstallment = cents === null ? null : totalMode ? Math.round(cents / n) : cents;
  const valid = description.trim().length > 0 && perInstallment !== null && perInstallment > 0;

  const pickSuggestion = (name: string, category: string) => {
    setDescription(name);
    const c = categories.find((x) => x.name === category);
    if (c) setCategoryId(c.id);
  };

  return (
    <Sheet visible={visible} title="Gasto pontual" onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
        {SUGGESTIONS.map(([name, cat]) => (
          <Button key={name} title={name} kind="secondary" small onPress={() => pickSuggestion(name, cat)} />
        ))}
      </View>
      <Field label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: IPVA 2027" />
      <Field
        label={totalMode ? 'Valor total (R$)' : 'Valor de cada parcela (R$)'}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0,00"
      />
      <Field label="Número de parcelas (1 = à vista)" value={installments} onChangeText={setInstallments} keyboardType="number-pad" />
      {n > 1 ? (
        <View style={{ marginBottom: 12 }}>
          <Button
            title={totalMode ? 'Prefiro digitar o valor de cada parcela' : 'Prefiro digitar o valor total'}
            kind="link"
            small
            onPress={() => setTotalMode(!totalMode)}
          />
          {perInstallment ? (
            <Text style={{ color: colors.muted, textAlign: 'center' }}>
              {n}x de {formatBRL(perInstallment)}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>
        {n > 1 ? 'Mês da primeira parcela' : 'Mês'}
      </Text>
      <MonthSwitcher month={start} onChange={setStart} />
      <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>Categoria</Text>
      <CategoryChips categories={categories} selected={categoryId} onSelect={setCategoryId} />
      <Button
        title="Adicionar ao planejamento"
        disabled={!valid}
        onPress={() => {
          if (!valid || perInstallment === null) return;
          addOneOff({ description: description.trim(), amount: perInstallment, month: start, category_id: categoryId, installments: n });
          onSaved();
        }}
      />
    </Sheet>
  );
}
