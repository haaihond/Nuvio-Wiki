// Preloaded only by the admin route tests. The real Express app and maintenance
// CLIs run in isolated child processes, with no external provider requests.
import { Server } from 'node:http';
import { Socket } from 'node:net';

const listen = Server.prototype.listen;
Server.prototype.listen = function (_port, ready) {
  this.once('listening', () => process.send({ port: this.address().port }));
  return listen.call(this, 0, '127.0.0.1', ready);
};
Socket.prototype.connect = () => { throw new Error('External network disabled for this test.'); };

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  const headers = new Headers(init.headers);
  const failed = message => Response.json({ error: { message }, message }, { status: 403 });
  switch (url.hostname) {
    case 'resolver.example.test':
      if (headers.get('authorization') === 'Bearer ' + 'private-read-'.repeat(3)) {
        return Response.json({ database: { status: 'ready', graphRevision: 7 } });
      }
      break;
    case 'api.themoviedb.org':
      if (url.searchParams.get('api_key') === 'private-tmdb') {
        return Response.json({ overview: 'Synthetic plot' });
      }
      break;
    case 'challenges.cloudflare.com':
      if (new URLSearchParams(init.body).get('secret') === 'private-challenge') {
        return Response.json({ success: true, action: 'penguplay-create', hostname: 'localhost' });
      }
      break;
    case 'pengu.uk':
      if (JSON.parse(init.body).creation_key === 'private-creation') {
        return Response.json({ accessToken: 'issued', addonUrl: 'https://pengu.uk/issued/manifest.json' });
      }
      break;
    case 'api.simkl.com':
    case 'api.trakt.tv': {
      const body = JSON.parse(init.body);
      const provider = url.hostname.split('.')[1];
      if (body.client_secret === 'private-' + provider) {
        if (body.code === 'reject') return failed(body.client_secret);
        // A successful provider response must not be forwarded wholesale.
        return Response.json({ access_token: provider + '-issued', client_secret: body.client_secret });
      }
      break;
    }
    case 'generativelanguage.googleapis.com': {
      const key = headers.get('x-goog-api-key');
      if (key === 'private-rejected') return failed(key);
      if (!['private-gemini', 'private-rotation'].includes(key)) break;
      if (url.pathname.endsWith('/cachedContents')) return Response.json({ name: 'cachedContents/test' });
      if (url.pathname.endsWith('/fileSearchStores') || url.pathname.endsWith('/fileSearchStores/offline')) {
        return Response.json({ name: 'fileSearchStores/offline', activeDocumentCount: 1 });
      }
      if (url.pathname.endsWith(':uploadToFileSearchStore')) {
        return Response.json({}, { headers: { 'x-goog-upload-url': url.origin + '/mock-upload' } });
      }
      if (url.pathname.startsWith('/mock-upload')) {
        return Response.json({ done: true, response: { documentName: 'offline-doc' } },
          { headers: { 'x-goog-upload-status': 'final' } });
      }
      if (url.pathname.endsWith(':streamGenerateContent')) {
        const text = key === 'private-rotation' ? 'Rotated' : 'Connected';
        const chunk = { candidates: [{ content: { role: 'model', parts: [{ text }] } }] };
        return new Response('data: ' + JSON.stringify(chunk) + '\n\n', {
          headers: { 'Content-Type': 'text/event-stream' }
        });
      }
      break;
    }
  }
  throw new Error('Unexpected request or wrong synthetic key.');
};
