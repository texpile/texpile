import { it, expect } from 'vitest';
import { engineWanted } from '$lib/browserTex/engine/engineNames';

it('reads the engine a package asked for from the error that stopped it', () => {
	expect(engineWanted('! Critical Package xeCJK Error: The xeCJK package requires XeTeX to function.')).toBe('xelatex');
	expect(engineWanted('! Fatal Package fontspec Error: The fontspec package requires either XeTeX or')).toBe('lualatex');
	expect(engineWanted("! LaTeX Error: File `x.sty' not found.")).toBeNull();
});
