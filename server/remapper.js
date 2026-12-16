// Narrow, read-only boundary for Sync Bridge. Never forward a browser request,
// provider credentials, server identifiers, account state or raw evidence.
import { isDeepStrictEqual } from 'node:util';

const MAX_BATCH = 50;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_IN_FLIGHT = 4;
const NAMESPACES = new Set(['imdb', 'trakt', 'tmdb', 'tvdb', 'simkl', 'mal', 'kitsu', 'anidb', 'anilist']);
const NATIVE = new Set(['mal', 'kitsu', 'anidb', 'anilist']);
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const isRevision = value => integer(value, 0, Number.MAX_SAFE_INTEGER);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function settings(env) {
  if (env.REMAPPER_ENABLED !== 'true' || !env.REMAPPER_URL) return null;
  try {
    const url = new URL(env.REMAPPER_URL);
    const loopback = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) return null;
    const key = env.REMAPPER_API_KEY || '';
    if ((!loopback || key) && !/^[!-~]{32,512}$/.test(key)) return null;
    return { base: url.href.replace(/\/+$/, ''), key };
  } catch {
    return null; // An optional integration must not break server startup.
  }
}

// Rebuild a canonical reference, then require an exact match. An episode
// entity has its own ID; a coordinate always uses a parent with a known order.
function validReference(ref) {
  if (!isObject(ref)) return false;
  const { namespace, id, kind } = ref;
  if (!NAMESPACES.has(namespace) || !['movie', 'show', 'episode'].includes(kind)) return false;
  if (typeof id !== 'string' || !(namespace === 'imdb' ? /^tt\d{1,32}$/ : /^[1-9]\d{0,31}$/).test(id)) return false;
  const canonical = { namespace, id, kind };
  if (namespace === 'simkl') {
    if (kind === 'movie' ? !['movies', 'anime'].includes(ref.catalog) : !['tv', 'anime'].includes(ref.catalog)) return false;
    canonical.catalog = ref.catalog;
  }
  if (NATIVE.has(namespace) || (canonical.catalog === 'anime' && kind !== 'movie')) {
    if (kind === 'movie') return false;
    canonical.order = 'native';
    if (namespace === 'anidb' || canonical.catalog === 'anime') canonical.episodeType = 'R';
    if (kind === 'episode') {
      if (!integer(ref.episode, 1, 1000000)) return false;
      canonical.episode = ref.episode;
    }
  } else if (kind === 'episode' && ref.episode !== undefined) {
    if (!integer(ref.season, 0, 100000) || !integer(ref.episode, 1, 1000000)) return false;
    Object.assign(canonical, { season: ref.season, episode: ref.episode, order: 'aired' });
  } else if (kind === 'episode' && !['trakt', 'tvdb', 'tmdb'].includes(namespace)) {
    return false;
  }
  return isDeepStrictEqual(canonical, ref);
}

function requestsFor(body) {
  if (!isObject(body) || Object.keys(body).length !== 2
    || !['nuvio', 'stremio'].includes(body.target)
    || !Array.isArray(body.sources) || !integer(body.sources.length, 1, MAX_BATCH)
    || !body.sources.every(validReference)) return null;
  return body.sources.map(source => ({
    source,
    target: { namespace: body.target, kind: source.kind, supportedIdFormats: ['imdb', 'kitsu'] },
    live: false,
    allowInferred: false
  }));
}

function projectedIds(part, target) {
  const { ref, destination, coverage } = part || {};
  if (!isObject(ref) || !isObject(destination) || ref.namespace !== target.namespace
    || ref.kind !== target.kind || ref.instance || ref.catalog || ref.orderId
    || coverage?.start !== 0 || coverage?.end !== 1) return null;
  const { idFormat, contentId, videoId } = destination;
  const kitsu = idFormat === 'kitsu';
  if (!(kitsu || idFormat === 'imdb') || typeof contentId !== 'string'
    || !(kitsu ? /^kitsu:[1-9]\d{0,31}$/ : /^tt\d{1,32}$/).test(contentId)) return null;
  if (target.kind === 'episode') {
    if (!integer(ref.episode, 1, 1000000) || ref.id !== videoId) return null;
    if (kitsu) {
      if (ref.order !== 'native' || ref.season !== undefined
        || (ref.episodeType !== undefined && ref.episodeType !== 'R')
        || videoId !== contentId + ':' + ref.episode) return null;
    } else if (ref.order !== 'aired' || ref.episodeType !== undefined
      || !integer(ref.season, 0, 100000) || videoId !== contentId + ':' + ref.season + ':' + ref.episode) return null;
  } else if (ref.id !== contentId || ref.season !== undefined || ref.episode !== undefined
    || (target.kind === 'movie' ? kitsu || videoId !== contentId : videoId !== undefined)) return null;
  return { contentId, ...(videoId ? { videoId } : {}) };
}

