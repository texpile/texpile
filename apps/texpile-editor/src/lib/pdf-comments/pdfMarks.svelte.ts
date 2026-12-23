// Where the open threads stand on the PDF on screen. A thread found on it stays there until the next PDF: what is typed
// into the source in the meantime moves nothing on a page already printed
import { resolveAnchor } from '$lib/comments/anchor';
import type { CommentThread } from '$lib/comments/log';
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import type { Range } from './match/places';
import { objectBox } from './objectBox';
import { wholeText } from './page/pageText';
import type { ThreadPlace } from './page/marksPainter';
import type { PdfCommentsHost } from './pdfCommentsHost.svelte';
import { askMatcher } from './worker/pdfMatchClient';

let nextDocument = 1;

export class PdfMarks {
	places = $state.raw<Map<string, ThreadPlace>>(new Map());
	private doc = nextDocument++;
	/** the worker has this document's text */
	private sent: Promise<boolean> | null = null;
	/** the text a thread was looked up from, so one that is not on the PDF is looked for again once it changes */
	private tried = new Map<string, string>();
	private round = 0;

	constructor(
		private readonly host: PdfCommentsHost,
		private readonly viewer: PDFViewerCore
	) {}

	newDocument(): void {
		this.forget();
		this.doc = nextDocument++;
		this.places = new Map();
	}

	destroy(): void {
		this.forget();
		this.doc = 0;
	}

	private forget(): void {
		if (this.sent) void askMatcher('forget', { doc: this.doc }).catch(() => {});
		this.sent = null;
		this.tried.clear();
		this.round++;
	}

	private send(): Promise<boolean> {
		this.sent ??= (async () => {
			const { doc } = this;
			const pdf = this.viewer.document;
			const pages = pdf && (await wholeText(pdf, () => this.doc !== doc).catch(() => null));
			if (!pages) return false;
			await askMatcher('document', { doc, pages });
			return this.doc === doc;
		})();
		return this.sent;
	}

	async follow(threads: CommentThread[]): Promise<void> {
		const round = ++this.round;
		const open = new Set(threads.map((t) => t.id));
		if ([...this.places.keys()].some((id) => !open.has(id))) this.places = new Map([...this.places].filter(([id]) => open.has(id)));
		const waiting = threads.filter((t) => !this.places.has(t.id));
		if (!waiting.length || !(await this.send())) return;
		for (const file of new Set(waiting.map((t) => t.file))) {
			const text = await this.host.readText(file);
			if (round !== this.round) return;
			if (text === null) continue;
			const ranges = waiting.flatMap((t) => {
				if (t.file !== file || this.tried.get(t.id) === text) return [];
				const at = resolveAnchor(text, t.anchor);
				return at ? [{ id: t.id, from: at.from, to: at.to }] : [];
			});
			if (!ranges.length) continue;
			const found = await this.locate(file, text, ranges);
			if (round !== this.round) return;
			for (const { id } of ranges) this.tried.set(id, text);
			if (found.size) this.places = new Map([...this.places, ...found]);
		}
	}

	/** where a range of the source prints on this PDF, or null */
	async placeOf(file: string, text: string, range: Range): Promise<ThreadPlace | null> {
		if (!(await this.send())) return null;
		return (await this.locate(file, text, [{ id: '', ...range }])).get('') ?? null;
	}

	/** a thread just written where `place` says */
	set(id: string, place: ThreadPlace): void {
		this.places = new Map([...this.places, [id, place]]);
	}

	private async locate(file: string, text: string, ranges: ({ id: string } & Range)[]): Promise<Map<string, ThreadPlace>> {
		const { doc } = this;
		const out = new Map<string, ThreadPlace>();
		const answers = await askMatcher('place', { doc, text, ranges }).catch(() => []);
		for (const { id, stretches, object } of answers) {
			if (stretches.length) out.set(id, { stretches });
			if (!object) continue;
			const box = await objectBox(this.host, this.viewer, file, text, object);
			if (box) out.set(id, { box });
		}
		return this.doc === doc ? out : new Map();
	}
}
