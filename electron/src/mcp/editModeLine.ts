// Every tool reply ends with the window's edit mode, so an agent hears of a mode the user changes mid-conversation
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { stateOfWindow, type WindowState } from './windowState';

type WindowFor = (root?: string) => { win: { webContents: { id: number } } } | null;
type ToolReply = { content?: unknown[] };

export function editModeLine(state: Pick<WindowState, 'editMode' | 'fileEditsTracked'>): string {
	if (state.editMode === 'viewing')
		return 'Texpile edit mode: Viewing. Texpile does not block file edits, so edit no file unless the user confirms.';
	if (state.editMode === 'editing') return 'Texpile edit mode: Editing. File edits apply as written.';
	if (state.fileEditsTracked)
		return 'Texpile edit mode: Suggesting. Texpile records every file edit as a suggestion, so edit with your own file tools. suggest_edit is not needed.';
	return 'Texpile edit mode: Suggesting. This window records no suggestions, so a file edit applies directly. Ask the user before editing.';
}

function rootOf(args: unknown): string | undefined {
	const root = (args as { root?: unknown } | undefined)?.root;
	return typeof root === 'string' ? root : undefined;
}

export function withEditModeLine(server: McpServer, windowFor: WindowFor): void {
	const register = server.registerTool.bind(server) as (name: string, config: unknown, cb: unknown) => unknown;
	function registerWithLine(name: string, config: unknown, cb: (...args: unknown[]) => unknown) {
		return register(name, config, async (...args: unknown[]) => {
			const reply = (await cb(...args)) as ToolReply;
			const t = windowFor(rootOf(args[0]));
			const state = t && stateOfWindow(t.win.webContents.id);
			if (!state || !reply.content) return reply;
			return { ...reply, content: [...reply.content, { type: 'text', text: editModeLine(state) }] };
		});
	}
	server.registerTool = registerWithLine as unknown as typeof server.registerTool;
}
