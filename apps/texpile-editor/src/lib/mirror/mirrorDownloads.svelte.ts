function stem(path: string): string {
	return path.replace(/\.[^./]+$/, '');
}

/** the open mirror folder's files still coming down: what must wait for all of them, and what must not read as missing */
class MirrorDownloads {
	whenIdle: (() => Promise<void>) | null = null;
	pending = $state.raw<ReadonlySet<string>>(new Set());

	/** whether a file written as `src` (relative to some folder, extension optional) is on its way */
	covers(src: string): boolean {
		if (!this.pending.size) return false;
		const wanted = src.replace(/\\/g, '/').replace(/^\.\//, '');
		for (const path of this.pending) {
			if (path === wanted || path.endsWith(`/${wanted}`) || wanted.endsWith(`/${path}`)) return true;
			const bare = stem(path);
			if (bare === wanted || bare.endsWith(`/${wanted}`)) return true;
		}
		return false;
	}
}

export const mirrorDownloads = new MirrorDownloads();
