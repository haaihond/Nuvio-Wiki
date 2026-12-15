/**
 * Adapted from coollabsio/coolify-docs src/components/cards/media-card{,-group}.tsx.
 * Copyright 2025 Andras Bacsai (Apache-2.0). Changes: all cards are links,
 * use Nuvio illustrations instead of Coolify assets and size to the column.
 */
import * as React from 'react'
import Link from 'fumadocs-core/link'

export function MediaCardGroup({ children }: { children: React.ReactNode }) {
  return <div data-cool-docs className="wiki-media-grid mt-5 grid gap-4">{children}</div>
}

export function MediaCard({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <Link href={href} data-card className="method-card method-card-primary block overflow-hidden rounded-xl border bg-fd-card text-fd-card-foreground no-underline! transition duration-200 hover:-translate-y-1">
      <div className="not-prose wiki-art" aria-hidden="true">{children}</div>
      <div className="px-4 py-3">
        <h3 className="not-prose !m-0 text-base font-medium">{title}</h3>
      </div>
    </Link>
  )
}
