// the scratch pad's text in this window. Main holds the pad: this window's edits go there one batch at a time, and
// other windows' edits arrive as edits, moved past the ones still on their way, so every window ends on the same text
import { untrack } from 'svelte';
import { applyEdit, editBetween, editsPast, type ScratchPadEdit } from './scratchPadEdits';

type ScratchPadBridge = {
	read(): Promise<{ text: string; version: number }>;
	edit(base: number, edits: ScratchPadEdit[]): Promise<number | null>;
	onChanged(cb: (edits: ScratchPadEdit[], version: number) => void): () => void;
};

function bridge(): ScratchPadBridge | undefined {
	return (globalThis.window as unknown as { texpileScratchPad?: ScratchPadBridge } | undefined)?.texpileScratchPad;
}

class ScratchPadText {
	text = $state('');
	readonly available = !!bridge();
	private box: HTMLTextAreaElement | null = null;
	/** main's text at `version` */
	private shared = '';
	private version = -1;
	private sent: ScratchPadEdit[] = [];
	private waiting: ScratchPadEdit[] = [];

	constructor() {
		const b = bridge();
		if (!b) return;
		b.onChanged((edits, version) => this.receive(edits, version));
		void b.read().then(({ text, version }) => {
			if (this.version >= 0) return;
			this.shared = text;
			this.version = version;
			this.show(text);
		});
	}

	/** the textarea, which takes changes in place so its caret and undo stay. Untracked: it runs once per textarea */
	attach = (box: HTMLTextAreaElement) => {
		this.box = box;
		box.setRangeText(
			untrack(() => this.text),
			0,
			box.value.length,
			'end'
		);
		return () => {
			if (this.box === box) this.box = null;
		};
	};

	typed(next: string): void {
		const edit = editBetween(this.text, next);
		this.text = next;
		if (!edit) return;
		this.waiting.push(edit);
		this.send();
	}

	private send(): void {
		const b = bridge();
		if (!b || this.sent.length || !this.waiting.length || this.version < 0) return;
		this.sent = this.waiting;
		this.waiting = [];
		void b.edit(this.version, this.sent).then((version) => {
			if (version === null) {
				// behind: the edits that put it behind have arrived and moved these, so they go again
				this.waiting = [...this.sent, ...this.waiting];
			} else {
				this.shared = this.sent.reduce(applyEdit, this.shared);
				this.version = version;
			}
			this.sent = [];
			this.send();
			this.settle();
		});
	}

	private receive(edits: ScratchPadEdit[], version: number): void {
		let text = this.text;
		for (const edit of edits) {
			this.shared = applyEdit(this.shared, edit);
			const [sent, afterSent] = editsPast(this.sent, edit, true);
			const [waiting, mine] = editsPast(this.waiting, afterSent, true);
			this.sent = sent;
			this.waiting = waiting;
			text = applyEdit(text, mine);
		}
		this.version = version;
		this.show(text);
		this.settle();
	}

	/** with nothing on its way, this window shows main's text exactly */
	private settle(): void {
		if (!this.sent.length && !this.waiting.length && this.text !== this.shared) this.show(this.shared);
	}

	private show(next: string): void {
		this.text = next;
		const at = this.box && editBetween(this.box.value, next);
		if (at) this.box?.setRangeText(at.insert, at.from, at.to, 'preserve');
	}
}

export const scratchPadText = new ScratchPadText();
