import { Box, makeStruts } from '../core/box';

import {
  Rect,
  isValidMathfield,
  getAtomBounds,
  getAtomOrChildrenBounds,
  adjustForScrolling,
} from './utils';
import type { _Mathfield } from './mathfield-private';

import { updateSuggestionPopoverPosition } from '../editor/suggestion-popover';
import { gFontsState } from '../core/fonts';
import { Context } from '../core/context';
import { Atom } from '../core/atom-class';
import { applyInterBoxSpacing } from '../core/inter-box-spacing';
import { convertLatexToMarkup } from '../public/mathlive';
import { hashCode } from '../common/hash-code';
import { ModeEditor } from './mode-editor';
import { layoutBox } from '../core/box-layout';
import type { HeadlessHost } from './headless';

export function requestUpdate(
  mathfield: _Mathfield | undefined | null,
  options?: { interactive: boolean }
): void {
  if (!mathfield || mathfield.dirty) return;
  if (mathfield.headless) {
    // coalesced before the host's next frame, which reads the layout
    mathfield.dirty = true;
    queueMicrotask(() => {
      if (isValidMathfield(mathfield) && mathfield.dirty) render(mathfield);
    });
    return;
  }
  if (!mathfield.field) return;
  mathfield.resizeObserver.unobserve(mathfield.field);
  mathfield.dirty = true;
  requestAnimationFrame(() => {
    if (isValidMathfield(mathfield) && mathfield.dirty) {
      mathfield.atomBoundsCache = new Map<string, Rect>();
      render(mathfield, options);
      mathfield.resizeObserver.observe(mathfield.field);
      mathfield.resizeObserverStarted = true;
    }
  });
}

/**
 * Return a box representing the content of the mathfield.
 * @param mathfield
 * @param renderOptions
 */
function makeBox(
  mathfield: _Mathfield,
  renderOptions?: { forHighlighting?: boolean; interactive?: boolean }
): Box {
  renderOptions = renderOptions ?? {};
  const context = new Context({
    from: {
      ...mathfield.context,
      atomIdsSettings: {
        // Using the hash as a seed for the ID
        // keeps the IDs the same until the content of the field changes.
        seed: renderOptions.forHighlighting
          ? hashCode(
              Atom.serialize([mathfield.model.root], {
                expandMacro: false,
                defaultMode: mathfield.options.defaultMode,
              })
            )
          : 'random',
        // The `groupNumbers` flag indicates that extra boxes should be generated
        // to represent group of atoms, for example, a box to group
        // consecutive digits to represent a number.
        groupNumbers: renderOptions.forHighlighting ?? false,
      },
      letterShapeStyle: mathfield.options.letterShapeStyle as
        'tex' | 'french' | 'iso' | 'upright',
    },
    mathstyle:
      mathfield.options.defaultMode === 'inline-math'
        ? 'textstyle'
        : 'displaystyle',
  });
  const base = mathfield.model.root.render(context)!;

  //
  // 3. Construct struts around the boxes
  //
  const wrapper = makeStruts(applyInterBoxSpacing(base, context), {
    classes: mathfield.hasEditablePrompts
      ? 'ML__latex ML__prompting'
      : 'ML__latex',
    attributes: {
      // Sometimes Google Translate kicks in an attempts to 'translate' math
      // This doesn't work very well, so turn off translate
      'translate': 'no',
      // Hint to screen readers to not attempt to read this <span>.
      // They should use instead the 'aria-label' attribute.
      'aria-hidden': 'true',
    },
  });

  return wrapper;
}

/** marks the atoms holding the caret or the selection, then boxes the content */
function editingBox(
  mathfield: _Mathfield,
  renderOptions?: { forHighlighting?: boolean; interactive?: boolean }
): Box {
  //
  // 1. Update selection state and blinking cursor (caret)
  //
  const { model } = mathfield;
  model.root.caret = undefined;
  model.root.isSelected = false;
  model.root.containsCaret = true;
  for (const atom of model.atoms) {
    atom.caret = undefined;
    atom.isSelected = false;
    atom.containsCaret = false;
  }
  if (model.selectionIsCollapsed) {
    const atom = model.at(model.position);
    atom.caret = mathfield.model.mode;
    let ancestor = atom.parent;
    while (ancestor) {
      ancestor.containsCaret = true;
      ancestor = ancestor.parent;
    }
  } else {
    const atoms = model.getAtoms(model.selection, {
      includeChildren: true,
      includeFirstAtoms: true,
    });
    for (const atom of atoms) atom.isSelected = true;
  }

  //
  // 2. Render a box representation of the mathfield content
  //
  return makeBox(mathfield, renderOptions);
}

export function contentMarkup(
  mathfield: _Mathfield,
  renderOptions?: { forHighlighting?: boolean; interactive?: boolean }
): string {
  try {
    return editingBox(mathfield, renderOptions).toMarkup();
  } catch (e) {
    console.error(e);
    return '<span class="ML__latex" translate="no" aria-hidden="true">🚫</span>';
  }
}

