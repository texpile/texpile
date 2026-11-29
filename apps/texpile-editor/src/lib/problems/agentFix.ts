// Fix with agent: the problem and its line go to the Agent tab as a message
import { sendToAgentTab } from '$lib/ai/agentPanel/agentHandoff';
import { agentUnavailable } from '$lib/ai/agentPanel/agentAvailability';
import { aiTurnedOff } from '$lib/ai/agent/aiAgent.svelte';
import { textNow } from '$lib/buffers/textNow';
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { relativeInside } from '$lib/workspace/fileSystem';
import { m } from '$lib/paraglide/messages';
import { lineText, linesOf } from './textLines';
import type { Problem } from './problemTypes';

/** AI turned off, or an agent that cannot run here */
export function agentFixOffered(): boolean {
	return !aiTurnedOff() && agentUnavailable() === null;
}

/** `showAgent` brings the tab up, where a sign-in or a missing agent says what to do */
export async function fixWithAgent(p: Problem, showAgent: () => void): Promise<void> {
	const root = workspaceRoot.current;
	if (!root || !p.file || !agentFixOffered()) return;
	const file = (relativeInside(root, p.file) ?? p.file).replace(/\\/g, '/');
	const text = p.line ? await textNow(p.file).catch(() => null) : null;
	const lines = text !== null && p.line ? { first: p.line, last: p.line, text: lineText(linesOf(text), p.line) } : null;
	const where = p.line ? `${file}:${p.line}` : file;
	await sendToAgentTab(m.problems_agent_prompt({ where, problem: p.message }), { path: p.file, lines }, showAgent);
}
