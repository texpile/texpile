import type { Attachment } from 'svelte/attachments';

export type RevealReach = { x: number; y: number };
/** the band beside a rail, as tall as the rail, `width` px into the window on `side` */
export type RevealBand = { side: 'left' | 'right'; width: number };

export function pointIsNear(rect: DOMRect, px: number, py: number, reach: RevealReach): boolean {
	const dx = Math.max(rect.left - px, 0, px - rect.right);
	const dy = Math.max(rect.top - py, 0, py - rect.bottom);
	return dx <= reach.x && dy <= reach.y;
}

export function bandBeside(rail: DOMRect, band: RevealBand): DOMRect {
	const left = band.side === 'right' ? rail.right : rail.left - band.width;
	return new DOMRect(left, rail.top, band.width, rail.height);
}

function onScrollbar(doc: Document, px: number, py: number): boolean {
	const hit = doc.elementFromPoint(px, py);
	if (!hit || (!hit.clientWidth && !hit.clientHeight)) return false;
	const rect = hit.getBoundingClientRect();
	const across = hit.scrollHeight > hit.clientHeight && px > rect.left + hit.clientLeft + hit.clientWidth;
	return across || (hit.scrollWidth > hit.clientWidth && py > rect.top + hit.clientTop + hit.clientHeight);
}

/** sets data-near while the pointer is within reach of the element, or in the band beside its parent rail and off any scrollbar */
export function revealNear(reach: RevealReach, band?: RevealBand): Attachment<HTMLElement> {
	return (node) => {
		let frame = 0;
		let px = 0;
		let py = 0;
		function isNear(): boolean {
			if (pointIsNear(node.getBoundingClientRect(), px, py, reach)) return true;
			const rail = node.parentElement?.getBoundingClientRect();
			if (!band || !rail) return false;
			return pointIsNear(bandBeside(rail, band), px, py, { x: 0, y: 0 }) && !onScrollbar(node.ownerDocument, px, py);
		}
		function check() {
			frame = 0;
			node.toggleAttribute('data-near', isNear());
		}
		function onMove(e: PointerEvent) {
			px = e.clientX;
			py = e.clientY;
			frame ||= requestAnimationFrame(check);
		}
		function onLeave() {
			node.removeAttribute('data-near');
		}
		window.addEventListener('pointermove', onMove, { passive: true });
		document.documentElement.addEventListener('mouseleave', onLeave);
		window.addEventListener('blur', onLeave);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('pointermove', onMove);
			document.documentElement.removeEventListener('mouseleave', onLeave);
			window.removeEventListener('blur', onLeave);
		};
	};
}
