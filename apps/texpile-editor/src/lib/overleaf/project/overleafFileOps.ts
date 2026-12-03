import { isSafeRel } from '$lib/collab/protocol';
import type { OverleafTree } from './overleafTree';
import { createFolder, deleteEntity, downloadFile, moveEntity, renameEntity, uploadEntity } from './overleafRoutes';

function split(rel: string): { dir: string; name: string } {
	const cut = rel.lastIndexOf('/');
	return cut === -1 ? { dir: '', name: rel } : { dir: rel.slice(0, cut), name: rel.slice(cut + 1) };
}

// what a guest asks of the host, done on Overleaf; the tree events that follow bring the result back
export class OverleafFileOps {
	private bytes = new Map<string, Promise<Uint8Array>>();

	constructor(
		private readonly projectId: string,
		private readonly tree: OverleafTree
	) {}

	fileBytes(rel: string): Promise<Uint8Array> | null {
		const entity = this.tree.byPath(rel);
		if (entity?.kind !== 'file') return null;
		let pending = this.bytes.get(entity.id);
		if (!pending) {
			pending = downloadFile(this.projectId, entity.id);
			pending.catch(() => this.bytes.delete(entity.id));
			this.bytes.set(entity.id, pending);
		}
		return pending;
	}

	async upload(rel: string, bytes: Uint8Array): Promise<{ kind: 'doc' | 'file'; id: string; folderId: string } | null> {
		if (!isSafeRel(rel)) return null;
		const { dir, name } = split(rel);
		const folderId = await this.ensureFolder(dir);
		return { ...(await uploadEntity(this.projectId, folderId, name, bytes)), folderId };
	}

	async remove(rel: string): Promise<void> {
		const entity = this.tree.byPath(rel);
		if (entity && entity.path !== '') await deleteEntity(this.projectId, entity.kind, entity.id);
	}

	async rename(from: string, to: string): Promise<void> {
		if (!isSafeRel(to)) return;
		const entity = this.tree.byPath(from);
		if (!entity || entity.path === '') return;
		const before = split(from);
		const after = split(to);
		if (before.dir !== after.dir) await moveEntity(this.projectId, entity.kind, entity.id, await this.ensureFolder(after.dir));
		if (before.name !== after.name) await renameEntity(this.projectId, entity.kind, entity.id, after.name);
	}

	/** the folder's id, made with its parents where they are missing */
	async ensureFolder(dir: string): Promise<string> {
		let parent = this.tree.byPath('')!.id;
		let path = '';
		for (const segment of dir ? dir.split('/') : []) {
			path = path ? `${path}/${segment}` : segment;
			const existing = this.tree.byPath(path);
			if (existing?.kind === 'folder') {
				parent = existing.id;
				continue;
			}
			const id = await createFolder(this.projectId, parent, segment);
			this.tree.addFolder(parent, { _id: id, name: segment, docs: [], fileRefs: [], folders: [] });
			parent = id;
		}
		return parent;
	}
}
