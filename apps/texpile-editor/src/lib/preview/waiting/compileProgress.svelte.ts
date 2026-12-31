// where the compile is, for the wait before the first pages: each step as it starts and what TeX names as it goes
import { addCompileNotes, lastPageShipped } from './compileNotes';

export type CompileStep = 'download' | 'engine' | 'typeset' | 'bibliography' | 'install' | 'draw';
/** `file` is the package file an install step fetches, `at` when the step started (performance.now) */
export type StartedStep = { step: CompileStep; pass: number; at: number; file?: string };

/** what a compile tells as it goes; `received` is the share of the download that has arrived, 0 to 1, `installing` the
 *  package on its way in */
export type CompileNews = { step?: CompileStep; pass?: number; notes?: string[]; received?: number; installing?: string };

const NOTES_SHOWN = 5;

export class CompileProgress {
	/** the steps started so far, the last one running; empty outside a compile */
	started = $state.raw<StartedStep[]>([]);
	notes = $state.raw<string[]>([]);
	/** the last page the running step shipped, 0 before its first */
	page = $state(0);
	/** the share of the running download that has arrived, 0 to 1 */
	received = $state(0);
	/** ms since the compile began */
	elapsed = $state(0);
	private unlisten: (() => void) | undefined;
	private clock: ReturnType<typeof setInterval> | undefined;
	private began = 0;

	/** `listen` subscribes to a compile that runs in another process */
	constructor(private listen?: (tell: (news: CompileNews) => void) => (() => void) | undefined) {}

	begin(first: CompileStep = 'engine'): void {
		this.began = performance.now();
		this.started = [{ step: first, pass: 1, at: this.began }];
		this.notes = [];
		this.page = this.received = 0;
		this.elapsed = 0;
		clearInterval(this.clock);
		this.clock = setInterval(() => (this.elapsed = performance.now() - this.began), 100);
		this.unlisten ??= this.listen?.((news) => this.tell(news));
	}

	tell({ step, pass = 1, notes, received, installing }: CompileNews): void {
		if (!this.started.length) return;
		// a later pass starts its own engine, which is part of typesetting again
		if (step) this.start(step === 'engine' && pass > 1 ? 'typeset' : step, pass);
		if (installing) this.installing(installing);
		if (notes) {
			this.notes = addCompileNotes(this.notes, notes, NOTES_SHOWN);
			this.page = lastPageShipped(notes) ?? this.page;
		}
		if (received !== undefined) this.received = received;
	}

	drawing(): void {
		this.start('draw', 1);
	}

	/** Texpile's TeX Live fetches a package file the document lacks; the compile starts over after it */
	installing(file: string): void {
		this.add({ step: 'install', pass: 1, at: performance.now(), file });
	}

	end(): void {
		this.started = [];
		clearInterval(this.clock);
		this.unlisten?.();
		this.unlisten = undefined;
	}

	private start(step: CompileStep, pass: number): void {
		const last = this.started.at(-1);
		// the passes after the second read as the one line they already have
		if (last?.step === step && (last.pass === pass || last.pass > 1)) return;
		this.add({ step, pass, at: performance.now() });
	}

	private add(next: StartedStep): void {
		this.started = [...this.started, next];
		this.page = 0;
		this.elapsed = next.at - this.began;
	}
}
