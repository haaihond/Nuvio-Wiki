import type { TransformContext } from 'vitepress'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Notebook } from './Notebook'

/** VitePress owns #app and its lean SSR payload. Render the Notebook *around*
 * that island so the real layout and links also work before JS loads. */
export function wrapNotebook(html: string, _file: string, context: TransformContext) {
  const { pageData: page, siteData: site, content } = context
  const island = '<div id="app">' + (context.page === '404.md' ? '' : content) + '</div>'
  const frame = renderToString(createElement(Notebook, { page, site }))
  const slot = '<div id="wiki-document"></div>'
  if (!html.includes(island) || !frame.includes(slot)) {
    throw new Error('Missing Notebook document mount on ' + context.page)
  }
  const filled = frame.replace(slot, () => '<div id="wiki-document">' + island + '</div>')
  return html.replace(island, () => '<div id="wiki-notebook">' + filled + '</div>')
}
