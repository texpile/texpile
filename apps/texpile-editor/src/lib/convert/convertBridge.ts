// The conversions main runs with the writer's own pandoc (electron/src/convert/)
import { browser } from '$lib/runtime';
import type { ConvertTarget } from './convertTargets';
import { drawPictures, type DrawnPicture, type PictureToDraw } from './drawPictures';

export type ConvertSource = { root: string; file: string; mainFile: string | null; to: ConvertTarget };

type ConvertBridge = {
	convertReady?: () => Promise<boolean>;
	convertRead?: (source: ConvertSource) => Promise<{ pictures: PictureToDraw[]; leftOut?: string }>;
	convertWrite?: (drawn: DrawnPicture[]) => Promise<string>;
};

function bridge(): ConvertBridge | undefined {
	if (!browser) return undefined;
	return (window as unknown as { texpileNative?: ConvertBridge }).texpileNative;
}

export function convertAvailable(): boolean {
	return typeof bridge()?.convertRead === 'function';
}

export async function pandocInstalled(): Promise<boolean> {
	return (await bridge()?.convertReady?.()) ?? false;
}

/** the new file's path, and the drawings it lacks (TikZ, CeTZ) */
export async function writeConversion(source: ConvertSource): Promise<{ output: string; leftOut?: string }> {
	const { convertRead, convertWrite } = bridge() ?? {};
	if (!convertRead || !convertWrite) throw new Error('Converting needs the Texpile desktop app.');
	const { pictures, leftOut } = await convertRead(source);
	return { output: await convertWrite(await drawPictures(pictures)), leftOut };
}
