// Refine wiring: the reader's selection as a span of the open file, and the suggestion path it lands through
import { SelectionRefiner, refiner } from '$lib/ai/refine/selectionRefiner';
import { lookUpAgents } from '$lib/ai/agent/aiAgent.svelte';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { fileMode } from '$lib/workspace/fileMode.svelte';
import { sendToAgentTab } from '$lib/ai/agentPanel/agentHandoff';
import { selectedLines } from '$lib/ai/agentPanel/attach/attached';
import { refinePreview } from '$lib/ai/refine/refinePreview.svelte';
import { suggesting } from '$lib/comments/activeSuggestions.svelte';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { selectedSpan, type SpanDeps } from './selectedSpan';

type RefinerWiring = SpanDeps & { guest: () => boolean; showAgent: () => void };

export function wireRefiner(d: RefinerWiring): void {
	const ctl = d.comments.ctl;
	// until any are ticked in Preferences, Refine offers the agents installed
	lookUpAgents();
	const r = new SelectionRefiner({
		selection: (caret) => selectedSpan(d, caret),
		activeText: () => d.comments.activeText(),
		path: () => d.doc.path,
		// the same windows WorkspaceComments lets suggest
		canSuggest: () => !d.guest() && !collabHost.active && !fileMode.current && ctl.store.writable,
		suggestAs: (by, edit, note) => ctl.suggestions.suggestAs(by, edit, note),
		present: (id, by) => {
			const thread = ctl.threads.find((t) => t.id === id);
			if (!thread) return;
			if (suggesting.current) return ctl.open(thread);
			refinePreview.current = {
				id,
				by,
				keep: () => void ctl.suggestions.accept(thread),
				discard: async () => {
					if (!(await ctl.suggestions.reject(thread))) toaster.warning({ title: m.comments_suggest_reject_failed() });
				}
			};
		},
		handOff: (instruction, path, text, span) =>
			void sendToAgentTab(instruction, { path, lines: selectedLines(text, span.from, span.to) }, d.showAgent)
	});
	$effect(() => {
		refiner.current = r;
		return () => {
			if (refiner.current === r) refiner.current = null;
			refinePreview.current = null;
		};
	});
}
