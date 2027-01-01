// a package the browser's TeX Live lacks, from CTAN through the download host, as tlmgr installs it on the desktop
import { XzReadableStream } from 'xz-decompress';
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { EngineDownload } from '../engineDownload';
import { CTAN_PACKAGES_URL } from '../texliveWebRelease';
import type { TexTree } from '../texTree';
import { missingFiles } from './missingFiles';
import { PackageList, type TexPackage } from './packageList';
import { tarFiles } from './tarFiles';

async function unpacked(xz: Uint8Array): Promise<Uint8Array> {
	const packed = new Response(xz as Uint8Array<ArrayBuffer>).body!;
	return new Uint8Array(await new Response(new XzReadableStream(packed)).arrayBuffer());
}

async function sha512(bytes: Uint8Array): Promise<string> {
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-512', bytes as Uint8Array<ArrayBuffer>));
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type InstallFailure = { file: string; detail: string };

export class PackageInstaller {
	private list: Promise<PackageList> | null = null;
	private readonly tried = new Set<string>();
	/** why the last install brought nothing in, when the download was at fault */
	failure: InstallFailure | null = null;

	constructor(
		private readonly tree: TexTree,
		private readonly tell: (news: CompileNews) => void
	) {}

	/** the packages holding these files, each file given as the names to look for; true when one came in */
	async install(files: string[][]): Promise<boolean> {
		const wanted = files.filter(([name]) => !this.tried.has(name));
		this.failure = null;
		if (!wanted.length) return false;
		try {
			return await this.installWanted(wanted);
		} catch (err) {
			// the compile goes on, and its log names the file
			this.failure = { file: wanted.map(([name]) => name).join(', '), detail: err instanceof Error ? err.message : String(err) };
			return false;
		}
	}

	private async installWanted(wanted: string[][]): Promise<boolean> {
		this.list ??= this.fetchList();
		const list = await this.list.catch((err: unknown) => {
			this.list = null;
			throw err;
		});
		const packages = new Map<string, TexPackage>();
		for (const names of wanted) {
			const found = names.map((name) => list.holding(name)).find((pkg) => pkg !== null);
			if (found && !this.tried.has(found.archive)) packages.set(found.archive, found);
		}
		if (packages.size) await this.fetchPackages([...packages.values()]);
		for (const [name] of wanted) this.tried.add(name);
		for (const archive of packages.keys()) this.tried.add(archive);
		return packages.size > 0;
	}

	/** what the log of a run says is missing; true when the run is worth repeating */
	installFor(log: string, sources: string[]): Promise<boolean> {
		return this.install(missingFiles(log, sources));
	}

	private async fetchList(): Promise<PackageList> {
		const packed = await new EngineDownload().bytes(`${CTAN_PACKAGES_URL}tlpkg/texlive.tlpdb.xz`);
		return new PackageList(new TextDecoder('latin1').decode(await unpacked(packed)));
	}

	private async fetchPackages(packages: TexPackage[]): Promise<void> {
		this.tell({ installing: packages.map((pkg) => pkg.name).join(', '), received: 0 });
		const download = new EngineDownload((received) => this.tell({ received }));
		for (const pkg of packages) download.expect(pkg.bytes);
		await Promise.all(
			packages.map(async (pkg) => {
				const packed = await download.bytes(`${CTAN_PACKAGES_URL}archive/${pkg.archive}`);
				if ((await sha512(packed)) !== pkg.sha512) throw new Error(`${pkg.archive}: wrong checksum`);
				this.tree.install(tarFiles(await unpacked(packed)), pkg.maps);
			})
		);
	}
}
