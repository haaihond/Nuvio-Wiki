# Run Nuvio Wiki locally

This guide covers local use and development on your own computer. It does not deploy or expose the wiki as a public website.

There are two ways to run the project:

| Mode | Starts | Use it when |
| --- | --- | --- |
| Documentation only | VitePress website | You are writing or reviewing documentation |
| Complete local environment | VitePress website and Node.js backend | You are working on AI search, status, Sync Bridge, profiles, feedback, or other interactive tools |

## 1. Install the prerequisites

Install:

- A current Node.js LTS release, including npm
- Git

Verify both from a terminal:

```bash
node --version
npm --version
git --version
```

## 2. Download the project

**Using a source ZIP?** Extract it, open a terminal in its `Nuvio-Wiki` folder and skip to step 3. Cloning the remote repository instead would leave out local changes that haven’t been pushed.

To start from GitHub:

```bash
git clone https://github.com/haaihond/Nuvio-Wiki.git
cd Nuvio-Wiki
```

If you already have the repository, open a terminal in its root directory instead.

## 3. Choose what to run

### Documentation only

This is the shortest path. It does not require API keys or the backend.

#### Windows launcher

If your existing checkout has the optional, untracked `Start Nuvio Wiki.cmd`, double-click it in the project folder. For a fresh clone or source ZIP, use the terminal steps below. The launcher:

1. Checks that Node.js is installed.
2. Installs the website dependencies when needed.
3. Starts VitePress on port `5173`.
4. Opens the wiki in your default browser.

