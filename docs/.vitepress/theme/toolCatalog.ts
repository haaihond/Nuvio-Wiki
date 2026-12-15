// Public tool links are shared by the Notebook sidebar, search and workspace.
// Do not change IDs: guides and saved links use /tools#<id>.
export const tools = [
  {
    id: 'quickstart',
    name: 'Quickstart',
    summary: 'Connect TorBox and AIOStreams, or set up PenguPlay for free.',
    group: 'Set up'
  },
  {
    id: 'p2p',
    name: 'P2P Setup Generator',
    summary: 'Build a peer-to-peer configuration for AIOStreams without debrid keys.',
    group: 'Set up'
  },
  {
    id: 'configuration-profiles',
    name: 'Configuration Profiles',
    summary: 'Create a setup plan and share it by code without including credentials.',
    group: 'Set up'
  },
  {
    id: 'sync-bridge',
    name: 'Sync Bridge',
    summary: 'Preview and sync watch history, progress and lists between accounts.',
    group: 'Move data'
  },
  {
    id: 'stremio-migration',
    name: 'Stremio to Nuvio',
    summary: 'Bring your Stremio history, saved titles and compatible add-ons into a Nuvio profile.',
    group: 'Move data'
  },
  {
    id: 'profile-transfer',
    name: 'Profile Transfer',
    summary: 'Export a Nuvio profile to a file or restore one from a backup.',
    group: 'Move data'
  },
  {
    id: 'badge-editor',
    name: 'Badge Editor',
    summary: 'Design stream badges with keywords or regex, test titles and export JSON.',
    group: 'Customize'
  }
] as const

export type ToolId = (typeof tools)[number]['id']

export function toolFromHash(hash: string) {
  if (hash === '#trakt') hash = '#sync-bridge'
  return tools.find(tool => hash === '#' + tool.id)
}
