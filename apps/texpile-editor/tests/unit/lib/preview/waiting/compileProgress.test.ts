import { beforeEach, describe, expect, it } from 'vitest';
import { CompileProgress } from '$lib/preview/waiting/compileProgress.svelte';

let progress: CompileProgress;
const steps = (): string[] => progress.started.map((at) => `${at.step} ${at.file ?? at.pass}`);

beforeEach(() => {
	progress = new CompileProgress();
	progress.begin();
});

describe('CompileProgress', () => {
	it('lists the steps as they start, the passes after the first as one line', () => {
		progress.tell({ step: 'engine', pass: 1 });
		progress.tell({ step: 'typeset', pass: 1 });
		progress.tell({ step: 'bibliography', pass: 1 });
		progress.tell({ step: 'engine', pass: 2 });
		progress.tell({ step: 'typeset', pass: 2 });
		progress.tell({ step: 'engine', pass: 3 });
		expect(steps()).toEqual(['engine 1', 'typeset 1', 'bibliography 1', 'typeset 2']);
	});

	it('names the last page the running step shipped', () => {
		progress.tell({ step: 'typeset', pass: 1 });
		progress.tell({ notes: ['[1]', 'method.tex', '[2]'] });
		expect(progress.page).toBe(2);
		expect(progress.notes).toEqual(['[1]', 'method.tex', '[2]']);
		progress.tell({ step: 'bibliography', pass: 1 });
		expect(progress.page).toBe(0);
	});

	it('starts over from the engine after a package is installed', () => {
		progress.tell({ step: 'typeset', pass: 1 });
		progress.installing('siunitx.sty');
		progress.tell({ notes: ['tlmgr: package repository'] });
		progress.tell({ step: 'engine', pass: 1 });
		expect(steps()).toEqual(['engine 1', 'typeset 1', 'install siunitx.sty', 'engine 1']);
		expect(progress.notes).toEqual(['tlmgr: package repository']);
	});
});
