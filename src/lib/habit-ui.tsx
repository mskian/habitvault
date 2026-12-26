import React from "react";
import { Brain, Clock, Dumbbell, HeartPulse, Sparkles } from "lucide-react";

export const CATEGORY_META: Record<
  string,
  { label: string; icon: React.FC<{ className?: string }> }
> = {
  fitness: { label: "Fitness", icon: Dumbbell },
  routine: { label: "Routine", icon: Clock },
  mind: { label: "Mind", icon: Brain },
  health: { label: "Health", icon: HeartPulse },
  custom: { label: "Custom", icon: Sparkles },
};

export const HABIT_COLORS: Record<
  string,
  {
    dot: string;
    badge: string;
    bar: string;
    activeBorder: string;
    activeBg: string;
    checkBtn: string;
  }
> = {
  emerald: {
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25",
    bar: "bg-emerald-500",
    activeBorder: "border-emerald-500/45",
    activeBg: "bg-emerald-500/8 dark:bg-emerald-500/10",
    checkBtn: "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950",
  },
  sky: {
    dot: "bg-sky-500",
    badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/25",
    bar: "bg-sky-500",
    activeBorder: "border-sky-500/45",
    activeBg: "bg-sky-500/8 dark:bg-sky-500/10",
    checkBtn: "bg-sky-600 dark:bg-sky-500 text-white dark:text-zinc-950",
  },
  amber: {
    dot: "bg-amber-500",
    badge: "bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30",
    bar: "bg-amber-500",
    activeBorder: "border-amber-500/45",
    activeBg: "bg-amber-500/10",
    checkBtn: "bg-amber-500 text-zinc-950",
  },
  violet: {
    dot: "bg-violet-500",
    badge: "bg-violet-500/12 text-violet-700 dark:text-violet-300 ring-1 ring-violet-500/25",
    bar: "bg-violet-500",
    activeBorder: "border-violet-500/45",
    activeBg: "bg-violet-500/8 dark:bg-violet-500/10",
    checkBtn: "bg-violet-600 dark:bg-violet-500 text-white",
  },
  rose: {
    dot: "bg-rose-500",
    badge: "bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25",
    bar: "bg-rose-500",
    activeBorder: "border-rose-500/45",
    activeBg: "bg-rose-500/8 dark:bg-rose-500/10",
    checkBtn: "bg-rose-600 dark:bg-rose-500 text-white",
  },
  indigo: {
    dot: "bg-indigo-500",
    badge: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/25",
    bar: "bg-indigo-500",
    activeBorder: "border-indigo-500/45",
    activeBg: "bg-indigo-500/8 dark:bg-indigo-500/10",
    checkBtn: "bg-indigo-600 dark:bg-indigo-500 text-white",
  },
  teal: {
    dot: "bg-teal-500",
    badge: "bg-teal-500/12 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/25",
    bar: "bg-teal-500",
    activeBorder: "border-teal-500/45",
    activeBg: "bg-teal-500/8 dark:bg-teal-500/10",
    checkBtn: "bg-teal-600 dark:bg-teal-500 text-white dark:text-zinc-950",
  },
};

export function getHabitColor(color: string) {
  return HABIT_COLORS[color] || HABIT_COLORS.emerald;
}
