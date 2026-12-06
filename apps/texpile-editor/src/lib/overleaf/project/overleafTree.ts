import type { OverleafDoc, OverleafFileRef, OverleafFolder } from '../native/overleafTypes';

export type OverleafEntity =
	| { kind: 'doc'; id: string; path: string }
	| { kind: 'file'; id: string; path: string; hash?: string }
	| { kind: 'folder'; id: string; path: string };

type Slot =
	{ key: 'docs'; entity: OverleafDoc } | { key: 'fileRefs'; entity: OverleafFileRef } | { key: 'folders'; entity: OverleafFolder };

// the project's tree as the editor holds it, kept current from the project room's events
export class OverleafTree {
	root: OverleafFolder;

	constructor(rootFolder: OverleafFolder[]) {
		this.root = OverleafTree.rootOf(rootFolder);
	}

	/** the tree a fresh join sent, after a reconnect */
	reset(rootFolder: OverleafFolder[]): void {
		this.root = OverleafTree.rootOf(rootFolder);
	}

	private static rootOf(rootFolder: OverleafFolder[]): OverleafFolder {
		return rootFolder[0] ?? { _id: '', name: 'rootFolder', docs: [], fileRefs: [], folders: [] };
	}

	/** every doc, file and folder with its path, folders before what they hold */
	entities(): OverleafEntity[] {
		const out: OverleafEntity[] = [];
		function walk(folder: OverleafFolder, prefix: string) {
			for (const doc of folder.docs) out.push({ kind: 'doc', id: doc._id, path: prefix + doc.name });
			for (const file of folder.fileRefs) out.push({ kind: 'file', id: file._id, path: prefix + file.name, hash: file.hash });
			for (const sub of folder.folders) {
				out.push({ kind: 'folder', id: sub._id, path: prefix + sub.name });
				walk(sub, `${prefix}${sub.name}/`);
			}
		}
		walk(this.root, '');
		return out;
	}

	byPath(path: string): OverleafEntity | undefined {
		if (path === '') return { kind: 'folder', id: this.root._id, path: '' };
		return this.entities().find((entity) => entity.path === path);
	}

	byId(id: string): OverleafEntity | undefined {
		return this.entities().find((entity) => entity.id === id);
	}

	addDoc(folderId: string, doc: OverleafDoc): void {
		const folder = this.folder(folderId);
		if (folder && !folder.docs.some((d) => d._id === doc._id)) folder.docs.push({ _id: doc._id, name: doc.name });
	}

	addFile(folderId: string, file: OverleafFileRef): void {
		const folder = this.folder(folderId);
		if (folder && !folder.fileRefs.some((f) => f._id === file._id))
			folder.fileRefs.push({ _id: file._id, name: file.name, hash: file.hash });
	}

	addFolder(parentId: string, sub: OverleafFolder): void {
		const folder = this.folder(parentId);
		if (folder && !folder.folders.some((f) => f._id === sub._id))
			folder.folders.push({ _id: sub._id, name: sub.name, docs: [], fileRefs: [], folders: [] });
	}

	remove(id: string): void {
		this.take(id);
	}

	rename(id: string, name: string): void {
		const slot = this.find(id);
		if (slot) slot.entity.name = name;
	}

	move(id: string, folderId: string): void {
		const target = this.folder(folderId);
		const slot = target && this.take(id);
		if (slot) (target[slot.key] as unknown[]).push(slot.entity);
	}

	private folder(id: string, folder = this.root): OverleafFolder | undefined {
		if (folder._id === id) return folder;
		for (const sub of folder.folders) {
			const found = this.folder(id, sub);
			if (found) return found;
		}
	}

	private find(id: string, folder = this.root): Slot | undefined {
		for (const key of ['docs', 'fileRefs', 'folders'] as const) {
			const entity = (folder[key] as { _id: string }[]).find((e) => e._id === id);
			if (entity) return { key, entity } as Slot;
		}
		for (const sub of folder.folders) {
			const found = this.find(id, sub);
			if (found) return found;
		}
	}

	private take(id: string, folder = this.root): Slot | undefined {
		for (const key of ['docs', 'fileRefs', 'folders'] as const) {
			const list = folder[key] as { _id: string }[];
			const index = list.findIndex((e) => e._id === id);
			if (index !== -1) return { key, entity: list.splice(index, 1)[0] } as Slot;
		}
		for (const sub of folder.folders) {
			const found = this.take(id, sub);
			if (found) return found;
		}
	}
}
