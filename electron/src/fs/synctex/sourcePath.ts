import { isUtf8 } from 'node:buffer';
import { existsSync } from 'node:fs';
import { dirname, isAbsolute, normalize, resolve } from 'node:path';

function resolved(input: string, pdf: string): string {
	// synctex's Input path often has a literal `/./` segment; unnormalized, the client treats it
	// as a different file and spuriously reloads. Relative inputs resolve against the PDF's dir,
	// then its parent for -output-directory layouts.
	if (isAbsolute(input)) return normalize(input);
	const byPdf = resolve(dirname(pdf), input);
	return existsSync(byPdf) ? byPdf : resolve(dirname(pdf), '..', input);
}

function decodedAs(bytes: Buffer, encoding: string): string[] {
	try {
		return [new TextDecoder(encoding).decode(bytes)];
	} catch {
		return [];
	}
}

/** the source file an Input record names. On Windows pdfTeX and XeTeX write it in the ANSI code page and LuaTeX in
 *  UTF-8, and some names read as either, so the reading that names a file on disk wins */
export function sourcePath(bytes: Buffer, pdf: string, ansi: string | null): string {
	const readings = [...(isUtf8(bytes) ? [bytes.toString('utf8')] : []), ...(ansi ? decodedAs(bytes, ansi) : [])];
	const paths = readings.map((reading) => resolved(reading, pdf));
	return paths.find((path) => existsSync(path)) ?? paths[0] ?? resolved(bytes.toString('utf8'), pdf);
}
