function contentWidth(el: HTMLElement): number {
	const range = el.ownerDocument.createRange();
	range.selectNodeContents(el);
	return range.getBoundingClientRect().width;
}

/** the row width its children leave unused: a child that grows into the room counts at its content, or not at all
 *  when it also shrinks, as a truncating name does */
export function roomLeftIn(row: HTMLElement): number {
	const win = row.ownerDocument.defaultView ?? window;
	const style = win.getComputedStyle(row);
	const kids = [...row.children] as HTMLElement[];
	let used = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
	used += (parseFloat(style.columnGap) || 0) * Math.max(0, kids.length - 1);
	for (const kid of kids) {
		const flex = win.getComputedStyle(kid);
		if (flex.flexGrow === '0') used += kid.getBoundingClientRect().width;
		else if (flex.flexShrink === '0') used += contentWidth(kid);
	}
	return row.clientWidth - used;
}
