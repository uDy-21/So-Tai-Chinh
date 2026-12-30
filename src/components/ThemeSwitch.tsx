import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../modules/types';

interface ThemeSwitchProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export function ThemeSwitch({ theme, onToggle }: ThemeSwitchProps) {
  const isDark = theme === 'dark';

  return (
    <label
      className="relative inline-flex shrink-0 cursor-pointer select-none items-center"
      title="Chuyển giao diện Sáng / Tối"
    >
      <input
        type="checkbox"
        role="switch"
        checked={isDark}
        onChange={onToggle}
        aria-label="Chuyển giao diện tối"
        className="peer sr-only"
      />
      <span className="relative flex h-6 w-[46px] items-center justify-between rounded-full border border-[var(--line)] bg-[var(--surface-soft)] px-[5px] transition-colors duration-200 hover:border-[var(--accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]">
        <Sun
          className={`z-10 h-[11px] w-[11px] transition-colors duration-200 ${
            isDark ? 'text-[var(--muted)] opacity-55' : 'text-white'
          }`}
          strokeWidth={2.4}
        />
        <Moon
          className={`z-10 h-[11px] w-[11px] transition-colors duration-200 ${
            isDark ? 'text-[var(--on-accent)] opacity-100' : 'text-[var(--muted)] opacity-60'
          }`}
          strokeWidth={2.2}
        />
        <span
          aria-hidden="true"
          className={`absolute left-[2px] top-[2px] h-[18px] w-[18px] rounded-full shadow-sm transition-all duration-200 ${
            isDark
              ? 'translate-x-[22px] bg-[var(--accent)]'
              : 'translate-x-0 bg-amber-500'
          }`}
        />
      </span>
    </label>
  );
}
