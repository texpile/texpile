import type { MatchJobs, MatchKind, MatchReply } from './matchMessages';

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (answer: never) => void; reject: (error: Error) => void }>();

function started(): Worker {
	if (worker) return worker;
	worker = new Worker(new URL('./pdfMatch.worker.ts', import.meta.url), { type: 'module' });
	worker.onmessage = (event: MessageEvent<MatchReply>) => {
		const { id, answer, error } = event.data;
		const job = waiting.get(id);
		waiting.delete(id);
		if (error) job?.reject(new Error(error));
		else job?.resolve(answer as never);
	};
	worker.onerror = (event) => {
		for (const job of waiting.values()) job.reject(new Error(event.message || 'The PDF match worker stopped'));
		waiting.clear();
		worker?.terminate();
		worker = null;
	};
	return worker;
}

export function askMatcher<K extends MatchKind>(kind: K, ask: MatchJobs[K]['ask']): Promise<MatchJobs[K]['answer']> {
	return new Promise((resolve, reject) => {
		const id = nextId++;
		waiting.set(id, { resolve, reject });
		started().postMessage({ id, kind, ask });
	});
}
