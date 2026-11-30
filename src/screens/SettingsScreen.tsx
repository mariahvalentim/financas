import * as DocumentPicker from 'expo-document-picker';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Button, Card, CategoryChips, Dot, Field, Money, Screen, SectionTitle, Sheet, colors, styles } from '../components/ui';
import { centsToInput, parseBRL } from '../lib/money';
import {
  addCategory,
  archiveFixedBill,
  exportAll,
  importAll,
  listCategories,
  listFixedBills,
  saveFixedBill,
  type FixedBill,
} from '../lib/repo';
import { readPickedText, shareJsonFile } from '../lib/files';
import { useStore } from '../lib/store';

const PALETTE = ['#2F6B4F', '#0277BD', '#5E35B1', '#D81B60', '#EF6C00', '#00897B', '#6D4C41', '#C62828', '#3949AB', '#7CB342'];

export function SettingsScreen() {
  const { version, refresh } = useStore();
  const bills = useMemo(() => listFixedBills(false), [version]);
  const incomes = useMemo(() => listFixedBills(true), [version]);
  const categories = useMemo(() => listCategories(), [version]);
  const [editing, setEditing] = useState<Partial<FixedBill> | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [color, setColor] = useState(PALETTE[0]);

  const catName = (id: number | null) => categories.find((c) => c.id === id)?.name ?? 'Sem categoria';

  const doExport = async () => {
    try {
      const date = new Date().toISOString().slice(0, 10);
      await shareJsonFile(`financas-backup-${date}.json`, exportAll());
    } catch (e) {
      Alert.alert('Erro no backup', e instanceof Error ? e.message : String(e));
    }
  };

  const doImport = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'public.json', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    Alert.alert('Restaurar backup?', 'Todos os dados atuais do app serão substituídos pelos do arquivo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Restaurar',
        style: 'destructive',
        onPress: async () => {
          try {
            const text = await readPickedText(res.assets[0]);
            importAll(text);
            refresh();
            Alert.alert('Pronto', 'Backup restaurado.');
          } catch (e) {
            Alert.alert('Erro ao restaurar', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  return (
    <Screen title="Ajustes">
      <Card>
        <SectionTitle
          right={<Button title="+ Nova" kind="secondary" small onPress={() => setEditing({ name: '', default_amount: 0, due_day: null, category_id: null, is_income: 1 })} />}
        >
          Entradas fixas
        </SectionTitle>
        <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 4 }}>
          Salário e outras entradas. Elas aparecem em todos os meses sem valor, porque mudam de um mês para o outro: você preenche o
          valor em cada mês. Férias e 13º você adiciona em "Meu mês", só nos meses em que vão cair.
        </Text>
        {incomes.map((b) => (
          <Pressable key={b.id} style={styles.row} onPress={() => setEditing(b)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{b.name}</Text>
              {b.due_day ? <Text style={styles.rowSub}>cai dia {b.due_day}</Text> : null}
            </View>
            <Text style={{ color: colors.muted }}>valor de cada mês</Text>
          </Pressable>
        ))}
      </Card>

      <Card>
        <SectionTitle right={<Button title="+ Nova" kind="secondary" small onPress={() => setEditing({ name: '', default_amount: 0, due_day: null, category_id: null, is_income: 0 })} />}>
          Contas fixas
        </SectionTitle>
        <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 4 }}>
          São copiadas para cada mês novo. Deixe o valor em branco para contas que mudam todo mês (como luz e água) e preencha no mês.
        </Text>
        {bills.map((b) => (
          <Pressable key={b.id} style={styles.row} onPress={() => setEditing(b)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{b.name}</Text>
              <Text style={styles.rowSub}>
                {catName(b.category_id)}
                {b.due_day ? ` · vence dia ${b.due_day}` : ''}
              </Text>
            </View>
            {b.default_amount ? <Money cents={b.default_amount} /> : <Text style={{ color: colors.muted }}>valor variável</Text>}
          </Pressable>
        ))}
      </Card>

      <Card>
        <SectionTitle right={<Button title="+ Nova" kind="secondary" small onPress={() => setNewCategory('')} />}>Categorias</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {categories.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 8 }}>
              <Dot color={c.color} />
              <Text style={{ color: colors.text }}>{c.name}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <SectionTitle>Backup</SectionTitle>
        <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 8 }}>
          Os dados ficam só neste celular. Exporte de vez em quando e guarde o arquivo (no iCloud Drive, por exemplo) para não perder nada se
          trocar de aparelho.
        </Text>
        <Button title="Exportar backup" kind="secondary" onPress={doExport} />
        <Button title="Restaurar backup" kind="link" onPress={doImport} />
      </Card>

      <BillSheet
        bill={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          refresh();
        }}
        onArchive={(id) => {
          Alert.alert('Remover?', 'Ela sai dos próximos meses. Os meses que já passaram continuam como estão.', [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Remover',
              style: 'destructive',
              onPress: () => {
                archiveFixedBill(id);
                setEditing(null);
                refresh();
              },
            },
          ]);
        }}
      />

      <Sheet visible={newCategory !== null} title="Nova categoria" onClose={() => setNewCategory(null)}>
        <Field label="Nome" value={newCategory ?? ''} onChangeText={setNewCategory} autoFocus />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 }}>
          {PALETTE.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, marginRight: 8, marginBottom: 8, borderWidth: color === c ? 3 : 0, borderColor: '#000' }}
            />
          ))}
        </View>
        <Button
          title="Adicionar"
          disabled={!newCategory?.trim()}
          onPress={() => {
            addCategory(newCategory ?? '', color);
            setNewCategory(null);
            refresh();
          }}
        />
      </Sheet>
    </Screen>
  );
}

