# Live co-editing with Overleaf

This page records what live co-editing between a Texpile peer and the Overleaf web editor needs. The protocol facts were read in Overleaf's source (AGPL, `services/real-time`, `services/document-updater`, `services/web/app/src/Features/Editor`) and checked against a local Community Edition at `http://localhost:8090` with `.scratch/live-spike.ts`. Paths below are relative to that source tree. The protocol is private and undocumented.

## What live co-editing needs

1. A websocket connection per project, joined with the session cookie (`src/overleaf/realtime.ts`).
2. One `joinDoc` per open document. It returns the text and a version number.
3. An OT client per document. It sends local edits as `applyOtUpdate` and applies the edits other people made as `otUpdateApplied`.
4. A bridge between that OT client and the document's `Y.Text`.
5. A recovery path for the cases where the server drops the connection (stale ops, bad hash, network).
6. Optional: presence, comments and tracked changes, tree events.

File-level sync already covers uploads and downloads of whole files, the project tree, binary files and conflict handling for edits made while nobody is connected. Live mode replaces it only for the text of docs that are open in a Texpile window and in a browser at the same time. Everything else stays with file sync, including new, renamed, moved and deleted entities (live mode only has to react to the tree events below so the two stay consistent).

## Protocol facts

Every frame is socket.io 0.9. An emitted event carries an ack. `RealtimeConnection.emit` resolves with the ack arguments after the error slot.

### joinDoc

```
emit('joinDoc', docId, fromVersion, { encodeRanges: true })
ack -> [lines, version, ops, ranges, type, { canSkipLeaveDoc: true }]
```

Verified output for a new project:

```json
{"linesHead":["\\documentclass{article}","\\usepackage{graphicx} % Required for inserting images"],"version":0,"ops":[],"ranges":{},"type":"sharejs-text-ot","extra":{"canSkipLeaveDoc":true}}
```

- The options object is strict: only `age`, `supportsHistoryOT` and `encodeRanges` are accepted (`real-time/app/js/Router.js`, `joinDocSchema`).
- `type` is `sharejs-text-ot` for the text OT used below. A document of type `history-ot` is refused unless the client sends `supportsHistoryOT: true` and speaks a different op format (`textOperation`). Not tested here. The spike and this page cover `sharejs-text-ot` only.
- `fromVersion` of `-1` returns the full text and no ops.
- `leaveDoc` is a no-op. Applied ops are broadcast to the whole project and a client filters by `doc`.

### applyOtUpdate

```
emit('applyOtUpdate', docId, update)
```

```json
{
  "doc": "6b0e...",
  "op": [{ "i": "Hello ", "p": 0 }],
  "v": 0,
  "hash": "54d9cf7df3bc3a5ca45e9b785b727481a1e70a74",
  "meta": { "tc": "bfc012fe6d3fe91574" },
  "lastV": 0,
  "dupIfSource": ["P.old-public-id"]
}
```

The schema is strict (`Router.js`, `applyOtUpdateSchema`). Any other key disconnects the client.

| Field | Meaning |
| --- | --- |
| `doc` | Optional. Must equal the `docId` argument. |
| `v` | Required integer. The doc version the op was written against. |
| `op` | Non-empty array of components. |
| `hash` | Optional SHA-1 check, see below. |
| `meta.tc` | Optional, 18 hex characters. Marks the update as a tracked change. |
| `dupIfSource` | Optional list of earlier socket ids. See reconnect. |
| `lastV` | Accepted by the schema. Nothing in the services read it. |

Op components:

| Component | Shape |
| --- | --- |
| insert | `{ "i": string, "p": number }` |
| delete | `{ "d": string, "p": number }` (the deleted text, which must match the doc) |
| comment | `{ "c": string, "p": number, "t": threadId }` (`c` is the commented text) |

`p` is a UTF-16 code unit offset, which is also the unit of `Y.Text` indexes and of JavaScript strings. The components of one op apply in sequence. The position of each one counts the text after the components before it. An optional `u: true` exists on each component.

### Version, ack and echo

The server does the transform. It keeps the doc at version `V` (the number of ops applied). A client op written against `v <= V` is transformed against ops `v..V-1` and applied at version `V` (`document-updater/app/js/sharejs/server/model.js`). Verified: two clients sent an insert at position 0 at `v=2` at the same time.

