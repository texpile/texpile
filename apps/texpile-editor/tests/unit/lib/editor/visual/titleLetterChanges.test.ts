// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { markTitleChanges } from '$lib/editor/visual/titleLetterChanges';

function face(html: string): HTMLElement {
	const el = document.createElement('div');
	el.innerHTML = html;
	return el;
}

it('marks only the letters a suggestion changed in a title field', () => {
	const now = face('<b>Mateo Esinosa</b> Zarlenga<br>Uy of Oxford');
	markTitleChanges(now, face('<b>Mateo Espinosa</b> Zarlenga<br>University of Oxford'));
	expect(now.innerHTML).toBe(
		'<b>Mateo Es<del class="title-letters-removed">p</del>inosa</b> Zarlenga<br>U<del class="title-letters-removed">niversit</del>y of Oxford'
	);
	const added = face('Representationsaaa');
	markTitleChanges(added, face('Representations'));
	expect(added.innerHTML).toBe('Representations<ins class="title-letters-added">aaa</ins>');
});