/**
 * Layout the mathfield and generate the DOM.
 *
 * This is usually done automatically, but if the font-size, or other geometric
 * attributes are modified, outside of MathLive, this function may need to be
 * called explicitly.
 *
 */
export function render(
  mathfield: _Mathfield,
  renderOptions?: { forHighlighting?: boolean; interactive?: boolean }
): void {
  if (!isValidMathfield(mathfield)) return;
  renderOptions ??= {};
  if (mathfield.headless) {
    renderHeadless(mathfield, mathfield.headless);
    return;
  }

  //
  // 1. Hide the virtual keyboard toggle if not applicable
  //

  const keyboardToggle = mathfield.element!.querySelector<HTMLElement>(
    '[part=virtual-keyboard-toggle]'
  );
  if (keyboardToggle)
    keyboardToggle.style.display = mathfield.hasEditableContent ? '' : 'none';

  // NVA tries (and fails) to read MathML, so skip it for now
  // mathfield.accessibleMathML.innerHTML = mathfield.options.createHTML(
  //   '<math xmlns="http://www.w3.org/1998/Math/MathML">' +
  //     toMathML(model.root, mathfield.options) +
  //     '</math>'
  // );

  //
  // 2. Render the content
  //

  const field = mathfield.field;
  if (!field) return;

  const hasFocus = mathfield.isSelectionEditable && mathfield.hasFocus();
  const isFocused = field.classList.contains('ML__focused');

  if (isFocused && !hasFocus) field.classList.remove('ML__focused');
  else if (!isFocused && hasFocus) field.classList.add('ML__focused');

  let content = contentMarkup(mathfield, renderOptions);

  const menuToggle =
    mathfield.element!.querySelector<HTMLElement>('[part=menu-toggle]');
  if (menuToggle) {
    let hideMenu = false;
    if (
      mathfield.disabled ||
      (mathfield.readOnly && !mathfield.hasEditableContent) ||
      mathfield.userSelect === 'none'
    )
      hideMenu = true;
    // If the width of the mathfield element is less than 50px, hide the menu
    if (!hideMenu && mathfield.element!.offsetWidth < 50) hideMenu = true;

    menuToggle.style.display = hideMenu ? 'none' : '';
  }

  //
  // 3. Render the content placeholder, if applicable
  //
  // If the mathfield is empty, display a placeholder
  if (mathfield.model.atoms.length <= 1) {
    const placeholder = mathfield.options.contentPlaceholder;
    if (placeholder) {
      content += `<span part=placeholder class="ML__content-placeholder">${convertLatexToMarkup(
        placeholder
      )}</span>`;
    }
  }

  field.innerHTML = globalThis.MathfieldElement.createHTML(content);

  //
  // 4. Render the selection/caret
  //
  renderSelection(mathfield, renderOptions.interactive);

  //
  // 5. Update toggle button layout based on content height
  //
  mathfield.updateToggleLayout();

  mathfield.dirty = false;
}

function renderHeadless(mathfield: _Mathfield, host: HeadlessHost): void {
  mathfield.dirty = false;
  mathfield.atomBoundsCache = new Map<string, Rect>();
  host.layoutChanged(
    layoutBox(editingBox(mathfield), {
      measure: host.measure,
      extents: host.extents,
      family: host.family(),
      editing: true,
    })
  );
  if (mathfield.model.selectionIsCollapsed)
    updateSuggestionPopoverPosition(mathfield, { deferred: true });
}

/** the selection rects the field draws, field-relative, as the DOM path places its divs */
export function selectionRectsOf(mathfield: _Mathfield): Rect[] {
  if (mathfield.model.selectionIsCollapsed) return [];
  const s = mathfield.geometry.scale;
  return selectionBands(mathfield).map((x) => {
    const left = x.left / s;
    const top = x.top / s;
    return {
      left,
      top,
      right: left + Math.ceil((x.right - x.left) / s),
      bottom: top + Math.max(1, Math.ceil((x.bottom - x.top) / s - 1)),
    };
  });
}

/** one band per line the selection crosses, as wide as the selected atoms and as tall as the whole line */
function selectionBands(mathfield: _Mathfield): Rect[] {
  const { model } = mathfield;
  const bounds = (atom: Atom) =>
    atom.type === 'first'
      ? null
      : adjustForScrolling(
          mathfield,
          getAtomOrChildrenBounds(mathfield, atom),
          mathfield.geometry.scale
        );
  const bands = new Map<readonly Atom[], Rect>();
  for (const range of model.selection.ranges) {
    for (const atom of model.getAtoms(range)) {
      if (atom.style.backgroundColor) continue;
      const rect = bounds(atom);
      const line = atom.siblings;
      if (!rect) continue;
      const band = bands.get(line);
      if (band) {
        band.left = Math.min(band.left, rect.left);
        band.right = Math.max(band.right, rect.right);
        continue;
      }
      let { top, bottom } = rect;
      for (const sibling of line) {
        const box = bounds(sibling);
        if (!box) continue;
        top = Math.min(top, box.top);
        bottom = Math.max(bottom, box.bottom);
      }
      bands.set(line, { left: rect.left, right: rect.right, top, bottom });
    }
  }
  return [...bands.values()];
}

