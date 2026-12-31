export type StartLists = { recents: number; projects: number };

/** most rows a section lists before its More line */
export const MOST: StartLists = { recents: 5, projects: 5 };

/** how many rows each list shows in `room` px, taken in turns; a list that is cut short also pays for its More line */
export function startRowsIn(room: number, row: number, more: number, total: StartLists): StartLists {
	const cap = { recents: Math.min(MOST.recents, total.recents), projects: Math.min(MOST.projects, total.projects) };
	function cost(s: StartLists): number {
		const mores = Number(s.recents < total.recents) + Number(s.projects < total.projects);
		return (s.recents + s.projects) * row + mores * more;
	}
	const shown = { recents: Math.min(1, cap.recents), projects: Math.min(1, cap.projects) };
	for (let grew = true; grew;) {
		grew = false;
		for (const list of ['recents', 'projects'] as const) {
			const next = { ...shown, [list]: shown[list] + 1 };
			if (next[list] > cap[list] || cost(next) > room) continue;
			shown[list]++;
			grew = true;
		}
	}
	return shown;
}
