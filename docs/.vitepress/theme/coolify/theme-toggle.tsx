/**
 * Coolify Docs (coollabsio/coolify-docs), Apache-2.0, Copyright 2025 Andras Bacsai.
 * Modified for Nuvio Wiki; see THIRD_PARTY_NOTICES.md for source, revision and changes.
 */
import * as React from 'react';
import { useEffect, useState } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import { WikiContext } from './wiki-context';
import { Moon3 } from 'reicon-react/icons/Moon3';
import { Sun } from 'reicon-react/icons/Sun';

export function ThemeToggle() {
  const { dark, toggleTheme } = React.use(WikiContext);
  const nl = useI18n().locale === 'nl';
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && dark;
  const nextTheme = isDark ? 'light' : 'dark';
  const Icon = isDark ? Sun : Moon3;

  return (
    <button
      type="button"
      data-theme-toggle=""
      aria-label={nl ? (isDark ? 'Licht thema' : 'Donker thema') : `Switch to ${nextTheme} theme`}
      className="inline-flex size-9 items-center justify-center rounded-lg border bg-fd-secondary/50 text-fd-secondary-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
      onClick={toggleTheme}
    >
      <Icon className="size-4" weight="Filled" aria-hidden="true" />
    </button>
  );
}