/** the zone around the caret that wears the contains highlight, field-relative */
export function containsHighlightOf(mathfield: _Mathfield): Rect | null {
  const { model } = mathfield;
  if (!model.selectionIsCollapsed) return null;
  let atom = model.at(model.position);
  while (
    atom &&
    atom.type !== 'prompt' &&
    !(atom.containsCaret && atom.displayContainsHighlight)
  )
    atom = atom.parent!;
  if (!atom?.containsCaret || !atom.displayContainsHighlight) return null;
  const s = mathfield.geometry.scale;
  const bounds = adjustForScrolling(
    mathfield,
    getAtomBounds(mathfield, atom),
    s
  );
  if (!bounds) return null;
  const left = bounds.left / s + 1;
  const top = Math.ceil(bounds.top / s);
  return {
    left,
    top,
    right: left + Math.ceil((bounds.right - bounds.left) / s),
    bottom: top + Math.ceil((bounds.bottom - bounds.top) / s),
  };
}

export function renderSelection(
  mathfield: _Mathfield,
  interactive?: boolean
): void {
  if (mathfield.headless) return;
  const field = mathfield.field;

  // In some rare cases, we can get called (via a timeout) when the field
  // is either no longer ready, or not yet ready. Bail.
  if (!field) return;

  // Remove existing selection
  for (const element of field.querySelectorAll(
    '.ML__selection, .ML__contains-highlight'
  ))
    element.remove();

  if (
    !(interactive ?? false) &&
    gFontsState !== 'error' &&
    gFontsState !== 'ready'
  ) {
    // If the fonts are not loaded, or if they are still loading, schedule
    // a re-render of the selection to a bit later. If after waiting a bit
    // the fonts are still not ready,
    // Once the fonts are loaded, the layout may shift due to the glyph metrics
    // being different after font-substitution, which may affect rendering of
    // the selection
    setTimeout(() => {
      if (gFontsState === 'ready') renderSelection(mathfield);
      else setTimeout(() => renderSelection(mathfield), 128);
    }, 32);
    return;
  }

  const model = mathfield.model;
  // The DOM may mutate when focus or selection moves (placeholders,
  // caret containers, etc.). Recompute atom bounds every time we redraw the
  // selection to avoid reusing stale rectangles that no longer line up with
  // the rendered nodes.
  mathfield.atomBoundsCache?.clear();

  if (model.selectionIsCollapsed) {
    //
    // 1.1. Display the popover relative to the location of the caret
    //
    updateSuggestionPopoverPosition(mathfield, { deferred: true });

    //
    // 1.2. Display the 'contains' highlight
    //
    const bounds = containsHighlightOf(mathfield);
    if (bounds) {
      const element = document.createElement('div');
      element.classList.add('ML__contains-highlight');
      element.style.position = 'absolute';
      element.style.left = `${bounds.left}px`;
      element.style.top = `${bounds.top}px`;
      element.style.width = `${bounds.right - bounds.left}px`;
      element.style.height = `${bounds.bottom - bounds.top}px`;
      field.insertBefore(element, field.childNodes[0]);
    }

    return;
  }

  //
  // 2. Display the non-collapsed selection
  //
  for (const x of selectionRectsOf(mathfield)) {
    const selectionElement = document.createElement('div');
    selectionElement.classList.add('ML__selection');
    selectionElement.style.position = 'absolute';
    selectionElement.style.left = `${x.left}px`;
    selectionElement.style.top = `${x.top}px`;
    selectionElement.style.width = `${x.right - x.left}px`;
    selectionElement.style.height = `${x.bottom - x.top}px`;
    field.insertBefore(selectionElement, field.childNodes[0]);
  }
}

/**
 * Re parse the content and rerender.
 *
 * Used when context changes, for example the definition
 * of macros or the `isFunction` global option.
 *
 * @param mathfield
 */
export function reparse(mathfield: _Mathfield | null): void {
  if (!mathfield) return;
  const model = mathfield.model;
  const selection = model.selection;
  const content = Atom.serialize([model.root], {
    expandMacro: false,
    defaultMode: mathfield.options.defaultMode,
  });
  ModeEditor.insert(model, content, {
    insertionMode: 'replaceAll',
    selectionMode: 'after',
    format: 'latex',
    silenceNotifications: true,
    mode: 'math',
  });
  const wasSilent = model.silenceNotifications;
  model.silenceNotifications = true;
  model.selection = selection;
  model.silenceNotifications = wasSilent;
  requestUpdate(mathfield);
}

export function reparseAllMathfields(): void {
  for (const mathfield of document.querySelectorAll('.ML__mathfield'))
    if ('_mathfield' in mathfield) reparse(mathfield._mathfield as _Mathfield);
}
