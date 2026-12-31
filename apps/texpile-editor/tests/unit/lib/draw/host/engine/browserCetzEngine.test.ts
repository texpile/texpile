import { expect, it } from 'vitest';
import { typstResultOf } from '$lib/draw/host/engine/browserCetzEngine';

it("gives an error its line only in the picture's own file, and leaves warnings out", () => {
	const at = { package: '', path: '/main.typ', range: '3:0-3:3', severity: 'error', message: 'unknown variable: foo' };
	const problems = [
		{ ...at, severity: 'warning', message: 'unknown font family' },
		at,
		{ ...at, package: '@preview/cetz:0.4.2', message: 'expected coordinate' },
		{ ...at, path: '/other.typ', message: 'unknown variable: bar' }
	];
	expect(typstResultOf({ svg: null, problems, ms: 1 }, 'main.typ')).toEqual({
		svg: null,
		errors: ['unknown variable: foo', 'expected coordinate', 'unknown variable: bar'],
		errorLines: [4, null, null],
		ms: 1
	});
});
