import type { ControlPayload } from './protocol';

export type ControlPort = { send(p: ControlPayload): void; subscribe(h: (p: ControlPayload) => void): () => void };

/** fire-and-forget asks the host answers on its own, and the control frames it sends back */
export class GuestControlRequests {
	readonly handlers = new Set<(p: ControlPayload) => void>();

	constructor(private readonly send: (p: ControlPayload) => void) {}

	compile = () => this.send({ kind: 'compile-request' });
	compileStop = () => this.send({ kind: 'compile-stop' });
	typstScroll = (file: string, line: number, character: number) => this.send({ kind: 'typst-scroll', file, line, character });
	fileOp = (op: 'rename' | 'delete', from: string, to?: string) => this.send({ kind: 'file-op', op, from, to });

	/** sends are dropped when there is no session, because a late completion is not worth delivering */
	port(): ControlPort {
		return {
			send: this.send,
			subscribe: (h) => {
				this.handlers.add(h);
				return () => this.handlers.delete(h);
			}
		};
	}
}
