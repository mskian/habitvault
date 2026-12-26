import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";
import type { ThemeMode } from "../lib/types";

const OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { mode: "light", label: "Light", icon: Sun },
  { mode: "dark", label: "Dark", icon: Moon },
  { mode: "system", label: "System", icon: Monitor },
];

interface ThemeToggleProps {
  compact?: boolean;
  onSelect?: (mode: ThemeMode) => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false, onSelect }) => {
  const { theme, setTheme } = useTheme();

  function handleChange(next: ThemeMode) {
    setTheme(next);
    if (onSelect) onSelect(next);
  }

  if (compact) {
    const idx = OPTIONS.findIndex((o) => o.mode === theme);
    const next = OPTIONS[(idx + 1) % OPTIONS.length];
    const CurrentIcon = OPTIONS[Math.max(0, idx)].icon;
    return (
      <button
        type="button"
        onClick={() => handleChange(next.mode)}
        title={`Theme: ${OPTIONS[Math.max(0, idx)].label} (tap for ${next.label})`}
        aria-label={`Switch theme to ${next.label}`}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
      >
        <CurrentIcon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-1 shrink-0"
    >
      {OPTIONS.map(({ mode, label, icon: Icon }) => {
        const active = theme === mode;
        return (
          <button
            key={mode}
            type="button"
            onClick={() => handleChange(mode)}
            title={`${label} theme`}
            aria-label={`${label} theme`}
            aria-pressed={active}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer ${
              active
                ? "bg-[var(--bg-surface)] text-emerald-600 dark:text-emerald-400 shadow-sm ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
};
