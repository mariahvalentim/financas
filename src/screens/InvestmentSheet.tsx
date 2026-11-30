import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Field, MonthSwitcher, Sheet, colors } from '../components/ui';
import { parseBRL } from '../lib/money';
import { addInvestment } from '../lib/repo';

const DEFAULTS = ['Reserva de emergência', 'Tesouro Direto', 'CDB', 'Previdência', 'Ações', 'Fundos'];

export function InvestmentSheet({
  visible,
  month,
  destinations,
  onClose,
  onSaved,
}: {
  visible: boolean;
  month: string;
  destinations: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [destination, setDestination] = useState('');
  const [amount, setAmount] = useState('');
  const [withdraw, setWithdraw] = useState(false);
  const [m, setM] = useState(month);

  useEffect(() => {
    if (visible) {
      setDestination('');
      setAmount('');
      setWithdraw(false);
      setM(month);
    }
  }, [visible, month]);

  const cents = parseBRL(amount || '');
  const valid = destination.trim().length > 0 && cents !== null && cents > 0;
  const options = [...destinations, ...DEFAULTS.filter((d) => !destinations.includes(d))].slice(0, 8);

  return (
    <Sheet visible={visible} title={withdraw ? 'Resgate' : 'Dinheiro investido'} onClose={onClose}>
      <View style={{ flexDirection: 'row', marginBottom: 12 }}>
        <View style={{ flex: 1, marginRight: 4 }}>
          <Button title="Aporte" kind={withdraw ? 'secondary' : 'primary'} small onPress={() => setWithdraw(false)} />
        </View>
        <View style={{ flex: 1, marginLeft: 4 }}>
          <Button title="Resgate" kind={withdraw ? 'primary' : 'secondary'} small onPress={() => setWithdraw(true)} />
        </View>
      </View>
      <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>Onde?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        {options.map((d) => (
          <Button key={d} title={d} kind={destination === d ? 'primary' : 'secondary'} small onPress={() => setDestination(d)} />
        ))}
      </View>
      <Field label="Nome do investimento" value={destination} onChangeText={setDestination} placeholder="Ex.: Tesouro Selic 2029" />
      <Field label="Valor (R$)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
      <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>Mês</Text>
      <MonthSwitcher month={m} onChange={setM} />
      <Button
        title={withdraw ? 'Registrar resgate' : 'Registrar aporte'}
        disabled={!valid}
        onPress={() => {
          if (!valid || cents === null) return;
          addInvestment({ destination: destination.trim(), amount: withdraw ? -cents : cents, month: m });
          onSaved();
        }}
      />
    </Sheet>
  );
}