```
[A] otUpdateApplied {"v":2,"doc":"..."}                                   own echo, no op
[B] otUpdateApplied {"doc":"...","op":[{"i":"AAA","p":0}],"v":2,"meta":{"source":"P.EP4L...","user_id":"6b0e...","ts":1796108269132},"hash":"c40d..."}
[A] otUpdateApplied {"doc":"...","op":[{"i":"BBB","p":0}],"v":3,"meta":{...},"hash":"ccd1..."}
[B] otUpdateApplied {"v":3,"doc":"..."}
```

Both texts became `BBBAAA...` and matched the download. Facts:

- The ack of `applyOtUpdate` is `[]` after the null error. It means the update is queued in Redis, not applied. It arrived in 1 to 5 ms locally.
- The real result is the echo `otUpdateApplied` with `{ v, doc }` and no `op`. `v` is the version the server applied the op at (after its transform), so the doc is at `v + 1` afterward.
- A remote update has `op`, the `v` it applied at, and `meta.source` (the sender's socket public id), `meta.user_id`, `meta.ts`. It also carries the sender's `hash` and `meta.tc` when sent. The sender never gets its own op back, only the bare echo. The echo is the way to tell the two apart: an update without `op` is the ack.
- The ops from other clients are already transformed against everything the server applied before them, but not against the ops this client has in flight. The client has to transform them (below). Ties at the same position: the server transforms the late op as `left`, so the op that arrived later ends up before the earlier one (`BBB` before `AAA`).
- A late op is transformed on the server only if it is at most 80 versions behind (`MAX_AGE_OF_OP` in `ShareJsUpdateManager.js`). Beyond that the server answers `Op too old`. A version in the future gives `Op at future version`.
- With `dupIfSource` listing a socket id that already submitted an op in the gap, the server answers `Op already submitted`. It then sends the update back to the sender only, flagged as a duplicate, so the client can treat it as the ack.

### Hash check

`hash` is `sha1("blob " + text.length + "\0" + text)` over the whole doc text after the op, as hex (`ShareJsUpdateManager._computeHash`). The length is the JavaScript string length (UTF-16 units) while the bytes hashed are UTF-8. The check runs only when `update.v` equals the server's version at that moment, that is when nothing had to be transformed. Otherwise it is skipped (verified for a stale op).

A mismatch is expensive. Verified with two connections on one doc:

```
[C2] otUpdateApplied {"op":[{"i":"bad","p":0}],"v":0,...,"hash":"0000..."}   broadcast to others first
[C1] otUpdateError ["Invalid hash", {"project_id":"...","doc_id":"...","error":"Invalid hash",...}]
[C1] closed
[C2] otUpdateError ["Invalid hash", ...]
[C2] closed
```

The check runs after the op was applied and broadcast. The server doc stays unchanged (the download did not start with `bad`). Every client that joined the doc, including the browsers, gets `otUpdateError` and is disconnected. The `hash` is optional. A Texpile client bug that sent a wrong hash would kick every collaborator, so the hash is a development tool and a debugging aid, not something to send on every op.

### otUpdateError

`otUpdateError(message, detail)` is emitted to every client that joined the doc, then the server disconnects the socket (`DocumentUpdaterController._processErrorFromDocumentUpdater`). Messages seen: `Invalid hash`, `Op too old`. From source: `Op at future version`, `Update takes doc over max doc size`, `Delete component does not match` (a `d` string that differs from the doc text), `update is too large`.

Because the whole doc room is dropped, one client's error ends the session of every editor. Recovery for the Texpile host:

1. Discard the socket and every in-memory OT state of the doc (inflight and pending ops).
2. Open a new connection (`RealtimeConnection.open`) and `joinDoc(docId, -1)`.
3. Compare the returned text with the local `Y.Text`. If they match, resume. If they differ, merge (see offline edits). Never overwrite.

A rejected `applyOtUpdate` (validation, permission) also disconnects: the schema failure disconnects at once and a permission failure after 100 ms.

### Text encoding

- `joinDoc` lines are UTF-8 bytes read as Latin-1 (`unescape(encodeURIComponent(text))`). Decode with `Buffer.from(line, 'latin1').toString('utf8')`. With `encodeRanges: true` the strings in `ranges` (`c` and `i` and `d`) are encoded the same way. Verified: the raw tail `ZÃ©ä¸­` decodes to `Zé中`.
- Ops in `applyOtUpdate`, in `otUpdateApplied` and in the catch-up `ops` of `joinDoc` are plain JSON strings with no Latin-1 trick. Verified for `é` and `中`: the server stores them and the download matches.
- The doc is split on `\r\n`, `\n` and `\r` when it is stored (`ShareJsUpdateManager.applyUpdate`) and joined with `\n`. Text with `\r` does not survive a round trip. Texpile should normalize line endings of synced docs to `\n`.
- Characters outside the BMP are corrupted. `_sanitizeUpdate` in `document-updater/app/js/UpdateManager.js` replaces every UTF-16 surrogate unit of an insert with U+FFFD, and its regular expression has no `u` flag, so a valid pair also becomes two replacement characters. Verified:

```
[A] applyOtUpdate [{"i":"😀","p":227}]
[B] otUpdateApplied ... "op":[{"i":"��","p":227}]
```

  The same happened for `𝕏`. A lone `\uD835` became one `�`. The length in code units stays the same, so later positions stay valid, but the text is wrong. With a `hash` the update ends in `Invalid hash` and a disconnect (observed in an earlier run). An emoji that was already in the doc (for example from an upload) is read correctly through `joinDoc` and can be edited around. Texpile cannot insert one through OT. Options: keep such an edit local and mark the doc as diverged, or replace the characters with a TeX escape that the user chooses. This needs a product decision.
- `NUL` characters in an update are rejected (`NullBytesInOpError`).

### Limits

- Max doc size is 2 MB of UTF-16 units (`max_doc_length`, default 2 * 1024 * 1024). An update that takes the doc over it fails with `Update takes doc over max doc size`.
- The serialized update is limited to 7 MB plus 64 KB (`maxUpdateSize`, real-time settings). An oversized update is acked, then `otUpdateError: update is too large` and a disconnect.
- There is no rate limit on ops in the real-time service source that was read. Verified 85 single-character updates in a row with no throttling (about 30 ms each, one at a time). A Texpile client should still batch keystrokes (one update per 100 to 300 ms) because every op is one history entry and one broadcast.

### Catch-up and reconnect

`joinDoc(docId, fromVersion)` with `fromVersion >= 0` returns the current text and version and also `ops`: the ops from `fromVersion` to the current version, each in the broadcast shape (`doc`, `op`, `v`, `meta`, optional `hash`).

```
fromVersion=11 -> version=14 ops=[{"op":[{"i":"��","p":229}],"v":11,...},{"op":[{"i":"!","p":231}],"v":12,...},{"op":[{"i":"�","p":232}],"v":13,...}]
fromVersion=14 -> version=14 ops=[]
fromVersion=0  -> version=14 ops=[ ...all 14 ops ]
```

After 85 more ops a rejoin from the old version returned all 85 ops. Redis keeps the last 100 ops of a doc for one hour (`DOC_OPS_MAX_LENGTH`, `DOC_OPS_TTL` in `RedisManager.js`). Asking for an older version fails the `joinDoc` ack (`doc updater could not load requested ops`). That case was not reproduced here because it needs more than 100 ops or an hour. The fallback is `joinDoc(docId, -1)` and a merge.

Texpile must not apply the returned `ops` to a text that already contains them. A client that reconnects with an inflight op can recognize its own op in the catch-up list by `meta.source` of its previous socket id (the public id is `client.publicId`, shown as `meta.source` in updates the others receive and also on the catch-up list). That is the reason for `dupIfSource` when it resends.

The simplest safe rule: on reconnect, always `joinDoc(docId, -1)` and run the three-way merge below. Use `fromVersion` as an optimization once the simple path works.

### Comments and tracked changes

Verified with the owner account:

```json
{"doc":"...","op":[{"i":"TRACKED","p":233}],"v":14,"meta":{"tc":"bfc012fe6d3fe91574"}}
{"doc":"...","op":[{"c":"TRACKED","p":233,"t":"8640f6779aea02be56e865dd"}],"v":15}
```

`joinDoc` then returns:

```json
{"changes":[{"id":"bfc012fe6d3fe91574000001","op":{"i":"TRACKED","p":233},"metadata":{"user_id":"...","ts":"2026-12-01T06:58:28.389Z"}}],
 "comments":[{"id":"8640f6779aea02be56e865dd","op":{"c":"TRACKED","p":233,"t":"8640f6779aea02be56e865dd"},"metadata":{"user_id":"...","ts":"..."}}]}
```

- Ranges are separate from the text. The text of a tracked insert is in the doc. A tracked delete keeps its text in `ranges.changes[].op.d` and the text is no longer in the lines.
- With `meta.tc` on an update, the server records the insert or delete as a tracked change. The id is `meta.tc` plus a 6 digit counter (`libraries/ranges-tracker`, `generateIdSeed`). Choose a fresh random 9 byte hex seed for each tracked update.
- The thread behind a comment (`t`) and its messages live in the web service (`/project/:id/threads`), not in the socket. The comment op only anchors the range. Creating a full comment needs a thread HTTP call too. Not covered by the spike.
- Authorization (`real-time/app/js/WebsocketController.js`, `_assertClientCanApplyShareJsUpdate`): an update whose components are all `c` needs only view rights, so a read-only user can comment. An update with `meta.tc` needs review rights (`review`, `readAndWrite`, `owner`). Any other update needs `readAndWrite` or `owner`. A user of level `review` who sends an untracked edit is refused and disconnected. Not tested live because the local setup has one user.
- A restricted user (read-only link sharing) gets an empty `comments` list.

For the bridge: ranges are positions into the text. Texpile can map them to `Y.RelativePosition` pairs to render marks. Writing a tracked change is the same as an edit with `meta.tc`. A first version can ignore ranges and show tracked text as ordinary text, which is accurate for inserts and wrong for tracked deletes (they are missing from the text, so nothing is shown).

### Comments and tracked changes in the bridge

Checked against the local Community Edition. It leaves out the web routes for threads, accepting changes and track changes (they sit in a proprietary module). The chat service behind it has the thread routes, so the web layer was stood in for with a small module in the dev container (`thread` routes over the chat service, `changes/accept` over the document updater, `track_changes`, each emitting its socket event). Route paths and event arguments below are the documented ones and were not seen on the hosted service.

- `GET /project/:id/threads` answers `{ [threadId]: { messages: [{ id, content, timestamp, user_id, edited_at?, user? }], resolved?, resolved_by_user_id?, resolved_by_user? } }`. A thread without a comment range in a doc has nowhere to show.
- Socket events: `new-comment (threadId, message)`, `edit-message (threadId, messageId, content)`, `delete-message (threadId, messageId)`, `resolve-thread (threadId, user)`, `reopen-thread (threadId)`, `delete-thread (threadId)`, `accept-changes (docId, changeIds)`, `toggle-track-changes (state)`. Texpile reads any of the thread events as "fetch the threads again".
- A new comment is the thread message (POST) and then an update with a `{c, p, t}` component. `t` is a fresh 24 hex id. The update needs no `meta.tc`.
- Ranges do not arrive with the update that makes them. A remote update with `meta.tc`, the echo of an own tracked update and an accept leave `otUpdateApplied` without the new range, so the link calls `joinDoc(version)` again and reads `ranges` from the reply (only when the reply is at the link's version).
- Accepting a change drops its range and sends no OT update, only `accept-changes`.
- Deleting text that is inside a tracked insert, untracked, removes the insert range. Deleting text of another author's insert while tracking makes a tracked delete of it, so a Reject must go out untracked.
- Rejecting a tracked delete: insert the words again untracked, then accept the delete's id, which drops the range left behind. Accepting a delete whose words are gone only drops the range.
- A delete range's `p` is the place in the text where the words were. A replace is an insert and a delete of one author at the same `p`, or the delete at the insert's end.
- `joinProject` has `project.trackChangesState` when the owner's features include `trackChanges`: `false`, `true`, or `{ [userId]: boolean }`. A reviewer's edits are always tracked.
- The tracked update is `{ doc, op, v, meta: { tc } }` with a fresh 9 byte hex `tc` each time.

Mapping in Texpile: the host writes the session's comment log. Comment threads become `open` and `reply` lines with the Overleaf thread id as the log id. A tracked insert is a suggestion with an empty `restore`, a tracked delete one with an empty quote, a replace one with both. The log id of a suggestion is the first change's id. Lines a guest adds (reply, edit, resolve, delete, a new thread, accept, reject) are done on Overleaf, and the log is then brought to what Overleaf says, so a refused call heals.

### Presence

```
emit('clientTracking.updatePosition', { row: 0, column: 3, doc_id: docId })
```

The schema is strict (`row`, `column`, `doc_id` only). The server adds identity and broadcasts to the project room. Verified output on the other connection:

```json
{"row":0,"column":3,"doc_id":"6b0e...","id":"P.GDXm2L9Iis5A-zn9AAAT","user_id":"6b0e...","email":"dev@example.com","name":"dev"}
```

- Event name `clientTracking.clientUpdated`. `id` is the sender's socket public id.
- `clientTracking.clientDisconnected` carries just that `id` when a socket leaves.
- `clientTracking.getConnectedUsers` (ack) returns the list after one second: each has `user_id`, `first_name`, `last_name`, `email`, `connected`, `client_id`, `client_age` and, when known, `cursorData` `{ row, column, doc_id }`.
- When someone calls `getConnectedUsers`, the server emits `clientTracking.refresh` to the room. Clients answer with a fresh `updatePosition`. Texpile must do the same or its cursor disappears from the browser list.
- A position is a cursor, not a selection. `row` is a zero-based line and `column` a UTF-16 offset in that line. Convert to a `Y.Text` index with the line starts of the doc and show it as a remote cursor with the user's name.

### Tree events

The project room also receives these events (`web/app/src/Features/Editor/EditorController.mjs`). Verified shapes:

| Event | Arguments |
| --- | --- |
| `reciveNewFolder` | `parentFolderId, { _id, name, docs, fileRefs, folders }, userId` |
| `reciveNewDoc` | `folderId, { _id, name }, source, userId` (`source` was `"upload"`) |
| `reciveNewFile` | `folderId, { _id, name, hash, ... }, source, linkedFileData, userId` |
| `reciveEntityRename` | `entityId, newName` |
| `reciveEntityMove` | `entityId, newFolderId` |
| `removeEntity` | `entityId, source` (`source` was `"editor"`) |
| `rootDocUpdated` | new root doc id |

The event names contain the spelling `recive`. A move into a folder arrives as `reciveEntityMove` with the folder id only, so keep a map from id to path. A replaced file arrives as `removeEntity` followed by `reciveNewFile`.

An upload over an existing doc keeps the doc id and arrives as an edit:

```json
{"doc":"...","op":[{"d":"extra","p":0},{"i":"overwritten","p":0}],"v":0,"meta":{"user_id":"...","type":"external","source":"upload","ts":1796108331667}}
```

Here `meta.source` is the string `upload`, not a socket id. A live client has to treat it like any remote op. File sync that uploads over an open live doc then reaches the live client as such an op, which is a reason to route the writes of an open doc through the live path.

## Bridge to Y.Text

Overleaf orders all edits on the server and gives one linear version. Yjs merges peers without a server. These meet at one peer: the host. Only the host has the Overleaf connection. Guests keep working over the existing peer sync and never see Overleaf. This keeps one OT client per project and one source of truth for the version.

```
Y.Text  <-- bridge (host only) -->  OT client  <-- websocket -->  Overleaf
```

State per doc in the bridge:

- `version`: the last server version applied, `V`.
- `inflight`: the op sent and not yet echoed, or none.
- `pending`: the composed ops made locally while an op is inflight, or none.
- `shadow`: the text that equals the server doc as far as the bridge knows. Local text equals `shadow` plus `inflight` plus `pending`.

Local to server. A `Y.Text` observer yields a delta (retain, insert, delete). Ignore deltas whose transaction origin is the bridge itself. Convert a delta to components by walking it with a running offset: insert becomes `{ i, p }`, delete becomes `{ d, p }` with the deleted text read from the previous text (Yjs gives the lengths only, so read the string from the shadow state before the transaction). If nothing is inflight, send it as `inflight` with `v = version`. Otherwise compose it into `pending` (concatenate components and transform positions as needed). Batch for 100 to 300 ms before sending.

Ack. On the echo without `op`, set `version = u.v + 1`, clear `inflight`, and send `pending` as the next inflight if any.

Server to local. On a remote `otUpdateApplied` with `op`:

1. Transform the remote op against `inflight`, then against `pending`, and transform `inflight` and `pending` against the remote op in turn, the standard client rule. Use `right` for the remote op and `left` for the local ones, matching the server (which transformed the late op as `left`). The spike has this for insert and delete without overlap. A full version must also handle a delete overlapping a delete and an insert inside a deleted range (the delete splits).
2. Apply the transformed remote op to the `Y.Text` in one transaction whose origin is the bridge, so the observer skips it. A remote insert is `text.insert(p, s)`. A remote delete is `text.delete(p, d.length)`.
3. Set `version = u.v + 1`.

Notes:

- A remote op from an `external` source (upload, history restore) arrives the same way.
- An Overleaf edit that lands inside a region a Texpile guest is editing is merged by Yjs and OT in different orders. Both sides agree on the final text only because the host serializes everything it forwards. Guest edits reach Overleaf only through the host's inflight queue. Never let a guest talk to Overleaf directly.
- Verify with a cheap check: after a quiet second, compare `shadow` with `GET /Project/:id/doc/:docId/download` or the `joinDoc` text. A mismatch means a bridge bug. Send `hash` only in test builds.
- Positions count UTF-16 units on both sides, so no index conversion is needed. The text must stay in the BMP (see encoding).
- Yjs history: a remote Overleaf edit applied to `Y.Text` becomes a Yjs item owned by the host. Undo in a guest window must not undo it. Use a tracked origin set in the undo manager so only each user's own edits are undone.

## Reconnect and offline edits

Never overwrite. The state to keep per doc is `base`, the last text known to equal the server (the `shadow`).

1. On any disconnect, stop sending and keep editing locally. The `Y.Text` stays the user's truth.
2. On reconnect, `joinDoc(docId, -1)` gives `server` text and `version`.
3. Three-way merge with `base`, `local` and `server`. The repo has the IntelliJ-style word merge in `lib/diff/` of Texpile. Use it, produce a merged text, and apply the difference to the `Y.Text` as a minimal edit so the cursors survive.
4. Send the difference between `server` and the merged text as one op at `v = version`, with no hash. Set `base` to the merged text after the echo.
5. If the merge has conflicts (the same words changed on both sides) use the File Cache Conflict dialog that the file layer already has. Do not auto-resolve.
6. If the op was inflight when the socket dropped, its fate is unknown. After the full `joinDoc`, the merge handles both cases: if the op landed, `server` contains it and `base` plus the op equals `server`. If not, the diff contains it. This removes the need for `dupIfSource`.

The same path serves a Texpile window that was closed. File sync covers that case when no live connection exists, so the merge code is shared between the two.

## Risks

- The protocol is private. Overleaf can rename events, change the op shape (the `history-ot` doc type is the sign of a second format) or tighten the schema. The schema is strict, so an unknown field disconnects. Pin the behavior in a test against a local Community Edition and run it in CI.
- Overleaf's terms of service for its hosted service may restrict automated access. Read them before pointing the feature at overleaf.com. Self-hosted servers are the safe target. Cookie sessions are the user's own credential and must stay on the user's machine.
- One bad op kicks everyone. Invalid hash, stale op, bad delete text and a too large update all disconnect every client in the doc, browsers included. A bug in the bridge becomes a visible interruption for the Overleaf users. Test heavily and avoid sending a hash by default.
- Emoji and other characters above U+FFFF cannot be inserted. They need a policy.
- `\r` is turned into `\n` by the server on save.
- A doc over 2 MB cannot be edited.
- The Overleaf source is AGPL. Read it for the protocol and write the client from scratch. Do not copy its code.

## Work items

| Item | Size |
| --- | --- |
| Doc OT client: `joinDoc`, `applyOtUpdate`, echo, version, inflight and pending queues | M |
| Full text transform (insert, delete, split delete, composition of pending ops) with property tests | M |
| `Y.Text` delta to components and back, origin tagging, UTF-16 safety | M |
| Host only wiring: one connection per project, one bridge per open doc, guests untouched | M |
| Error and reconnect path: `otUpdateError`, full rejoin, three-way merge with `lib/diff` | L |
| Policy and guard for characters above U+FFFF and `\r` | S |
| Interaction with file sync: route writes of open docs through the bridge, apply `external` ops | M |
| Tree events: update the local project tree from `recive*` and `removeEntity` | S to M |
| Presence: receive cursors, send our cursor, answer `clientTracking.refresh`, draw remote carets | M |
| Comments and tracked changes: render ranges, send tracked edits, comment threads over HTTP | L |
| Integration test against the local Community Edition (two connections, a browser) | M |

A first usable milestone is the first four items plus the error path: edits flow both ways for plain text, and any failure falls back to a full rejoin and merge.

## Spike results

`.scratch/live-spike.ts` ran against the local server (`npx tsx .scratch/live-spike.ts`). It creates a project, opens two connections as the same user and exercises the points above. In short:

- Insert and delete from one connection, each acked with `[]`, echoed as `{v, doc}` to the sender and as a full update to the other. Download matched both clients.
- Concurrent inserts at position 0 at the same version converged to `BBBAAA` (the late op first). A concurrent insert at the end against a delete converged. A stale op at `v=6` while the doc was at 7 was transformed by the server.
- `é` and `中` worked. `😀` and `𝕏` became `��` and a lone surrogate became `�`.
- Rejoin with `fromVersion` returned the missed ops. A client 85 versions behind caused `Op too old` for every client in the doc.
- A tracked insert and a comment showed in `ranges` on the next `joinDoc`.
- `clientTracking.clientUpdated` and the tree events arrived with the shapes above.
