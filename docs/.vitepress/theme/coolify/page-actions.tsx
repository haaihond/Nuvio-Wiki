/**
 * Adapted from coollabsio/coolify-docs src/components/docs/markdown-copy-button.tsx
 * and src/components/layout/page-actions.tsx. Copyright 2025 Andras Bacsai,
 * Apache-2.0. Copy static guide source, never an editor's live DOM or data.
 * Use Nuvio's project links instead of third-party AI links and ads.
 */
import * as React from 'react'
import { use, useEffect, useState } from 'react'
import { buttonVariants } from 'fumadocs-ui/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from 'fumadocs-ui/components/ui/popover'
import { ChevronDown, Link2, PencilLine, TextIcon } from 'lucide-react'
import { Copy } from 'reicon-react/icons/Copy'
import { CopySuccess2 } from 'reicon-react/icons/CopySuccess2'
import { SquareArrowRightUp } from 'reicon-react/icons/SquareArrowRightUp'
import { WikiContext } from './wiki-context'
import { cn } from './cn'

type Props = { path: string; nl: boolean; home: boolean }

function CopyButton({ path, nl, markdown, className }: Omit<Props, 'home'> & { markdown?: boolean; className?: string }) {
  const { readMarkdown } = use(WikiContext)
  const [state, setState] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state !== 'copied' && state !== 'failed') return
    const reset = setTimeout(() => setState('idle'), 1800)
    return () => clearTimeout(reset)
  }, [state])
  async function copy() {
    setState('copying')
    try {
      if (!markdown) {
        await navigator.clipboard.writeText(location.origin + location.pathname)
      } else if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const text = readMarkdown(path).then(value => new Blob([value], { type: 'text/plain' }))
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })])
      } else {
        await navigator.clipboard.writeText(await readMarkdown(path))
      }
      setState('copied')
    } catch {
      setState('failed')
    }
  }
  const label = markdown ? (nl ? 'Kopieer tekst' : 'Copy Markdown') : (nl ? 'Kopieer link' : 'Copy link')
  const Icon = state === 'copied' ? CopySuccess2 : Copy
  return (
    <button type="button" aria-live="polite" disabled={state === 'copying'} onClick={copy}
      className={className ?? buttonVariants({ color: 'secondary', size: 'sm',
        className: 'gap-2 [&_svg]:size-3.5 [&_svg]:text-fd-muted-foreground' })}>
      {markdown || state === 'copied' ? <Icon weight="Filled" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
      {state === 'copied' ? (nl ? 'Gekopieerd' : 'Copied')
        : state === 'failed' ? (nl ? 'Mislukt' : 'Copy failed') : label}
    </button>
  )
}

function ViewOptionsPopover({ path, nl, home }: Props) {
  const repo = 'https://github.com/haaihond/Nuvio-Wiki/'
  const source = '/main/docs/' + encodeURI(path)
  const items = [
    { title: nl ? 'Open op GitHub' : 'Open on GitHub', href: repo + 'blob' + source, icon: <TextIcon /> },
    { title: nl ? 'Bewerk op GitHub' : 'Edit on GitHub', href: repo + 'edit' + source, icon: <PencilLine /> },
  ]
  const option = 'inline-flex items-center gap-2 rounded-lg p-2 text-sm hover:bg-fd-accent hover:text-fd-accent-foreground [&_svg]:size-4'
  return <Popover>
    <PopoverTrigger className={cn(buttonVariants({ color: 'secondary', size: 'sm' }),
      'gap-2 data-[state=open]:bg-fd-accent data-[state=open]:text-fd-accent-foreground')}>
      {nl ? 'Openen' : 'Open'}
      <ChevronDown className="size-3.5 text-fd-muted-foreground" aria-hidden />
    </PopoverTrigger>
    <PopoverContent className="flex flex-col" aria-label={nl ? 'Paginaopties' : 'Page options'}>
      {!home && <CopyButton path={path} nl={nl} className={option} />}
      {items.map(item => (
        <a key={item.href} href={item.href} rel="noreferrer noopener" target="_blank" className={option}>
          {item.icon}
          {item.title}
          <SquareArrowRightUp className="ms-auto size-3.5 text-fd-muted-foreground" weight="Filled" aria-hidden />
        </a>
      ))}
    </PopoverContent>
  </Popover>
}

export function PageActions(props: Props) {
  return <div className="wiki-page-actions mt-4 flex flex-wrap gap-2 border-t pt-4 max-xl:mb-4 max-xl:ps-2">
    <CopyButton path={props.path} nl={props.nl} markdown={!props.home} />
    <ViewOptionsPopover {...props} />
  </div>
}
