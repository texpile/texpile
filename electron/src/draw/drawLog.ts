// texmf.cnf's max_print_line: TeX breaks a longer log line there
const LOG_LINE = 79;

function errorLine(lines: string[], k: number): number | null {
	for (let next = k + 1; next < lines.length && !lines[next].startsWith('! '); next++) {
		const m = /^l\.(\d+)[ ]/.exec(lines[next]);
		if (m) return Number(m[1]);
	}
	return null;
}

function inPicture(lines: string[], k: number): boolean {
	for (let at = k - 1; at >= 0; at--) if (lines[at].includes('work/picture.tex')) return !lines[at].includes('work/picture.tex)');
	return false;
}

// the walker's own Lua failing while it reads the picture's box: LuaTeX logs it without `! `
const WALKER_ERROR = /[\\/](?:tikzcap|draw-loop)\.lua:\d+: (.*)$/;

function walkerError(lines: string[], k: number): string | null {
	const m = lines[k].startsWith('\t') ? null : WALKER_ERROR.exec(lines[k]);
	if (!m) return null;
	// a Lua error is broken at its own width and runs to its traceback
	let message = m[1];
	for (let next = k + 1; next < lines.length && !lines[next].startsWith('stack traceback') && next < k + 5; next++) message += lines[next];
	return `The figure could not be read from TeX: ${message.trim()}`;
}

/** the log arrives byte for byte, since TeX breaks its lines by bytes */
function textOf(bytes: string): string {
	return new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)));
}

export function logErrors(log: string): { message: string; line: number | null }[] {
	const lines = log.split(/\r?\n/);
	return lines.flatMap((l, k) => {
		const walker = walkerError(lines, k);
		if (walker) return [{ message: textOf(walker), line: null }];
		if (!l.startsWith('! ') || l === '! Emergency stop.') return [];
		let message = l.slice(2);
		for (let next = k; lines[next].length === LOG_LINE && next + 1 < lines.length; next++) message += lines[next + 1];
		return [{ message: textOf(message), line: inPicture(lines, k) ? errorLine(lines, k) : null }];
	});
}

export function lastWords(out: string): string {
	const errors = logErrors(out).map((e) => e.message);
	if (errors.length) return errors.join('\n');
	const tail = out.trim().split('\n').slice(-3).join(' ').trim();
	return tail ? `TeX stopped: ${tail.slice(-300)}` : 'TeX stopped without output.';
}
