// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { parsedPackages } from '$lib/languages/latex/intellisense/packages/loadedPackages';
import { BASE_PACKAGE_TABLE, packageTableOf } from '$lib/languages/latex/parser/signatures/packageTable';
import { documentTable } from '$lib/languages/latex/visual/core/title/documentTable.svelte';
import { latexFace } from '$lib/languages/latex/visual/core/walk/drawUnits';

afterEach(() => {
	documentTable.current = BASE_PACKAGE_TABLE;
});

it('draws an IEEE author block as its authors in place of its source', async () => {
	documentTable.current = packageTableOf(await parsedPackages('\\documentclass{IEEEtran}'));
	const source =
		'\\author{\\IEEEauthorblockN{Ada Lovelace}\n\\IEEEauthorblockA{\\textit{Analytical Engines}\\\\London}\n\\and\n\\IEEEauthorblockN{Alan Turing}\n\\IEEEauthorblockA{Bletchley}}';
	const authors = [...(latexFace(source, true)?.dom.querySelectorAll('.ieee-author') ?? [])];
	expect(authors.map((author) => [...author.children].map((line) => line.textContent))).toEqual([
		['Ada Lovelace', 'Analytical Engines', 'London'],
		['Alan Turing', 'Bletchley']
	]);
});
