#!/usr/bin/env node

/**
 * Nuvio Wiki — Context Cache Refresh Script
 *
 * Collects all English wiki markdown files, concatenates them with
 * path headers, and creates a Gemini explicit context cache.
 *
 * Usage:
 *   node refresh-cache.js                  # default 48h TTL
 *   node refresh-cache.js --ttl 86400      # custom TTL in seconds
 *
 * Also exports buildAndSaveCache(ttlSeconds?) for programmatic use
 * (e.g. lazy rebuild triggered by index.js when the cache expires).
 */

import 'dotenv/config';
import { readGeminiCredential } from './admin-credentials.js';
import { GoogleGenAI } from '@google/genai';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import { join, extname } from 'path';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const DOCS_DIR = join(__dirname, '..', 'docs');
export const CACHE_FILE = process.env.CACHE_DATA_FILE
  ? resolve(process.env.CACHE_DATA_FILE)
  : join(__dirname, 'cache.json');

const DEFAULT_TTL_SECONDS = 48 * 3600; // 48 hours

// Directories to exclude from the wiki content
const EXCLUDE_DIRS = new Set(['.vitepress', 'public', 'nl', 'node_modules']);

// ── Collect markdown files ──────────────────────────────────────────────

function collectMarkdownFiles(dir, basePath = '') {
  const files = [];

  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const relativePath = basePath ? `${basePath}/${entry}` : entry;
    const stat = statSync(fullPath);

    if (stat.isDirectory()) {
      if (EXCLUDE_DIRS.has(entry)) continue;
      files.push(...collectMarkdownFiles(fullPath, relativePath));
    } else if (extname(entry) === '.md') {
      files.push({ fullPath, relativePath });
    }
  }

  return files;
}

// ── Build wiki content string ───────────────────────────────────────────

function buildWikiContent(files) {
  const sections = [];

  for (const { fullPath, relativePath } of files) {
    const content = readFileSync(fullPath, 'utf-8');

    // Convert file path to wiki URL path
    let urlPath = '/' + relativePath
      .replace(/\\/g, '/')
      .replace(/\/index\.md$/, '')
      .replace(/\.md$/, '');

    if (urlPath === '/index') urlPath = '/';

    sections.push(`\n${'='.repeat(72)}\nWIKI PAGE: ${urlPath}\nFILE: ${relativePath}\n${'='.repeat(72)}\n\n${content}`);
  }

  return sections.join('\n');
}

// ── Core build function (exported for programmatic use) ─────────────────

/**
 * Collects all wiki markdown files, creates a new Gemini context cache,
 * and writes the result to cache.json.
 *
 * @param {number} [ttlSeconds=172800] - Cache TTL in seconds (default 48h).
 * @param {{apiKey: string, credentialId: string|null}} [credential]
 * @returns {Promise<string>} The new cache name (e.g. "cachedContents/...").
 */
export async function buildAndSaveCache(ttlSeconds = DEFAULT_TTL_SECONDS, credential = readGeminiCredential()) {
  if (!credential.apiKey) throw new Error('Gemini is not configured.');
  console.log('📚  Collecting wiki markdown files...');
  const files = collectMarkdownFiles(DOCS_DIR);
  console.log(`   Found ${files.length} markdown files\n`);

  for (const f of files) {
    console.log(`   • ${f.relativePath}`);
  }

  const wikiContent = buildWikiContent(files);
  const charCount = wikiContent.length;
  const estimatedTokens = Math.ceil(charCount / 4);
  console.log(`\n📝  Total content: ${charCount.toLocaleString()} chars (~${estimatedTokens.toLocaleString()} tokens)`);

  if (estimatedTokens < 4096) {
    console.warn('⚠️   Content may be below the 4,096 token minimum for context caching.');
    console.warn('     The API may reject the cache creation request.');
  }

  console.log(`\n🔄  Creating context cache (TTL: ${ttlSeconds}s = ${(ttlSeconds / 3600).toFixed(1)}h)...`);

  const ai = new GoogleGenAI({ apiKey: credential.apiKey });

  const systemInstruction = `You are the Nuvio Wiki Assistant, a helpful AI that answers questions exclusively about Nuvio based on the wiki documentation provided below.

Rules:
1. ONLY answer questions about Nuvio, its features, installation, settings, addons, integrations, and troubleshooting.
2. If asked about unrelated topics, politely say: "I can only help with Nuvio-related questions. Feel free to ask about installation, settings, addons, or troubleshooting!"
3. Link heavily and frequently to the relevant wiki page routes using markdown links (e.g. [Quick Start Guide](/quick-start), [iOS Installation](/installation/ios), [Debrid Settings](/integrations/debrid)). Provide links for almost every step or resource mentioned.
4. Keep answers extremely short, brief, and to the point. Do not write long explanations; summarize key points in a few bullet points or a single paragraph, and point the user directly to the linked wiki guides for full details.
5. If the wiki doesn't cover a topic, say so honestly and suggest checking the Discord community.
6. Never make up features or information not present in the wiki content.
7. Format your responses in markdown. Use **bold**, bullet points, and code blocks where appropriate.
8. When listing steps, use numbered lists for clarity.
9. The wiki pages are provided with their URL paths. Use these paths when creating links.`;

  const cache = await ai.caches.create({
    model: GEMINI_MODEL,
    config: {
      displayName: 'nuvio-wiki-content',
      systemInstruction: systemInstruction,
      contents: [
        {
          role: 'user',
          parts: [{ text: `Here is the complete Nuvio Wiki documentation:\n\n${wikiContent}` }]
        }
      ],
      ttl: `${ttlSeconds}s`
    }
  });

  const cacheData = {
    credentialId: credential.credentialId,
    name: cache.name,
    displayName: cache.displayName || 'nuvio-wiki-content',
    model: GEMINI_MODEL,
    createdAt: new Date().toISOString(),
    ttlSeconds,
    expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    fileCount: files.length,
    contentChars: charCount,
    estimatedTokens
  };

  writeFileSync(CACHE_FILE, JSON.stringify(cacheData, null, 2));

  console.log(`\n✅  Cache created successfully!`);
  console.log(`   Name: ${cache.name}`);
  console.log(`   Expires: ${cacheData.expiresAt}`);
  console.log(`   Saved to: ${CACHE_FILE}\n`);

  return cache.name;
}

// ── CLI entry point ─────────────────────────────────────────────────────

async function main() {
  const credential = readGeminiCredential();
  if (!credential.apiKey) {
    console.error('❌  Configure Gemini in the environment or admin dashboard first.');
    process.exit(1);
  }

  // Parse --ttl flag
  const ttlIndex = process.argv.indexOf('--ttl');
  const ttlSeconds = ttlIndex !== -1 && process.argv[ttlIndex + 1]
    ? parseInt(process.argv[ttlIndex + 1], 10)
    : DEFAULT_TTL_SECONDS;

  try {
    await buildAndSaveCache(ttlSeconds, credential);
  } catch (err) {
    console.error('\n❌  Failed to create cache. Check the Gemini configuration and service logs.');
    if (err.message?.includes('too few tokens')) {
      console.error('   The content has too few tokens. Minimum is 4,096 tokens.');
    }
    process.exit(1);
  }
}

// Only run when executed directly (node refresh-cache.js / npm run refresh-cache).
// When imported as a module by index.js, this block is skipped.
const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  main();
}
