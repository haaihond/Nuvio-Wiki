/**
 * Coolify Docs (coollabsio/coolify-docs), Apache-2.0, Copyright 2025 Andras Bacsai.
 * Modified for Nuvio Wiki; see THIRD_PARTY_NOTICES.md for source, revision and changes.
 */
import * as React from 'react';
import type { ComponentProps, MouseEvent } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import type { FullSearchTriggerProps, SearchTriggerProps } from 'fumadocs-ui/layouts/shared/slots/search-trigger';
import {
  Sidebar as NotebookSidebar,
  SidebarCollapseTrigger,
  SidebarProvider,
  SidebarTrigger as NotebookSidebarTrigger,
  useSidebar,
} from 'fumadocs-ui/layouts/notebook/slots/sidebar';
import { Search3 } from 'reicon-react/icons/Search3';
import { Sidebar } from 'reicon-react/icons/Sidebar';
import { ThemeToggle } from './theme-toggle';
import { cn } from './cn';

const mobileHeaderButtonClassName =
  'inline-flex size-9 items-center justify-center rounded-lg border bg-fd-secondary/50 text-fd-secondary-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground';

export function MobileSearchTrigger({
  hideIfDisabled,
  onClick,
  color: _color,
  size: _size,
  ...props
}: SearchTriggerProps) {
  const { setOpenSearch, enabled } = useSearchContext();
  const { text } = useI18n();

  if (hideIfDisabled && !enabled) return null;

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event);

    if (!event.defaultPrevented) {
      setOpenSearch(true);
    }
  }

  return (
    <button
      type="button"
      data-search=""
      aria-label={text.search}
      {...props}
      className={cn(mobileHeaderButtonClassName, 'me-2')}
      onClick={handleClick}
    >
      <Search3 className="size-4.5" weight="Filled" aria-hidden="true" />
    </button>
  );
}

export function FullSearchTriggerWithReicon({
  hideIfDisabled,
  className,
  onClick,
  ...props
}: FullSearchTriggerProps) {
  const { enabled, hotKey, setOpenSearch } = useSearchContext();
  const { text } = useI18n();

  if (hideIfDisabled && !enabled) return null;

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event);

    if (!event.defaultPrevented) {
      setOpenSearch(true);
    }
  }

  return (
    <button
      type="button"
      data-search-full=""
      {...props}
      className={cn(
        'inline-flex items-center gap-2 rounded-lg border bg-fd-secondary/50 p-1.5 ps-2 text-sm text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground',
        className,
      )}
      onClick={handleClick}
    >
      <Search3 className="size-4" weight="Filled" aria-hidden="true" />
      {text.search}
      <div className="ms-auto inline-flex gap-0.5">
        {hotKey.map((key, index) => (
          <kbd key={index} className="rounded-md border bg-fd-background px-1.5">
            {key.display}
          </kbd>
        ))}
      </div>
    </button>
  );
}

function DesktopSidebarTrigger(props: ComponentProps<'button'>) {
  const { collapsed } = useSidebar();
  const nl = useI18n().locale === 'nl';
  const label = nl ? (collapsed ? 'Zijbalk tonen' : 'Zijbalk verbergen') : (collapsed ? 'Expand sidebar' : 'Collapse sidebar');
  return (
    <SidebarCollapseTrigger {...props} aria-controls="nd-sidebar" aria-label={label} aria-expanded={!collapsed}
      title={label}>
      <Sidebar className="size-4.5" weight="Filled" aria-hidden="true" />
    </SidebarCollapseTrigger>
  );
}

export function MobileSidebarTrigger({ className: _className, children: _children, ...props }: ComponentProps<'button'>) {
  const { open } = useSidebar();
  const nl = useI18n().locale === 'nl';
  const label = nl ? (open ? 'Menu sluiten' : 'Menu openen') : (open ? 'Close menu' : 'Open menu');
  return (
    <NotebookSidebarTrigger {...props} aria-expanded={open} aria-label={label} data-mobile-sidebar-toggle="" className={mobileHeaderButtonClassName}>
      <Sidebar className="size-4.5" weight="Filled" aria-hidden="true" />
    </NotebookSidebarTrigger>
  );
}

export function MobileDrawerHeaderActions() {
  return (
    <>
      <ThemeToggle />
      <MobileSidebarTrigger />
    </>
  );
}

export const mobileSidebarSlots = {
  provider: SidebarProvider,
  root: NotebookSidebar,
  trigger: MobileSidebarTrigger,
  collapseTrigger: DesktopSidebarTrigger,
  useSidebar,
};

export const mobileSearchTriggerSlots = {
  sm: MobileSearchTrigger,
  full: FullSearchTriggerWithReicon,
};
