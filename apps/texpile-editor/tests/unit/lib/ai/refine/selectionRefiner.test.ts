// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { SelectionRefiner } from '$lib/ai/refine/selectionRefiner';
import { REFINE_ACTIONS, customRefineAction } from '$lib/ai/refine/refineActions';

it('puts no suggestion in a copy of the file the reader switched to while the agent worked', async () => {
	const paper = '\\section{Intro}\nWe show that the method works well on every dataset we tried.\nMore text follows here.\n';
	let open = '/p/main.tex';
	const made: string[] = [];
	(globalThis as { texpileAgent?: unknown }).texpileAgent = {
		run: async () => {
			open = '/p/main_v1.tex';
			return { ok: true, text: 'The method works on every dataset we tried.' };
		},
		cancel: () => {}
	};
	const refiner = new SelectionRefiner({
		selection: () => ({ from: paper.indexOf('We show'), to: paper.indexOf('\nMore') }),
		activeText: () => paper,
		path: () => open,
		canSuggest: () => true,
		suggestAs: async () => {
			made.push(open);
			return 'id';
		},
		present: () => {},
		handOff: () => {}
	});
	await refiner.refine(
		REFINE_ACTIONS.find((a) => a.id === 'shorten')!,
		'claude'
	);
	expect(made).toEqual([]);
});

it('leaves the menus while AI is off, and leads to Preferences until an agent is picked', async () => {
	const { updateSettings } = await import('$lib/settings');
	(globalThis as { texpileAgent?: unknown }).texpileAgent = { run: async () => ({ ok: true, text: '' }), cancel: () => {} };
	const refiner = new SelectionRefiner({
		selection: () => null,
		activeText: () => '',
		path: () => '/p/main.tex',
		canSuggest: () => true,
		suggestAs: async () => 'id',
		present: () => {},
		handOff: () => {}
	});
	updateSettings({ agent: '' });
	expect(refiner.needsAgent).toBe(true);
	updateSettings({ agent: 'custom', agentCommand: 'goose acp', aiOff: true });
	expect([refiner.needsAgent, refiner.available]).toEqual([false, false]);
	updateSettings({ aiOff: false });
	expect(refiner.available).toBe(true);
});

it('sends an instruction the agent answers with HANDOFF to the Agent tab instead of suggesting it', async () => {
	const paper = 'Intro.\nWe show that the method works.\nMore.\n';
	const from = paper.indexOf('We show');
	const to = paper.indexOf('\nMore');
	let system = '';
	(globalThis as { texpileAgent?: unknown }).texpileAgent = {
		run: async (_id: string, _request: string, sys: string) => {
			system = sys;
			return { ok: true, text: 'HANDOFF\n' };
		},
		cancel: () => {}
	};
	const handed: unknown[] = [];
	let suggested = false;
	const refiner = new SelectionRefiner({
		selection: () => ({ from, to }),
		activeText: () => paper,
		path: () => '/p/main.tex',
		canSuggest: () => true,
		suggestAs: async () => {
			suggested = true;
			return 'id';
		},
		present: () => {},
		handOff: (...args) => void handed.push(args)
	});
	await refiner.refine(customRefineAction('cite this in every section'), 'claude');
	expect(system).toContain('HANDOFF');
	expect(handed).toEqual([['cite this in every section', '/p/main.tex', paper, { from, to }]]);
	expect(suggested).toBe(false);
});
