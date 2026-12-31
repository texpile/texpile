import { fileService } from '$lib/files/service/fileService';
import { recordFileStamp } from '$lib/files/service/fileStamp';
import type { RecordedEntry } from './mirrorPlan';
import type { RemoteEntry } from './mirrorRemote';

const SAVE_DELAY_MS = 1000;
const BASE_DELAY_MS = 3000;

type StateFile = { entries?: Record<string, RecordedEntry> };

export function under(path: string, dir: string): boolean {
	return path === dir || path.startsWith(dir + '/');
}

/** what the folder and the remote last agreed on, kept in `.texpile/mirror/`: the entries, and each doc's text as the base of the next merge */
export class MirrorRecords {
	private entries = new Map<string, RecordedEntry>();
	private readonly bases = new Map<string, string>();
	private readonly baseTimers = new Map<string, ReturnType<typeof setTimeout>>();
	private saveTimer: ReturnType<typeof setTimeout> | null = null;
	private writes: Promise<unknown> = Promise.resolve();
	private closed = false;

	constructor(private readonly dir: string) {}

	async load(): Promise<void> {
		try {
			const state = JSON.parse(await fileService.readText(`${this.dir}/state.json`)) as StateFile;
			this.entries = new Map(Object.entries(state.entries ?? {}));
		} catch {
			this.entries = new Map();
		}
	}

	all(): Map<string, RecordedEntry> {
		return new Map(this.entries);
	}

	get(id: string): RecordedEntry | undefined {
		return this.entries.get(id);
	}

	record(entry: RemoteEntry): void {
		const was = this.entries.get(entry.id);
		if (was && was.path === entry.path && was.kind === entry.kind && was.hash === entry.hash) return;
		this.entries.set(entry.id, { path: entry.path, kind: entry.kind, ...(entry.hash ? { hash: entry.hash } : {}) });
		this.scheduleSave();
	}

	forget(id: string): void {
		if (this.entries.delete(id)) this.scheduleSave();
		this.dropBase(id);
	}

	/** every recorded path at or under `from` goes under `to` */
	move(from: string, to: string): void {
		for (const entry of this.entries.values()) if (under(entry.path, from)) entry.path = to + entry.path.slice(from.length);
		this.scheduleSave();
	}

	async baseOf(id: string): Promise<string | undefined> {
		if (this.bases.has(id)) return this.bases.get(id);
		try {
			return await fileService.readText(this.basePath(id));
		} catch {
			return undefined;
		}
	}

	baseNow(id: string): string | undefined {
		return this.bases.get(id);
	}

	setBase(id: string, text: string): void {
		if (this.closed) return;
		this.bases.set(id, text);
		if (this.baseTimers.has(id)) return;
		this.baseTimers.set(
			id,
			setTimeout(() => {
				this.baseTimers.delete(id);
				this.writeBase(id);
			}, BASE_DELAY_MS)
		);
	}

	private dropBase(id: string): void {
		clearTimeout(this.baseTimers.get(id));
		this.baseTimers.delete(id);
		this.bases.delete(id);
		this.writes = this.writes.then(() => fileService.remove(this.basePath(id))).catch(() => {});
	}

	/** writes what is waiting; resolves once it is on disk */
	async flush(): Promise<void> {
		for (const [id, timer] of this.baseTimers) {
			clearTimeout(timer);
			this.writeBase(id);
		}
		this.baseTimers.clear();
		if (this.saveTimer) {
			clearTimeout(this.saveTimer);
			this.saveTimer = null;
			this.writeState();
		}
		await this.writes;
	}

	/** nothing is written after this: the folder may be deleted */
	async close(): Promise<void> {
		this.closed = true;
		await this.flush();
	}

	private basePath(id: string): string {
		return `${this.dir}/bases/${id.replace(/[^\w-]/g, '_')}.txt`;
	}

	private writeBase(id: string): void {
		const text = this.bases.get(id);
		if (text !== undefined) this.write(this.basePath(id), text);
	}

	private scheduleSave(): void {
		if (this.saveTimer || this.closed) return;
		this.saveTimer = setTimeout(() => {
			this.saveTimer = null;
			this.writeState();
		}, SAVE_DELAY_MS);
	}

	private writeState(): void {
		this.write(`${this.dir}/state.json`, JSON.stringify({ entries: Object.fromEntries(this.entries) }));
	}

	private write(path: string, text: string): void {
		this.writes = this.writes
			.then(() => fileService.writeText(path, text))
			.then(() => recordFileStamp(path))
			.catch(() => {});
	}
}
