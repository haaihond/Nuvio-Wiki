# Nuvio Wiki frontend notices

Nuvio Wiki's own code is covered by the [project MIT license](LICENSE).
The licenses below apply to the indicated third-party material. This is a
Nuvio community project, not a Coolify product or an endorsement by Coolify.

## Coolify Docs

**Copyright 2025 Andras Bacsai.** Licensed under the Apache License,
Version 2.0. The complete [upstream license](docs/public/licenses/coolify-docs.txt)
is included in the static build under `licenses/coolify-docs.txt`.

Source: [coollabsio/coolify-docs at eea04c3ed6e5cc0b3c477bf2c0b83cc385197eac](https://github.com/coollabsio/coolify-docs/tree/eea04c3ed6e5cc0b3c477bf2c0b83cc385197eac).
The following paths in `docs/.vitepress/theme/coolify/` adapt the official
documentation shell, not the Coolify hosting dashboard:

| Nuvio file | Coolify Docs source | Changes |
| --- | --- | --- |
| `Notebook.tsx` | `src/routes/$.tsx`, `src/routes/__root.tsx` | VitePress routing and Vue content slot, localized controls, accessible drawer, no ads. |
| `navigation.tsx` | `src/lib/docs/page-tree.ts`, `src/lib/docs/docs-layout-tabs.tsx` | Nuvio guides, languages, tools, base paths and previous/next links. |
| `layout.shared.tsx`, `cn.ts` | `src/lib/ui/` | Nuvio branding and links, local class helper. |
| `mobile-header-controls.tsx`, `theme-toggle.tsx`, `social.tsx` | `src/components/layout/{mobile-header-controls,theme-toggle,github-info,discord-info}.tsx` | VitePress appearance preference and locale, restored sidebar collapse, static community links without analytics or live counters. |
| `page-actions.tsx` | `src/components/layout/page-actions.tsx`, `src/components/docs/markdown-copy-button.tsx` | Copy static guide Markdown or safe links; open the wiki source or editor without sending the current URL to AI providers. |
| `cool-callout.tsx`, `cool-types.ts`, `media-card.tsx` | `src/components/docs/{cool-callout.tsx,cool-types.ts}`, `src/components/cards/{media-card,media-card-group}.tsx` | Local icon imports, semantic headings, localized copy actions, Nuvio guide links and artwork. |
| `app.css` | `src/styles/app.css` | Notebook theme, header, cards and prose styles adapted to this build, omitting unused sections. |

The shell uses the real Fumadocs Notebook layout and page components, not
a reproduction of their markup. The pinned versions of `fumadocs-ui`,
`fumadocs-core`, Tailwind CSS, Reicon and Lucide React match that upstream
revision. React and React DOM use a later patch of the same 19.2 series.

## Runtime dependencies

See [frontend license texts](docs/public/licenses/frontend.txt), also included
under `licenses/frontend.txt` in the built site. These include the direct and
transitive packages in the production browser bundle. When upgrading, check
`package-lock.json` and update the shipped notices for any changed packages. The [Reicon license](https://github.com/devchauhann/reicon/blob/main/LICENSE)
comes from the upstream repository because the npm package omits its text.
