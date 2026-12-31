import { m } from '$lib/paraglide/messages';
import type { TypstProblem } from './typstCompiler';

/** Typst's own words, but for a package, where the reason it gives is the worker's refusal with its stack */
export function typstProblemText(problem: TypstProblem): string {
	return problem.message.startsWith('failed to load package') ? m.session_browser_compile_packages() : problem.message;
}

export function typstProblemLine(problem: TypstProblem): number | undefined {
	const line = /^\d+/.exec(problem.range)?.[0];
	return line === undefined ? undefined : Number(line) + 1;
}
