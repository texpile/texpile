// Asking a renderer for what main's state cache cannot answer, with a timeout because a renderer can be busy building
// a large document for a second or more
import type { BrowserWindow } from 'electron';

let nextId = 1;
const waiting = new Map<number, (data: unknown) => void>();

/** the renderer answering an earlier request; unknown ids are stale replies past their timeout */
export function deliverResponse(id: number, data: unknown): void {
	const resolve = waiting.get(id);
	if (!resolve) return;
	waiting.delete(id);
	resolve(data);
}

/**
 * Ask a renderer for something, resolving null if it does not answer in time. Null rather than a
 * rejection: "the editor was too busy to say" is a normal answer for a tool call, and an agent can
 * act on it (fall back to reading disk) far more usefully than on an error.
 */
export function askRenderer(win: BrowserWindow, kind: string, args?: Record<string, unknown>, timeoutMs = 2000): Promise<unknown> {
	const id = nextId++;
	return new Promise((resolve) => {
		const timer = setTimeout(() => {
			waiting.delete(id);
			resolve(null);
		}, timeoutMs);
		waiting.set(id, (data) => {
			clearTimeout(timer);
			resolve(data);
		});
		win.webContents.send('mcp:request', { id, kind, args: args ?? {} });
	});
}
