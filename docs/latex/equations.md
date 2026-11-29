---
description: Type LaTeX math and see it typeset, find symbols by name, and number, label and reference equations.
order: 2
---

# Equations

Type math as you would in LaTeX and see it typeset as you go.

![An equation being edited, with the math toolbar and the symbol search open](../../landing/src/lib/assets/showcase/docs/latex/math-toolbar.png)

1. **Math toolbar.** Shows while the cursor is in an equation: Greek letters, operators, arrows, brackets, matrices and environments.
2. **Symbol search.** Press Tab or Ctrl Space in an equation and type a name or what the symbol means, such as `not eq` or `arrow right`. With an empty slot ahead, such as a fraction's denominator, Tab moves to that slot first. A phrase of two or more words also offers **From your words**, which asks the [AI agent](../ai-assistant/README.md) to write it as math. Turn it off in Preferences › Spelling & Grammar › Proofread with AI › Math from natural language suggestions.

## Insert an equation

Press Ctrl M for an inline equation, or Ctrl Shift M for a display equation. Typing `$x^2$` also makes an inline equation. In an empty paragraph `$$` opens a display equation.

Type a command and press Space: `\frac` becomes a fraction with places to fill. Your own `\newcommand` macros show as they print.

If a symbol needs a package missing from your preamble, the source editor underlines it. Hover it and click **Add \usepackage{...}** to load the package.

## Number and label

![The settings of a display equation, with Numbered turned on](../../landing/src/lib/assets/showcase/docs/latex/equation-settings.png)

1. Hover a display equation and click its settings icon.
2. Turn on **Numbered**.

Type @ anywhere to reference the equation. Its label is under **Advanced Options**: rename it and every reference follows. In an equation of several lines, each line has its own label.

## Change the formula type

![The equation's right-click menu with the Formula Type submenu](../../landing/src/lib/assets/showcase/docs/latex/formula-type.png)

Right-click an equation for **Formula Type**: Single Line (`equation`), Aligned Lines (`align`), Centered Lines (`gather`) or Split Long Formula (`multline`).

The same menu converts between inline and display, and **Copy As** copies the equation as LaTeX, Typst or MathML.

## Keyboard shortcuts

On macOS, use Cmd for Ctrl.

| Shortcut     | Action                                                |
| ------------ | ----------------------------------------------------- |
| Ctrl M       | Inline equation                                       |
| Ctrl Shift M | Display equation                                      |
| Tab          | Next empty slot, or symbol search, inside an equation |
| Ctrl Space   | Symbol search, inside an equation                     |
| Shift Enter  | A new equation below, inside a display one            |
