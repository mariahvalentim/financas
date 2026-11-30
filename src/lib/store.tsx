import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { currentMonth } from './months';

export type Tab = 'mes' | 'projecao' | 'cartao' | 'ajustes';

type Store = {
  /** Muda a cada alteração nos dados, para as telas lerem de novo do banco. */
  version: number;
  refresh: () => void;
  month: string;
  setMonth: (m: string) => void;
  tab: Tab;
  setTab: (t: Tab) => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [month, setMonth] = useState(currentMonth());
  const [tab, setTab] = useState<Tab>('mes');
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ version, refresh, month, setMonth, tab, setTab }), [version, refresh, month, tab]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fora do StoreProvider');
  return s;
}