function BillSheet({
  bill,
  categories,
  onClose,
  onSaved,
  onArchive,
}: {
  bill: Partial<FixedBill> | null;
  categories: ReturnType<typeof listCategories>;
  onClose: () => void;
  onSaved: () => void;
  onArchive: (id: number) => void;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);

  useEffect(() => {
    if (bill) {
      setName(bill.name ?? '');
      setAmount(centsToInput(bill.default_amount ?? 0));
      setDueDay(bill.due_day ? String(bill.due_day) : '');
      setCategoryId(bill.category_id ?? null);
    }
  }, [bill]);

  const cents = amount.trim() ? parseBRL(amount) : 0;
  const day = dueDay.trim() ? parseInt(dueDay, 10) : null;
  const valid = name.trim().length > 0 && cents !== null && (day === null || (day >= 1 && day <= 31));
  const income = !!bill?.is_income;
  const noun = income ? 'entrada fixa' : 'conta fixa';

  return (
    <Sheet visible={!!bill} title={bill?.id ? `Editar ${noun}` : `Nova ${noun}`} onClose={onClose}>
      <Field label="Nome" value={name} onChangeText={setName} placeholder={income ? 'Ex.: Salário, aluguel recebido' : 'Ex.: Plano de saúde'} />
      {income ? (
        <Text style={{ color: colors.muted, marginBottom: 14 }}>
          Esta entrada aparece em todos os meses sem valor. Você preenche quanto recebeu (ou espera receber) em cada mês.
        </Text>
      ) : (
        <Field label="Valor padrão (R$), em branco se varia" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
      )}
      <Field label={income ? 'Dia em que cai (opcional)' : 'Dia do vencimento (opcional)'} value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" />
      {income ? null : (
        <>
          <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>Categoria</Text>
          <CategoryChips categories={categories} selected={categoryId} onSelect={setCategoryId} />
        </>
      )}
      <Button
        title="Salvar"
        disabled={!valid}
        onPress={() => {
          if (!valid || cents === null) return;
          saveFixedBill({ id: bill?.id, name: name.trim(), default_amount: income ? 0 : cents, due_day: day, category_id: income ? null : categoryId, is_income: income ? 1 : 0 });
          onSaved();
        }}
      />
      {bill?.id ? <Button title={`Remover ${noun}`} kind="link" onPress={() => onArchive(bill.id!)} /> : null}
    </Sheet>
  );
}
