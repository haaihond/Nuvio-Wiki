import { createContext } from 'react'
import type { SharedProps } from 'fumadocs-ui/contexts/search'

/** One router, appearance preference and search dialog, owned by VitePress. */
export interface WikiBridge {
  dark: boolean
  push: (href: string) => void
  readMarkdown: (path: string) => Promise<string>
  toggleTheme: () => void
  search: (state: SharedProps) => void
  attach: (slot: HTMLDivElement | null) => void
}

export const prerenderBridge: WikiBridge = {
  dark: false,
  push() {},
  async readMarkdown() { return '' },
  toggleTheme() {},
  search() {},
  attach() {}
}

export const WikiContext = createContext<WikiBridge>(prerenderBridge)
