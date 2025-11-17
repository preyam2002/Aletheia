"use client";

import { useTheme } from '@/contexts/ThemeContext';
import { Moon, Sun } from 'lucide-react';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      className="border-4 border-foreground p-3 bg-background hover:bg-foreground hover:text-background transition-all"
      aria-label="Toggle theme"
    >
      {theme === 'dark' ? (
        <Sun className="h-5 w-5" strokeWidth={3} />
      ) : (
        <Moon className="h-5 w-5" strokeWidth={3} />
      )}
    </button>
  );
}
