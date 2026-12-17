// Modo claro / escuro / automático (segue o celular ou o computador) para a área do corretor e o painel.
// O site público continua sempre escuro.
import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

export type ThemeChoice = 'auto' | 'light' | 'dark';
const KEY = 'yes-theme';
const listeners = new Set<() => void>();

export function getThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
function resolve(choice: ThemeChoice): 'light' | 'dark' {
  if (choice !== 'auto') return choice;
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
function apply() {
  const theme = resolve(getThemeChoice());
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f4f2ed' : '#0b0b0c');
}
export function setThemeChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* sem storage */
  }
  apply();
  listeners.forEach((fn) => fn());
}

/** Liga o tema escolhido enquanto a área está aberta; ao sair (ir para o site) volta ao escuro. */
export function useAreaTheme(enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    apply();
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    const onChange = () => getThemeChoice() === 'auto' && apply();
    mq?.addEventListener?.('change', onChange);
    return () => {
      mq?.removeEventListener?.('change', onChange);
      delete document.documentElement.dataset.theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0b0b0c');
    };
  }, [enabled]);
}

const NEXT: Record<ThemeChoice, ThemeChoice> = { auto: 'light', light: 'dark', dark: 'auto' };
const LABEL: Record<ThemeChoice, string> = { auto: 'Automático', light: 'Claro', dark: 'Escuro' };

/** Botão que alterna Automático → Claro → Escuro. */
export function ThemeToggle({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice);
  useEffect(() => {
    const fn = () => setChoice(getThemeChoice());
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  const Icon = choice === 'light' ? Sun : choice === 'dark' ? Moon : Monitor;
  return (
    <button
      type="button"
      data-tour="theme"
      onClick={() => setThemeChoice(NEXT[choice])}
      aria-label={`Tema: ${LABEL[choice]}. Trocar`}
      title={`Tema: ${LABEL[choice]}`}
      className={`inline-flex items-center gap-2 rounded-full border border-[color:var(--ov-line)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)] ${className}`}
    >
      <Icon size={15} />
      {compact ? null : <span>Tema: {LABEL[choice]}</span>}
    </button>
  );
}
