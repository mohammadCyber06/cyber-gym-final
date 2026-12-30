import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

export type ThemeRole = 'staff' | 'member';
export type Theme = 'dark' | 'light';

const STORE = 'cyber-gym-theme-v3';

interface ThemeApi {
  theme: Theme;
  toggle: () => void;
  setRole: (role: ThemeRole) => void;
}

const Context = createContext<ThemeApi | null>(null);

/** Dark is the first-use default for both roles; each role keeps its own choice. */
function load(): Record<ThemeRole, Theme> {
  const themes: Record<ThemeRole, Theme> = { staff: 'dark', member: 'dark' };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    for (const role of ['staff', 'member'] as const) {
      if (saved?.[role] === 'dark' || saved?.[role] === 'light') themes[role] = saved[role];
    }
  } catch {
    /* preference only */
  }
  return themes;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themes, setThemes] = useState(load);
  const [role, setRole] = useState<ThemeRole>('staff');
  const theme = themes[role];

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.body.dataset.themeRole = role;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101310' : '#f4f6f1');
  }, [theme, role]);

  const toggle = useCallback(() => {
    setThemes((current) => {
      const next = { ...current, [role]: current[role] === 'dark' ? 'light' : 'dark' } as Record<ThemeRole, Theme>;
      try {
        localStorage.setItem(STORE, JSON.stringify(next));
      } catch {
        /* preference only */
      }
      return next;
    });
  }, [role]);

  const value = useMemo(() => ({ theme, toggle, setRole }), [theme, toggle]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useTheme(role?: ThemeRole) {
  const value = useContext(Context);
  if (!value) throw new Error('ThemeProvider missing');
  const { setRole } = value;
  useLayoutEffect(() => {
    if (role) setRole(role);
  }, [role, setRole]);
  return value;
}
