---
name: clean-ui
description: Use when building, changing or reviewing any Kirayo screen, component, form or style. Sets the everyday rules for a clean, consistent, accessible interface and the checks to run before it is done.
---

# Clean UI

These are the everyday rules. If they are available, use `hallmark` to design a new page from scratch, `unslop` to rework a screen that looks generic, and `web-motion` for animation. Kirayo's existing design wins over a general rule in any skill.

## Before you write markup

- Name the one thing the user came to this screen to do. It gets the strongest visual weight, and everything else is quieter.
- Look for an existing component first. Extend it rather than making a near copy.
- Use the project's design tokens for colour, spacing, type, radius and shadow. If none exist, define a small set in one place before styling the first screen.

## Layout and style

- Use one spacing scale, such as 4, 8, 12, 16, 24, 32, 48. Put related things close together and unrelated things further apart. Reach for space before a border or a card.
- Use few type sizes, and make hierarchy with size, weight and colour together. Keep body text at 16px or more and long text near 65 characters a line.
- Use mostly neutral colours and one accent, kept for actions and selection. Reserve red, amber and green for status.
- Align to shared edges. Right-align numbers in tables and use tabular figures.
- Leave out decoration that carries no meaning: gradients, glows, cards inside cards, emoji used as icons.

## Words

- Label a button with its action, such as "Save changes" and not "Submit".
- An error says what happened and what to do next, beside the thing that caused it.
- Use the same word for the same thing on every screen.

## States

Design each state that can occur: loading, empty, error, partial, success, disabled, and very long or very short content. An empty state says what belongs there and offers the first action. Keep the layout still while data loads. Keep what the user typed when a form fails. Confirm destructive actions, or offer undo.

## Accessibility

- Use real elements: `button` for actions, `a` for navigation, a `label` for each input, headings in order.
- Everything works by keyboard, with a visible focus ring. A dialog holds focus and returns it on close.
- Contrast is at least 4.5:1 for text, and 3:1 for large text and control boundaries. Never signal by colour alone.
- Touch targets are about 44px. Icon-only buttons have an accessible name. Images have `alt` text, which is empty when decorative.
- Respect `prefers-reduced-motion`.

## Before it is done

Run the app and take screenshots. Do not judge a screen from its code.

1. View it at about 375, 768 and 1440 pixels wide. Nothing overflows, overlaps or scrolls sideways.
2. Trigger the loading, empty and error states, and try long content.
3. Complete the main task using only the keyboard.
4. Check dark mode if the project has it.
5. Check that the browser console has no new errors.
6. Compare it with a neighbouring screen. Spacing, type and controls should match.

Fix what you find, look again, and include the screenshots when you report.
