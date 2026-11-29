// MathLive reads Typst math with Typst's own parser, handed over once before any Typst is drawn
import { loadTypstParser } from './typstTrees';

let ready: Promise<void> | null = null;

export function readyTypstMath(): Promise<void> {
	ready ??= Promise.all([import('mathlive'), import('texpile-typst-syntax-wasm'), loadTypstParser()])
		.then(([{ configureTypst }, { parseTypstMath }]) => configureTypst({ parse: parseTypstMath }))
		.catch((error: unknown) => {
			ready = null;
			throw error;
		});
	return ready;
}
