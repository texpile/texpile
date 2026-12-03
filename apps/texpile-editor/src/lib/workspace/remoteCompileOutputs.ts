import { fileService } from '$lib/files/service/fileService';
import type { RemoteBuildOutput } from '$lib/mirror/remoteBuild.svelte';

/** where a local compile of the main file would leave its output: beside it, under its name */
export function remoteOutputPath(main: string | null, ext: 'pdf' | 'log'): string | null {
	return main && /\.tex$/i.test(main) ? main.replace(/\.tex$/i, `.${ext}`) : null;
}

async function writeBytes(path: string, bytes: Uint8Array): Promise<void> {
	await fileService.writeBinary(path, new Blob([bytes as BlobPart]));
}

/** the remote's output in the files a local compile writes, for the readers the local compile has */
export async function writeRemoteOutputs(out: RemoteBuildOutput, pdfPath: string, logPath: string): Promise<void> {
	const blgPath = logPath.replace(/\.log$/i, '.blg');
	if (out.log?.byteLength) await writeBytes(logPath, out.log);
	if (out.blg?.byteLength) await writeBytes(blgPath, out.blg);
	else if (await fileService.exists(blgPath)) await fileService.remove(blgPath);
	if (out.pdf?.byteLength) await writeBytes(pdfPath, out.pdf);
}
