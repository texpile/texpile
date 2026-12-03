import { fileService } from '$lib/files/service/fileService';
import { recordFileStamp } from '$lib/files/service/fileStamp';
import { joinPath, relativeInside, type TreeEntry } from '$lib/workspace/fileSystem';

// a change the mirror made reaches its own listeners as an operation, and the watcher reports it again later
export const OWN_CHANGE_MS = 5000;

export type MirrorDiskDeps = {
	root: string;
	/** a move the remote made: tabs, caret, pending save and the text follow, as for a move in the tree */
	followMove(fromAbs: string, toAbs: string): void;
	refreshTree(): void;
};

/** the folder side of a mirror: what it changes on disk, through the file layer, and the changes it should not hear back */
export class MirrorDisk {
	private readonly own = new Map<string, number>();

	constructor(private readonly deps: MirrorDiskDeps) {}

	abs(rel: string): string {
		return joinPath(this.deps.root, rel);
	}

	/** the path's place in the folder, forward slashes, or null outside it */
	rel(path: string): string | null {
		const rel = relativeInside(this.deps.root, path);
		return rel === null ? null : rel.replace(/\\/g, '/');
	}

	/** a change at `rel` (or under it) is the mirror's own, or the app's that the mirror already sent */
	markOwn(...rels: string[]): void {
		const until = Date.now() + OWN_CHANGE_MS;
		for (const rel of rels) this.own.set(rel, until);
	}

	isOwn(rel: string): boolean {
		const now = Date.now();
		for (const [path, until] of this.own) {
			if (until < now) this.own.delete(path);
			else if (rel === path || rel.startsWith(path + '/')) return true;
		}
		return false;
	}

	exists(rel: string): Promise<boolean> {
		return fileService.exists(this.abs(rel));
	}

	async stat(rel: string): Promise<{ exists: boolean; size: number; isDirectory?: boolean }> {
		return fileService.stat(this.abs(rel));
	}

	readBytes(rel: string): Promise<Uint8Array> {
		return fileService.readBytes(this.abs(rel), this.deps.root);
	}

	async makeFolder(rel: string): Promise<void> {
		if (await this.exists(rel)) return;
		this.markOwn(rel);
		await fileService.create(this.abs(rel), 'dir');
	}

	async makeEmptyFile(rel: string): Promise<void> {
		if (await this.exists(rel)) return;
		this.markOwn(rel);
		await fileService.create(this.abs(rel), 'file', '');
	}

	async writeBytes(rel: string, bytes: Uint8Array): Promise<void> {
		this.markOwn(rel);
		const fresh = !(await this.exists(rel));
		await fileService.writeBinary(this.abs(rel), new Blob([bytes as BlobPart]));
		await recordFileStamp(this.abs(rel));
		if (fresh) this.deps.refreshTree();
	}

	async writeText(rel: string, text: string): Promise<void> {
		await fileService.writeText(this.abs(rel), text);
	}

	async copy(from: string, to: string): Promise<void> {
		await fileService.copy(this.abs(from), this.abs(to));
	}

	async move(from: string, to: string): Promise<void> {
		this.markOwn(from, to);
		await fileService.rename(this.abs(from), this.abs(to));
		this.deps.followMove(this.abs(from), this.abs(to));
	}

	/** to the recycle bin, so a delete made on the remote can be taken back */
	async trash(rel: string): Promise<void> {
		if (!(await this.exists(rel))) return;
		this.markOwn(rel);
		await fileService.trash(this.abs(rel), this.deps.root);
	}

	/** every path of the folder that `keep` lets through, with its kind */
	async scan(keep: (rel: string) => boolean): Promise<Map<string, 'file' | 'dir'>> {
		const found = new Map<string, 'file' | 'dir'>();
		const walk = (entries: TreeEntry[]) => {
			for (const entry of entries) {
				const rel = this.rel(entry.path);
				if (!rel || !keep(rel)) continue;
				found.set(rel, entry.type);
				if (entry.children) walk(entry.children);
			}
		};
		walk(await fileService.scanTree(this.deps.root));
		return found;
	}
}
