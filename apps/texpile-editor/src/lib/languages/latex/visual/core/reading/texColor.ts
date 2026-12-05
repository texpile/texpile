// the colors every document has (xcolor's base set) as CSS, and xcolor's mixes of them (red!30, red!30!blue); one the document defines itself is not drawn
import { commonRegistry } from '$lib/languages/latex/knowledge/registries/registries';

function share(value: number): string {
	return `${Math.round(value * 1000) / 10}%`;
}

function cssOf(value: string): string | null {
	const [model, list = ''] = value.split(':');
	const n = list.split(',').map(Number);
	if (n.some(Number.isNaN)) return null;
	if (model === 'rgb' && n.length === 3) return `rgb(${n.map(share).join(' ')})`;
	if (model === 'gray' && n.length === 1) return `rgb(${[n[0], n[0], n[0]].map(share).join(' ')})`;
	const [c, m, y, k] = n;
	if (model === 'cmyk' && n.length === 4) return `rgb(${[c, m, y].map((part) => share((1 - part) * (1 - k))).join(' ')})`;
	return null;
}

const BASE = new Map(
	commonRegistry('colors').flatMap((color) => {
		const css = !color.if && color.value ? cssOf(color.value) : null;
		return css ? [[color.name, css] as const] : [];
	})
);

/** a color in an explicit model: \cellcolor[HTML]{F0F0F0}, \color[rgb]{1,0,0} */
export function cssModelColor(model: string, value: string): string | null {
	if (model.trim() === 'HTML') return /^[0-9A-Fa-f]{6}$/.test(value.trim()) ? `#${value.trim()}` : null;
	return cssOf(`${model.trim()}:${value.trim()}`);
}

export function cssColor(name: string): string | null {
	const [first, ...mix] = name.trim().split('!');
	let css = BASE.get(first.trim()) ?? null;
	for (let i = 0; css && i < mix.length; i += 2) {
		const share = Number(mix[i]);
		const other = mix[i + 1] === undefined ? 'white' : BASE.get(mix[i + 1].trim());
		if (!other || !(share >= 0 && share <= 100)) return null;
		css = `color-mix(in srgb, ${css} ${share}%, ${other})`;
	}
	return css;
}
