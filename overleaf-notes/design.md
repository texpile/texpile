# Overleaf projects in Texpile

A Texpile user opens an Overleaf project and edits it live with people who stay in Overleaf's web editor.

## Shape

Texpile already has a guest mode: a guest window shows a project whose files live in a Yjs doc that a host keeps.
Opening an Overleaf project reuses it unchanged. An **Overleaf host** plays the host's part inside the same window:

```
guest UI (WorkspaceView, editors, file tree, PDF pane)
   │  CollabSession frames over an in-process transport pair
Overleaf host (renderer, lib/overleaf/host)
   │  Y.Text  <->  Overleaf OT ops (lib/overleaf/ot)
   │  window.texpileOverleaf (preload)
Electron main (electron/src/overleaf)
   │  cookies of the persist:overleaf partition, REST and the socket.io 0.9 websocket
Overleaf (overleaf.com or a self-hosted server)
```

- **Electron main** holds the account. Sign-in opens Overleaf's own login page in a window with its own
  partition, so the cookie never reaches the renderer. Main proxies REST calls (CSRF token added there) and
  keeps the live sockets. Contract: `TexpileOverleafBridge` in `apps/texpile-editor/src/app.d.ts`, types in
  `lib/overleaf/native/overleafTypes.ts`.
- **OT** (`lib/overleaf/ot`): Overleaf's text type (insert, delete and comment components at character
  offsets), transform, the client state machine with one op in flight and one pending, version tracking,
  and the translation between `Y.Text` deltas and OT ops. Pure TypeScript, no Svelte, no IPC.
- **Overleaf host** (`lib/overleaf/host`): builds the Yjs doc the guest reads.
  - manifest: every doc is a `text` entry, every file a `binary` entry whose `rev` follows its hash
  - every doc is joined at open, its text seeded into its `Y.Text`, and kept in step both ways
  - blob requests download files; uploads go to Overleaf's upload route (creating folders as needed)
  - file ops (rename, move, delete) map to Overleaf's entity routes; tree events update the manifest
  - compile requests compile on Overleaf and push the PDF; SyncTeX goes to Overleaf's sync routes
  - `mainFile` meta follows the project's root doc
  - Overleaf users show as peers with carets (clientTracking), later comments and track changes
- **Guest UI**: the guest controller takes a transport from outside, so `joinOverleaf(projectId)` builds the
  pair and starts the host. Start view gets "Open Overleaf project": sign in, pick a project, open it.

## Rules

- Overleaf's server is AGPL. Read it to learn the protocol and write our own code. No third-party client or
  competing editor is named in this repo.
- A reconnect never overwrites. Missed updates come from `joinDoc` with the last version; when that fails the
  host merges with the word merge (`lib/diff`) and sends the difference.
- Never send personal data anywhere but the user's chosen Overleaf server.
