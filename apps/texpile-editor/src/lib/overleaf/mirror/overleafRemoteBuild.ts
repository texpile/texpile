import {
	compileOnOverleaf,
	compileRefusal,
	downloadOutput,
	stopOverleafCompile,
	syncFromCode,
	syncFromPdf,
	type OverleafBuild
} from '../build/overleafCompile';
import { overleafErrorText } from '../ui/overleafErrorText';
import type { RemoteBuild, RemoteBuildBox, RemoteBuildOutput } from '$lib/mirror/remoteBuild.svelte';
import type { OverleafRemote } from './overleafRemote';

/** Overleaf's compiler for a mirror folder; the paths it reads and answers with are root-relative */
export class OverleafRemoteBuild implements RemoteBuild {
	private build: OverleafBuild | null = null;

	constructor(
		private readonly projectId: string,
		private readonly remote: OverleafRemote
	) {}

	async compile(main: string | null): Promise<RemoteBuildOutput> {
		await this.remote.settled();
		const rootDocId = main ? this.remote.idOfPath(main) : undefined;
		const build = await compileOnOverleaf(this.projectId, rootDocId).catch((error) => {
			throw new Error(overleafErrorText(error instanceof Error ? error.message : 'server'));
		});
		this.build = build;
		const refused = compileRefusal(build.status);
		if (refused) throw new Error(overleafErrorText(refused));
		const [pdf, log, blg] = await Promise.all(
			['output.pdf', 'output.log', 'output.blg'].map((name) => downloadOutput(build, name).catch(() => null))
		);
		return { pdf, log, blg };
	}

	async stop(): Promise<void> {
		await stopOverleafCompile(this.projectId).catch(() => {});
	}

	async syncForward(file: string, line: number): Promise<RemoteBuildBox | null> {
		if (!this.build?.buildId) return null;
		const box = await syncFromCode(this.projectId, this.build, file, line).catch(() => null);
		return box && { page: box.page, x: box.h, y: box.v, w: box.width, h: box.height };
	}

	async syncInverse(page: number, x: number, y: number): Promise<{ file: string; line: number } | null> {
		if (!this.build?.buildId) return null;
		const source = await syncFromPdf(this.projectId, this.build, page, x, y).catch(() => null);
		return source && source.line >= 1 ? { file: source.file.replace(/^\.\//, ''), line: source.line } : null;
	}

	setMainFile(main: string): Promise<void> {
		return this.remote.setRootDoc(main);
	}
}
