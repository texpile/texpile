// Typst asks for a package in the middle of a compile and waits for the answer, so the download is a synchronous one
export type PackageSpec = { namespace: string; name: string; version: string };

type Untar = (archive: Uint8Array, each: (path: string, content: Uint8Array) => void) => void;

const UNIVERSE = 'https://packages.typst.org/preview/';

function download(spec: PackageSpec): Uint8Array | null {
	const request = new XMLHttpRequest();
	request.open('GET', `${UNIVERSE}${spec.name}-${spec.version}.tar.gz`, false);
	request.responseType = 'arraybuffer';
	request.send();
	return request.status === 200 ? new Uint8Array(request.response as ArrayBuffer) : null;
}

export class TypstPackages {
	/** every package's files by the path the compiler reads them at */
	readonly files = new Map<string, Uint8Array>();
	private readonly folders = new Map<string, string | null>();

	constructor(private readonly untar: Untar) {}

	/** the package's folder, downloaded at its first use */
	folderOf(spec: PackageSpec): string {
		const key = `@${spec.namespace}/${spec.name}:${spec.version}`;
		let folder = this.folders.get(key);
		if (folder === undefined) {
			folder = this.unpack(spec);
			this.folders.set(key, folder);
		}
		if (!folder) throw new Error(`${key} is not on Typst Universe`);
		return folder;
	}

	private unpack(spec: PackageSpec): string | null {
		const archive = spec.namespace === 'preview' ? download(spec) : null;
		if (!archive) return null;
		const folder = `/@packages/${spec.name}/${spec.version}`;
		// the bytes are the compiler's own memory, reused after the call
		this.untar(archive, (path, content) => this.files.set(`${folder}/${path.replace(/^\.\//, '')}`, content.slice()));
		return folder;
	}
}
