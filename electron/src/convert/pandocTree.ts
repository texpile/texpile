// pandoc's JSON document, walked and changed

export type PandocNode = { t: string; c?: unknown };
/** [id, classes, attributes] */
export type PandocAttr = [string, string[], [string, string][]];
export type PandocDocument = { meta: Record<string, PandocNode>; blocks: PandocNode[] };

function isNode(value: unknown): value is PandocNode {
	return typeof (value as { t?: unknown } | null)?.t === 'string';
}

/** every node from the leaves up; `change` answers with what takes its place, or nothing to keep it */
export function mapNodes<T>(value: T, change: (node: PandocNode) => PandocNode | PandocNode[] | undefined): T {
	if (Array.isArray(value))
		return value.flatMap((child: unknown) => {
			const mapped = mapNodes(child, change);
			return (isNode(mapped) && change(mapped)) || [mapped];
		}) as T;
	if (!value || typeof value !== 'object') return value;
	return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, mapNodes(child, change)])) as T;
}

/** the document's own nodes, so a change to one changes the document */
export function nodesOf(value: unknown, type: string): PandocNode[] {
	if (!value || typeof value !== 'object') return [];
	const within = Object.values(value).flatMap((child) => nodesOf(child, type));
	return isNode(value) && value.t === type ? [value, ...within] : within;
}
