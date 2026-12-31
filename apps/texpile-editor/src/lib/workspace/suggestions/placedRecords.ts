// what this window knows of the suggestions other windows record, kept between two placings of a file's log
import { fitSuggestions, type Carried } from './suggestionFit';
import type { SuggestionsDeps } from './suggestionsDeps';

export class PlacedRecords {
	/** a reader who does not record just had an event from the recorder */
	caughtUp = false;
	/** the suggestions drawn from an edit somebody else records, which the record answers under its own ids */
	drawnHere = new Set<string>();
	/** the suggestions another window changed in the log since they were last placed from it */
	changed = new Set<string>();
	/** those the last placing at rest found inside another one */
	covered: string[] = [];

	constructor(private readonly deps: Pick<SuggestionsDeps, 'store' | 'compares'>) {}

	fit(file: string, against: string, carried: Carried, atRest = false) {
		const { caughtUp, drawnHere, changed } = this;
		const reader = { compares: this.deps.compares(), caughtUp, drawnHere, changed, atRest };
		const r = fitSuggestions(this.deps.store.forFile(file), against, carried, reader);
		this.caughtUp = false;
		this.drawnHere = r.drawnHere;
		this.changed = r.changed;
		this.covered = r.covered;
		return r;
	}
}
