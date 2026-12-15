// Virtual module supplied by VitePress when local search is enabled.
declare module '@localSearchIndex' {
  const sources: Record<string, () => Promise<{ default: string }>>
  export default sources
}