function decision(result, request, revision) {
  if (!isObject(result) || !isDeepStrictEqual(result.source, request.source)
    || !isDeepStrictEqual(result.target, request.target) || result.graphRevision !== revision
    || !Array.isArray(result.candidates) || !Array.isArray(result.diagnostics)) {
    throw new Error('Uncorrelated resolver response');
  }
  const unsafe = { status: 'unsafe' };
  if (result.truncated !== false || result.diagnostics.some(item =>
    ['explicit_exclusion', 'conflicting_exclusion', 'graph_changed', 'identity_collision'].includes(item?.code))) return unsafe;
  if (result.status === 'not_found' && (result.candidates.length || result.safeToSync !== false)) return unsafe;
  if (['not_found', 'ambiguous', 'partial', 'unavailable'].includes(result.status)) {
    return { status: result.status };
  }
  if (result.status !== 'resolved' || result.safeToSync !== true) return unsafe;
  const exact = result.candidates.filter(candidate => candidate?.relation === 'equivalent');
  const candidate = exact[0];
  if (exact.length !== 1 || candidate.trusted !== true || candidate.complete !== true
    || !Number.isFinite(candidate.confidence) || candidate.confidence < 0.8 || candidate.confidence > 1
    || !Array.isArray(candidate.parts)) return unsafe;
  // A fully resolved split still cannot safely carry a single resume point.
  if (candidate.parts.length !== 1) return { status: 'multipart' };
  const ids = projectedIds(candidate.parts[0], request.target);
  if (!ids || typeof result.asOf !== 'string' || !Number.isFinite(Date.parse(result.asOf))
    || (result.validUntil !== null && typeof result.validUntil !== 'string')) return unsafe;
  const expiry = result.validUntil === null ? null : Date.parse(result.validUntil);
  if (expiry !== null && (!Number.isFinite(expiry) || expiry <= Date.now() || expiry <= Date.parse(result.asOf))) {
    return { status: 'expired' };
  }
  return { status: 'resolved', ...ids, expiry };
}

async function readJson(response) {
  if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('application/json')) {
    await response.body?.cancel();
    throw new Error('Resolver unavailable');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_RESPONSE_BYTES) throw new Error('Oversized resolver response');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function isRemapperConfigured(env) {
  return Boolean(settings(env));
}

export function createRemapperHandler({ env = process.env, request = fetch } = {}) {
  let inFlight = 0;
  return async (req, res) => {
    // Read the dashboard overlay once per request, keeping the concurrency
    // budget shared across credential changes and in-flight calls.
    const config = settings(env);
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    const check = req.method === 'GET';
    if (!config) return res.status(check ? 200 : 503).json({ enabled: false });
    const requests = check ? null : requestsFor(req.body);
    if (!check && !requests) return res.status(400).json({ error: 'Invalid media references.' });
    if (inFlight >= MAX_IN_FLIGHT) return res.status(429).json({ error: 'Remapper is busy.' });
    const controller = new AbortController();
    const abort = () => controller.abort();
    res.once('close', abort);
    inFlight++;
    try {
      const endpoint = check ? '/v1/status' : '/v1/resolve/batch';
      const response = await request(config.base + endpoint, {
        method: check ? 'GET' : 'POST',
        redirect: 'error',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(check ? 5000 : 48000)]),
        headers: {
          'Content-Type': 'application/json',
          ...(config.key ? { Authorization: 'Bearer ' + config.key } : {})
        },
        ...(requests ? { body: JSON.stringify({ requests }) } : {})
      });
      if (response.status === 429) {
        await response.body?.cancel();
        const seconds = Number(response.headers.get('retry-after'));
        if (integer(seconds, 1, 60)) res.set('Retry-After', String(seconds));
        return res.status(429).json({ error: 'Remapper is busy.' });
      }
      const data = await readJson(response);
      if (check) {
        const { status, graphRevision } = data?.database || {};
        if (status !== 'ready' || !isRevision(graphRevision)) throw new Error('Resolver not ready');
        return res.json({ enabled: true, revision: graphRevision });
      }
      const revision = data?.results?.[0]?.graphRevision;
      if (!isRevision(revision) || !Array.isArray(data.results) || data.results.length !== requests.length) {
        throw new Error('Incomplete resolver response');
      }
      const results = data.results.map((result, index) => decision(result, requests[index], revision));
      return res.json({ revision, results });
    } catch {
      // Upstream errors and evidence can contain private addresses and tokens.
      if (!res.destroyed) return res.status(502).json({ error: 'Remapper unavailable. Try again later.' });
    } finally {
      inFlight--;
      res.off('close', abort);
    }
  };
}
