import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './src/components/ui';
import { migrate } from './src/lib/db';
import { prepareDatabase } from './src/lib/sqlite';
import { StoreProvider, useStore, type Tab } from './src/lib/store';
import { CardScreen } from './src/screens/CardScreen';
import { MonthScreen } from './src/screens/MonthScreen';
import { ProjectionScreen } from './src/screens/ProjectionScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

// No celular o banco abre na hora. Na web, primeiro carrega o banco salvo no aparelho.
const dbLoading = prepareDatabase();
if (!dbLoading) migrate();

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'mes', label: 'Mês', icon: '📅' },
  { key: 'projecao', label: 'Projeção', icon: '📈' },
  { key: 'cartao', label: 'Cartão', icon: '💳' },
  { key: 'ajustes', label: 'Ajustes', icon: '⚙️' },
];

function Main() {
  const { tab, setTab } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'mes' && <MonthScreen />}
        {tab === 'projecao' && <ProjectionScreen />}
        {tab === 'cartao' && <CardScreen />}
        {tab === 'ajustes' && <SettingsScreen />}
      </View>
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.card,
          borderTopWidth: 0.5,
          borderTopColor: colors.border,
          paddingBottom: insets.bottom,
        }}
      >
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
              <Text style={{ fontSize: 20, opacity: on ? 1 : 0.5 }}>{t.icon}</Text>
              <Text style={{ fontSize: 12, color: on ? colors.primary : colors.muted, fontWeight: on ? '700' : '400' }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function App() {
  const [ready, setReady] = useState(!dbLoading);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    dbLoading?.then(migrate).then(
      () => setReady(true),
      (e) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, []);
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: 24 }}>
        {error ? (
          <Text style={{ color: colors.text, textAlign: 'center' }}>Não consegui abrir os dados do app: {error}</Text>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Main />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
