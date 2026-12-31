const BLOCK = 512;

function text(bytes: Uint8Array): string {
	const end = bytes.indexOf(0);
	return new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end));
}

/** the regular files of a ustar archive, which TeX Live's containers are */
export function tarFiles(tar: Uint8Array): [path: string, content: Uint8Array][] {
	const files: [string, Uint8Array][] = [];
	for (let at = 0; at + BLOCK <= tar.length && tar[at];) {
		const header = tar.subarray(at, at + BLOCK);
		const size = parseInt(text(header.subarray(124, 136)), 8) || 0;
		const prefix = text(header.subarray(345, 500));
		const type = String.fromCharCode(header[156]);
		const path = (prefix && `${prefix}/`) + text(header.subarray(0, 100));
		if (type === '0' || type === '\0') files.push([path, tar.slice(at + BLOCK, at + BLOCK + size)]);
		at += BLOCK + Math.ceil(size / BLOCK) * BLOCK;
	}
	return files;
}
