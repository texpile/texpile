import type { Style } from '../public/core-types';

import { Atom } from '../core/atom-class';
import { Box } from '../core/box';
import { Context } from '../core/context';
import { charToLatex } from '../latex-commands/definitions-utils';
import type { AtomJson, ToLatexOptions } from 'core/types';

export class TextAtom extends Atom {
  constructor(command: string, value: string, style: Style) {
    super({
      type: 'text',
      command,
      mode: 'text',
      displayContainsHighlight: true,
    });
    this.value = value;
    this.verbatimLatex = value;
    this.applyStyle(style);
  }

  static fromJson(json: AtomJson): TextAtom {
    return new TextAtom(json.command, json.value, json.style);
  }

  render(context: Context): Box {
    const result = this.createBox(context);
    if (this.caret) result.caret = this.caret;
    const edges = caretRunEdges(this);
    if (!edges.open && !edges.close) return result;
    const quote = (): Box =>
      new TextAtom('"', '"', this.style).createBox(context, {
        classes: 'ML__text-edge',
      });
    return new Box(
      [edges.open ? quote() : null, result, edges.close ? quote() : null],
      { type: result.type }
    );
  }

  _serialize(_options: ToLatexOptions): string {
    return this.verbatimLatex ?? charToLatex('text', this.value.codePointAt(0));
  }
}

/** the run of text `atom` stands in shows its quotes while the caret is in it, so its ends are seen while typing */
function caretRunEdges(atom: Atom): { open: boolean; close: boolean } {
  const none = { open: false, close: false };
  if (!atom.parent) return none;
  let first = atom;
  while (first.leftSibling?.mode === 'text') first = first.leftSibling;
  let last = atom;
  while (last.rightSibling?.mode === 'text') last = last.rightSibling;
  let holds = first.leftSibling?.caret === 'text';
  for (
    let at: Atom | undefined = first;
    !holds && at;
    at = at === last ? undefined : at.rightSibling
  )
    holds = at.caret === 'text';
  return holds ? { open: atom === first, close: atom === last } : none;
}
