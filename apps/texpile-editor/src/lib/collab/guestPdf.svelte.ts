import type { SyncTexData } from '$lib/browserTex/syncTexData';

/** a PDF compiled in the browser: its SyncTeX data and the text files it was made from, by path */
export type CompiledHere = { syncTex: SyncTexData; texts: Readonly<Record<string, string>> };

/** the PDF a guest is shown: the host's, or one this guest compiled itself */
export class GuestPdf {
	// always a copy: pdf.js detaches the ArrayBuffer it renders, and a re-opened pane would get an emptied one
	shown = $state<ArrayBuffer | null>(null);
	/** null for the host's PDF, whose data the host has */
	compiledHere = $state.raw<(CompiledHere & { url: string }) | null>(null);
	/** a Typst preview that follows the typing, which a shared PDF does not replace */
	live = false;
	private master: Uint8Array | null = null;
	private asked: { rev: number; over: GuestPdf['compiledHere'] } | null = null;

	show = (bytes: Uint8Array, compiled: CompiledHere | null = null): void => {
		this.master = bytes.slice();
		this.setCompiled(
			compiled && { ...compiled, url: URL.createObjectURL(new Blob([this.master as BlobPart], { type: 'application/pdf' })) }
		);
		this.refresh();
	};

	/** the host's PDF was asked for; a compile that ends here before it arrives is newer */
	expectShared(rev: number): void {
		this.asked = { rev, over: this.compiledHere };
	}

	showShared(rev: number, bytes: Uint8Array): void {
		const late = this.asked?.rev === rev && this.asked.over !== this.compiledHere;
		if (!this.live && !late) this.show(bytes);
	}

	/** hand the viewer a fresh, intact copy (call before re-showing a PDF pane that was closed) */
	refresh = (): void => {
		if (this.master) this.shown = this.master.slice().buffer as ArrayBuffer;
	};

	clear(): void {
		this.live = false;
		this.asked = null;
		this.master = null;
		this.setCompiled(null);
		this.shown = null;
	}

	private setCompiled(next: GuestPdf['compiledHere']): void {
		if (this.compiledHere) URL.revokeObjectURL(this.compiledHere.url);
		this.compiledHere = next;
	}
}
