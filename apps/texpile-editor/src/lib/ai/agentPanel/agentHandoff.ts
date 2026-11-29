// a message from elsewhere in the window, such as Fix with agent or a Refine too big for Refine, sent in the Agent tab
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { agentSession, openAgentSession } from './agentSession.svelte';
import type { Attached } from './agentPanel.types';

const WAIT_MS = 60_000;

function ready(): Promise<boolean> {
	const until = Date.now() + WAIT_MS;
	return new Promise((answer) => {
		function look(): void {
			const s = agentSession.state;
			if (s === 'ready' || s === 'working') return answer(true);
			if ((s !== 'idle' && s !== 'starting') || Date.now() > until) return answer(false);
			setTimeout(look, 200);
		}
		look();
	});
}

/** `showAgent` brings the tab up, where a sign-in or a missing agent says what to do */
export async function sendToAgentTab(text: string, attached: Attached | null, showAgent: () => void): Promise<void> {
	const root = workspaceRoot.current;
	if (!root) return;
	showAgent();
	await openAgentSession(root);
	if (!(await ready())) return;
	await agentSession.send(text, attached);
}
