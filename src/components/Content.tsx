import { createContext, useContext, type ReactNode } from 'react';
import { fetchContent } from '../lib/api';
import { useAsync } from '../lib/hooks';
import type { Content } from '../lib/types';

const Ctx = createContext<Content>({});
export const useContent = () => useContext(Ctx);

export function ContentProvider({ children }: { children: ReactNode }) {
  const { data, error, loading } = useAsync(fetchContent, []);
  if (loading) return <p className="state wrap muted" role="status">Načítám…</p>;
  if (error) return <div className="state wrap"><p className="msg error" role="alert">{error}</p></div>;
  return <Ctx.Provider value={data ?? {}}>{children}</Ctx.Provider>;
}
