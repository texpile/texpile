// Refine: the selected text rewritten by the reader's own agent, landing as a suggestion by that agent
import { box } from '$lib/runes/box.svelte';
import { settings } from '$lib/settings';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { buildAnchor, dialectOfPath } from '$lib/comments/anchor';
import { resolveExactly } from '$lib/comments/anchorSearch';
import { projectIntelStore } from '$lib/stores/projectIntel';
import type { SourceEdit } from '$lib/workspace/suggestions/suggestionsController';
import { agentEditProblem, knownCiteKeys } from '../agentEditGuard';
import { contextAround, isHandoff, refinedText, refinePrompt } from './refinePrompt';
import { writePrompt, writtenText } from './writePrompt';
import type { RefineAction } from './refineActions';
import { agentName, agentOffered } from '../agent/aiAgent.svelte';
import { agentBridge } from '../agent/agentBridge';
import type { AiAgent } from '../agent/aiAgents';

export type RefinerDeps = {
	/** the selection as a span of the open file's text, or null when it cannot be mapped to one; `caret` takes an empty one */
	selection(caret?: boolean): { from: number; to: number } | null;
	activeText(): string;
	path(): string | null;
	/** false wherever no suggestion can be recorded: a guest, a single file, a hosted session */
	canSuggest(): boolean;
	suggestAs(by: string, edit: SourceEdit, note: string): Promise<string | null>;
	/** the suggestion made, shown as its card while suggesting and as a keep or discard bar while editing */
	present(id: string, by: string): void;
	/** the instruction goes to the Agent tab with the passage's lines */
	handOff(instruction: string, path: string, text: string, span: { from: number; to: number }): void;
};

export class SelectionRefiner {
	private running: string | null = null;

	constructor(private deps: RefinerDeps) {}

	get available(): boolean {
		return agentOffered() !== null && !!agentBridge() && this.deps.canSuggest();
	}

	/** Refine could run here but has no agent that can: none picked yet, or the picked one gone. Its entries open Preferences */
	get needsAgent(): boolean {
		return agentOffered() === null && !settings.current.aiOff && !!agentBridge() && this.deps.canSuggest();
	}

	get busy(): boolean {
		return this.running !== null;
	}

	async refine(action: RefineAction, by: AiAgent): Promise<void> {
		const bridge = agentBridge();
		if (!bridge || this.running) return;
		const agent = agentName(by);
		const span = this.deps.selection(action.write);
		if (!span) {
			toaster.info({ title: m.ai_refine_no_span(), duration: 5000 });
			return;
		}
		const text = this.deps.activeText();
		const file = this.deps.path();
		const dialect = dialectOfPath(file ?? '');
		const passage = text.slice(span.from, span.to);
		const anchor = buildAnchor(text, span.from, span.to);
		const around = contextAround(text, span.from, span.to, action.context);
		const { system, request } = action.write
			? writePrompt({ ask: action.ask, path: file ?? '', ...around })
			: refinePrompt({ ask: action.ask, path: file ?? '', passage, ...around, handoff: action.handoff && !!file });
		const id = crypto.randomUUID();
		this.running = id;
		const toast = toaster.create({
			type: 'loading',
			title: m.ai_refine_running({ agent }),
			duration: Infinity,
			action: { label: m.ai_refine_cancel(), onClick: () => bridge.cancel(id) }
		});
		try {
			const answer = await bridge.run(id, request, system);
			toaster.dismiss(toast);
			if (!answer.ok) {
				if (!answer.cancelled) toaster.error({ title: m.ai_refine_failed({ agent }), description: answer.error });
				return;
			}
			if (action.handoff && file && isHandoff(answer.text)) return void this.deps.handOff(action.label(), file, text, span);
			const replacement = action.write
				? writtenText(answer.text, text.slice(0, span.from), text.slice(span.to))
				: refinedText(answer.text, passage);
			if (replacement === passage) return void toaster.info({ title: m.ai_refine_unchanged({ agent }), duration: 5000 });
			const now = this.deps.activeText();
			// the reader may have typed on or switched files while the agent worked; its answer only fits the words it was given
			const at = this.deps.path() === file ? resolveExactly(now, anchor) : null;
			if (!at) return void toaster.info({ title: m.ai_refine_moved({ agent }), duration: 6000 });
			const problem = agentEditProblem(
				dialect,
				passage,
				replacement,
				knownCiteKeys(
					now,
					projectIntelStore.current.bibEntries.map((e) => e.key)
				)
			);
			if (problem) {
				const description =
					'invented' in problem
						? m.ai_refine_invented({ keys: problem.invented.join(', ') })
						: m.ai_refine_lost_label({ labels: problem.lost.join(', ') });
				return void toaster.error({ title: m.ai_refine_refused({ agent }), description });
			}
			const made = await this.deps.suggestAs(agent, { from: at.from, to: at.to, insert: replacement }, action.label());
			if (made) this.deps.present(made, agent);
			else toaster.error({ title: m.ai_refine_not_made() });
		} finally {
			toaster.dismiss(toast);
			this.running = null;
		}
	}
}

/** the open workspace's refiner, for the right-click menus; null while no folder is open */
export const refiner = box<SelectionRefiner | null>(null);
