// LaTeX stretches parsed in a worker of their own, so a long paper's suggestions build leaves the window responsive
import { schema } from '$lib/languages/latex/schema/latexPMSchema';
import type { RegionParse, RegionParser, SourceMap } from '$lib/editor/visual/sourceSpans';
import { parseLatexRegion } from '../latexRoundtrip';
import { BASE_PACKAGE_TABLE, type PackageTable } from '$lib/languages/latex/parser/signatures/packageTable';
import { preambleFields } from '../preambleTitles';

type RegionsReply = { id: number; parsed?: { docJSON: Record<string, unknown>; map: SourceMap }[]; error?: string };

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (p: RegionsReply['parsed']) => void; reject: (e: Error) => void }>();

function regionWorker(): Worker {
	if (worker) return worker;
	worker = new Worker(new URL('./regionParse.worker.ts', import.meta.url), { type: 'module' });
	worker.onmessage = (event: MessageEvent<RegionsReply>) => {
		const w = waiting.get(event.data.id);
		waiting.delete(event.data.id);
		if (event.data.error !== undefined) w?.reject(new Error(event.data.error));
		else w?.resolve(event.data.parsed);
	};
	worker.onerror = (event) => {
		for (const w of waiting.values()) w.reject(new Error(event.message));
		waiting.clear();
		worker?.terminate();
		worker = null;
	};
	return worker;
}

function nextTask(): Promise<void> {
	return new Promise((go) => setTimeout(go));
}

/** each stretch as `parseLatexRegion` reads it; the documents are rebuilt one task each */
export async function parseRegionsInWorker(sources: string[], scan: string, table?: PackageTable): Promise<RegionParse[]> {
	const id = nextId++;
	const parsed = await new Promise<RegionsReply['parsed']>((resolve, reject) => {
		waiting.set(id, { resolve, reject });
		regionWorker().postMessage({ id, sources, scan, table });
	});
	const out: RegionParse[] = [];
	for (const p of parsed ?? []) {
		out.push({ doc: schema.nodeFromJSON(p.docJSON), map: p.map });
		await nextTask();
	}
	return out;
}

/** the file's LaTeX parser for stretches of it; `cloneable` is the table as the worker can take it */
export function latexRegionParser(scan: string, table: PackageTable | undefined, cloneable: () => PackageTable | undefined): RegionParser {
	return Object.assign((src: string) => parseLatexRegion(src, scan, table), {
		many: (sources: string[]) => parseRegionsInWorker(sources, scan, cloneable()),
		titles: (preamble: string) => preambleFields(preamble, table ?? BASE_PACKAGE_TABLE)
	});
}
