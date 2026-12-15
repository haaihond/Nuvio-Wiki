/**
 * Coolify Docs (coollabsio/coolify-docs), Apache-2.0, Copyright 2025 Andras Bacsai.
 * Modified for Nuvio Wiki; see THIRD_PARTY_NOTICES.md for source, revision and changes.
 */
export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}
