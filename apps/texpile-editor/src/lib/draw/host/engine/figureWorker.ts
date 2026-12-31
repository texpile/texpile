// a browser figure engine's worker: started for its first picture, and ended when a picture is stuck
// the first figure waits for the engine's files; a picture that runs on after that is stuck
const STUCK_MS = 120_000;

type Reply = { id: number } & ({ answer: unknown } | { failure: string });
type Waiting<A> = { request: A; resolve: (answer: unknown) => void; reject: (reason: Error) => void };

export class FigureWorker<Request extends object, R extends Reply> {
	private worker: Worker | null = null;
	private asked = 0;
	private readonly waiting = new Map<number, Waiting<Request>>();

	constructor(
		private readonly engine: string,
		private readonly start: () => Worker,
		/** a failure can leave the worker with an empty folder, and so does a stop */
		private readonly emptied: () => void,
		private readonly replied: (request: Request, reply: R) => void = () => {}
	) {}

	ask(request: Request): Promise<unknown> {
		this.worker ??= this.begin();
		const id = ++this.asked;
		const answer = new Promise<unknown>((resolve, reject) => this.waiting.set(id, { request, resolve, reject }));
		const timer = setTimeout(() => this.stop(`${this.engine} did not finish this picture within ${STUCK_MS / 1000} seconds.`), STUCK_MS);
		this.worker.postMessage({ id, ...request });
		return answer.finally(() => clearTimeout(timer));
	}

	stop(reason = 'The figure engine stopped.'): void {
		this.worker?.terminate();
		this.worker = null;
		this.emptied();
		for (const { reject } of this.waiting.values()) reject(new Error(reason));
		this.waiting.clear();
	}

	private begin(): Worker {
		const worker = this.start();
		worker.onmessage = (e: MessageEvent<R>) => {
			const reply = e.data;
			const asker = this.waiting.get(reply.id);
			this.waiting.delete(reply.id);
			if (asker) this.replied(asker.request, reply);
			if ('answer' in reply) return asker?.resolve(reply.answer);
			this.emptied();
			asker?.reject(new Error(reply.failure));
		};
		worker.onerror = (e) => this.stop(e.message);
		return worker;
	}
}
