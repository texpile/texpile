import { extUri } from '../identity/extUri';
import { fileUriOf } from '../identity/fileUris';

type MemoryFile = { bytes: Uint8Array; mtimeMs: number; url: string };

function keyOf(path: string): string {
	return extUri.getComparisonKey(fileUriOf(path));
}

/** files the app reads by path that are never on disk: a remote compile's PDF and log */
class MemoryFiles {
	private readonly files = new Map<string, MemoryFile>();

	has(path: string): boolean {
		return this.files.has(keyOf(path));
	}

	put(path: string, bytes: Uint8Array): void {
		this.remove(path);
		const blob = new Blob([bytes as BlobPart], { type: /\.pdf$/i.test(path) ? 'application/pdf' : 'text/plain' });
		this.files.set(keyOf(path), { bytes, mtimeMs: Date.now(), url: URL.createObjectURL(blob) });
	}

	remove(path: string): void {
		const file = this.files.get(keyOf(path));
		if (!file) return;
		URL.revokeObjectURL(file.url);
		this.files.delete(keyOf(path));
	}

	clear(): void {
		for (const file of this.files.values()) URL.revokeObjectURL(file.url);
		this.files.clear();
	}

	stat(path: string): { exists: boolean; mtimeMs: number; size: number } | null {
		const file = this.files.get(keyOf(path));
		return file ? { exists: true, mtimeMs: file.mtimeMs, size: file.bytes.byteLength } : null;
	}

	bytes(path: string): Uint8Array | null {
		return this.files.get(keyOf(path))?.bytes ?? null;
	}

	/** a new address for each put, so a viewer reloads */
	url(path: string): string | null {
		return this.files.get(keyOf(path))?.url ?? null;
	}
}

export const memoryFiles = new MemoryFiles();
