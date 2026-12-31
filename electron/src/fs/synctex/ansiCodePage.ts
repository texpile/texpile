import { execFile } from 'node:child_process';

const KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage';
const LABELS: Record<string, string> = { '932': 'shift_jis', '936': 'gb18030', '949': 'euc-kr', '950': 'big5', '65001': 'utf-8' };

let label: Promise<string | null> | null = null;

function encodingLabel(codePage: string): string {
	return LABELS[codePage] ?? `windows-${codePage}`;
}

/** the TextDecoder label of the code page Windows programs without Unicode support write in; null on other systems */
export function ansiEncoding(): Promise<string | null> {
	label ??= new Promise((done) => {
		if (process.platform !== 'win32') return done(null);
		// not chcp, which names the console's code page
		execFile('reg', ['query', KEY, '/v', 'ACP'], { timeout: 5000, windowsHide: true }, (_err, stdout) => {
			const codePage = /\bACP\s+REG_SZ\s+(\d+)/.exec(stdout ?? '')?.[1];
			done(codePage ? encodingLabel(codePage) : null);
		});
	});
	return label;
}