The local address is [http://localhost:5173](http://localhost:5173).

#### Terminal

On Windows, macOS, or Linux:

```bash
npm install
npm run docs:dev
```

Open the local address printed in the terminal. VitePress refreshes the page when documentation or theme files change.

You are finished if you only need the documentation website. Press `Ctrl+C` in the terminal to stop it.

### Complete local environment

Use this mode when interactive features need to reach the local Node.js backend.

Install both sets of dependencies:

```bash
npm install
npm --prefix server install
```

Create the backend environment file.

On Windows PowerShell:

```powershell
Copy-Item server/.env.example server/.env
```

On macOS or Linux:

```bash
cp server/.env.example server/.env
```

Open `server/.env`. Keep these local defaults unchanged:

```dotenv
PORT=3001
ALLOWED_ORIGIN=http://localhost:5173
KNOWLEDGE_MODE=file-search
```

The backend can start without provider keys. Only the assistant requires Gemini.
Configure keys in `server/.env` or leave the provider fields blank and set a
[strong dashboard secret](server/README.md#private-admin-dashboard).
Once the server is running, unlock the dashboard from **Search Docs** and
select **API keys**. You can set missing values, then replace or remove
only those saved in the dashboard. Read the
[key storage and rotation guidance](server/README.md#managing-integration-keys)
before saving your first key. Never commit `server/.env` or a local database.

Start the website and backend together from the repository root:

```bash
npm run dev
```

This runs:

- VitePress at [http://localhost:5173](http://localhost:5173)
- The Node.js backend at [http://localhost:3001](http://localhost:3001)

VitePress forwards its configured backend API requests to port `3001`. The first AI request can take longer while File Search prepares the documentation index.

Open the frontend at the exact origin in `ALLOWED_ORIGIN`. For local Trakt or Simkl sign-in, register the corresponding callback on the **frontend**, not port 3001: `http://localhost:5173/api/trakt/callback` or `http://localhost:5173/api/simkl/callback`. The development server also handles `/setup/CODE` links like the production reverse proxy.

Press `Ctrl+C` once to stop both processes.

## 4. Verify the local environment

For documentation-only mode:

- Open [http://localhost:5173](http://localhost:5173).
- Open several pages and refresh one directly.
- Edit a Markdown file in `docs/` and confirm that the browser updates.

For the complete environment, also open:

```text
http://localhost:3001/api/ai/health
http://localhost:5173/api/status
```

The first address verifies the backend directly. The second verifies that the website's development proxy can reach it.

## Common commands

Run these from the repository root unless noted otherwise.

| Command | Purpose |
| --- | --- |
| `npm run docs:dev` | Start only the documentation website |
| `npm run server:dev` | Start only the backend with file watching |
| `npm run dev` | Start the website and backend together |
| `npm run docs:build` | Build the production website and validate internal links |
| `npm run docs:preview` | Preview the most recent production build locally |
| `npm run check:notebook` | Type-check the Notebook shell, its framework adapter and the Vue tools |
| `npm run test:admin` | Check dashboard metrics, limits and priority links |
| `npm run test:admin-browser` | Exercise Search Docs, session privacy, mobile layouts and key management in the latest build against a temporary backend with synthetic keys and no live provider calls |
| `npm run test:notebook` | Exercise the most recent build with Chromium on loopback |
| `npm run test:wiki-proxy` | Test the VitePress dev server at `/wiki/` against a temporary backend. Stop any local server on port 3001 first. |
| `npm run test:badge-editor` | Check badge matching, serialization and keyword rules |
| `npm run test:badge-browser` | Exercise editing, touch layouts, downloads and imports on the latest build |
| `npm run test:media-bridge` | Check Sync Bridge planning, provider adapters and Remapper decisions |
| `npm run test:remapper-browser` | Test the built Sync Bridge with a synthetic ZIP and intercepted API calls |
| `npm --prefix server test` | Run the backend tests |

The [optional Remapper service](server/README.md#optional-sync-bridge-identity-checks) is not required for local development or these tests. Additional focused tests are available in the root `package.json` for AI Markdown, the badge editor, configuration profiles, and profile transfer.

## Troubleshooting

### `node` or `npm` is not recognized

Install a current Node.js LTS release, close and reopen the terminal, then run:

```bash
node --version
npm --version
```

### A package cannot be found

Make sure dependencies were installed for the part you are running:

```bash
npm install
npm --prefix server install
```

The website and backend have separate package files and separate `node_modules` directories.

### The backend stops immediately

Read the backend error in the terminal. Check the port, the knowledge mode, and whether the local database directory is writable. A missing Gemini key disables chat, not the backend.

You can also start the backend by itself for clearer output:

```bash
npm run server:dev
```

### The website loads but an interactive tool fails

Confirm that you used `npm run dev`, not `npm run docs:dev`, and open the backend health address:

```text
http://localhost:3001/api/ai/health
```

Also keep the backend on port `3001`. The VitePress development proxy is configured for that port.

### Port `5173` or `3001` is already in use

Stop the other process using that port, then run the start command again. The Windows launcher deliberately requires port `5173` so it does not silently open a different address. In complete mode, keep VitePress on `5173` because `ALLOWED_ORIGIN` uses that exact origin.

### A documentation change does not appear

Check that the file is inside `docs/`, save it, and inspect the VitePress terminal for a Markdown or build error. Restart `npm run docs:dev` if the file watcher was interrupted.

## Before submitting changes

Build the documentation before opening a pull request:

```bash
npm run docs:build
```

This renders the site and checks its internal links. Run the focused test commands relevant to any application code you changed.

## Documentation shell and tools

The shell uses Coolify Docs' Fumadocs Notebook layout. Its implementation
and attributions are listed in [third-party notices](THIRD_PARTY_NOTICES.md).
VitePress still owns Markdown, routes, translations, local search and the Vue
tool components. No Coolify control panel, terminal or separate app server is
needed. The Vue article stays mounted inside the same Notebook content slot
when the reader changes theme, opens a menu or switches tools.

- Open `/tools` for the directory, or go straight to a tool such as
  `/tools#configuration-profiles`. Move between tools to keep drafts in the
  current tab. Save important work before refreshing or leaving the page.
- The [Badge Editor](http://localhost:5173/tools#badge-editor) runs without
  the backend. Its working set uses local storage at the current origin.
  Undo history and test titles stay in memory. Export a JSON file for backups
  or to move between browsers. Importing JSON never publishes a file.
- The starter set links to NardBadges images; offline, the editor renders
  text labels. Arbitrary image URLs from imports require an explicit preview
  action. URL import requires HTTPS and permission from the remote host.
  The editor runs matching in a dedicated web worker with a time limit.
- Static preview supports the UI and client-only actions, not the server APIs.
  Use the complete local environment above for the connected workflows.
- The sidebar uses the existing generated English/Dutch guide trees.
  `docs/.vitepress/theme/toolCatalog.ts` defines the public tool IDs used by
  the sidebar, search and directory. Keep IDs stable for bookmarked links.
- After installing dependencies, run `npm run check:notebook`, then
  `npm run docs:build` and `npm run test:notebook`. These browser checks
  use only local test responses for APIs and never sign in to a real account.
  If Puppeteer needs a browser, follow the same setup as for Mermaid.
  Run the tool unit suites **after** building, since guide checks inspect
  the rendered output. Also run `npm run test:badge-browser` and
  `npm run test:wiki-proxy` for changes to tools or proxy routes.

### Base paths and API routes

`VITEPRESS_BASE` applies to pages and static assets, **not** to the API.
Keep the same value for the build and its browser tests. For example, with
`VITEPRESS_BASE=/wiki/`, status is at `/wiki/status` but reads `/api/status`
on the same origin. The API proxy and OAuth callbacks stay at `/api/…`.

The local proxy test checks the actual dev server, the status page and the
shared setup redirect at `/wiki/setup/ABC234` with a disposable backend. It
does not exercise external services or authorize any accounts. Production
is configured for `/`; hosting under another path also needs matching
static-file and shared-link rewrites. A static preview alone cannot verify
those production routes.
