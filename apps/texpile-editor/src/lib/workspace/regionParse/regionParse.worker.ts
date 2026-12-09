// the stretches a suggestions build reads, parsed off the main thread; the documents cross as JSON
import { parseLatexRegion } from '../latexRoundtrip';
import type { PackageTable } from '$lib/languages/latex/parser/signatures/packageTable';

type RegionsRequest = { id: number; sources: string[]; scan: string; table?: PackageTable };

self.onmessage = (event: MessageEvent<RegionsRequest>) => {
	const { id, sources, scan, table } = event.data;
	function post(m: unknown) {
		(self as unknown as { postMessage: (m: unknown) => void }).postMessage(m);
	}
	try {
		const parsed = sources.map((s) => {
			const p = parseLatexRegion(s, scan, table);
			return { docJSON: p.doc.toJSON(), map: p.map };
		});
		post({ id, parsed });
	} catch (err) {
		post({ id, error: err instanceof Error ? err.message : String(err) });
	}
};
