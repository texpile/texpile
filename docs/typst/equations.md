---
description: Type Typst math and see it typeset as you go, find symbols by name, and number and label equations.
order: 2
---

# Equations

Type math as you would in Typst and see it typeset as you go.

![An equation being edited, with the math toolbar and the symbol search open](../../landing/src/lib/assets/showcase/docs/typst/math-toolbar.png)

1. **Math toolbar.** Shows while the cursor is in an equation: roots and fractions, Greek letters, operators, arrows, brackets, accents, matrices and more.
2. **Symbol search.** Press Tab or Ctrl Space in an equation and type a name or what the symbol means, such as `arrow r double` or `not eq`. With an empty slot ahead, such as a fraction's denominator, Tab moves to that slot first. A phrase of two or more words also offers **From your words**, which asks the [AI agent](../ai-assistant/README.md) to write it as math.

## Insert an equation

Press Ctrl M for an inline equation, or Ctrl Shift M for a display equation. Typing `$x^2$` also makes an inline equation, and `$ x^2 $` with spaces inside makes a display equation.

Type a name such as `alpha` or `arrow.r` and a space, and it becomes the symbol. A name and `(`, such as `frac(`, builds a fraction with places to fill. Esc opens a box to type the Typst directly.

## Number and label

![The settings of a display equation: Number all equations and Advanced Options](../../landing/src/lib/assets/showcase/docs/typst/equation-settings.png)

1. Hover a display equation and click its settings icon.
2. Turn on **Number all equations**. The label is under **Advanced Options**.

The switch applies to every equation in the document. A reference to an equation needs the numbering on. Type @ anywhere to reference it.

## Keyboard shortcuts

On macOS, use Cmd for Ctrl.

| Shortcut     | Action                                                |
| ------------ | ----------------------------------------------------- |
| Ctrl M       | Inline equation                                       |
| Ctrl Shift M | Display equation                                      |
| Tab          | Next empty slot, or symbol search, inside an equation |
| Ctrl Space   | Symbol search, inside an equation                     |
| Esc          | Type the Typst directly, inside an equation           |
| Shift Enter  | A new equation below, inside a display one            |
