import { memoryFiles } from '$lib/files/service/memoryFiles';
import type { RemoteBuildOutput } from '$lib/mirror/remoteBuild.svelte';

/** where the app holds a remote compile's output of the main file: under its name, in a folder that is never on disk */
export function remoteOutputPath(main: string | null, ext: 'pdf' | 'log' | 'blg'): string | null {
	if (!main || !/\.tex$/i.test(main)) return null;
	const slash = main.replace(/\\/g, '/').lastIndexOf('/');
	return `${main.slice(0, slash + 1)}.texpile/remote-output/${main.slice(slash + 1).replace(/\.tex$/i, `.${ext}`)}`;
}

/** the remote's output, held in memory for the readers a local compile has */
export function holdRemoteOutputs(out: RemoteBuildOutput, pdfPath: string, logPath: string): void {
	const blgPath = logPath.replace(/\.log$/i, '.blg');
	if (out.log?.byteLength) memoryFiles.put(logPath, out.log);
	if (out.blg?.byteLength) memoryFiles.put(blgPath, out.blg);
	else memoryFiles.remove(blgPath);
	if (out.pdf?.byteLength) memoryFiles.put(pdfPath, out.pdf);
}
