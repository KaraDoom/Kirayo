---
name: build-feature
description: Use when adding or changing behaviour in Kirayo, from a small option to a whole screen or endpoint. Covers scoping, building in slices, tests and proof that it works. For a defect, use fix-bug instead.
---

# Build a feature

## 1. Scope it

- State in one or two sentences what the user will be able to do when this is finished, and what is out of scope.
- Read the code the change touches, and one existing feature that resembles it. Follow its structure, naming and libraries.
- If the project has no pattern for this yet, pick the simplest conventional one for the stack. Name the choice in the pull request, because later work will copy it.
- Ask before you start only if two readings of the request would lead to different products. Otherwise choose one and say which.

## 2. Build in slices

- Get the thinnest version working from end to end first, then widen it. Do not finish one layer before the next exists.
- Validate input where it enters the system: forms, API handlers, webhooks, environment variables. Trust it after that.
- Enforce permissions on the server. Hiding a button is not access control.
- Handle the failure path of every network, database and file call. Show the user something they can act on, and never swallow an error silently.
- Add a dependency only when it replaces substantial code you would otherwise own. Check that it is maintained.
- Add an abstraction at the second or third real use, not in anticipation of one.
- Keep secrets out of the repository, which is public. Read them from the environment and list the names, without values, in `.env.example`.

## 3. Test it

- Test behaviour that would hurt if it broke: rules, calculations, permissions, data changes. Skip tests that only restate the implementation.
- Cover the normal case, the boundary, and one failure.
- For a data migration, run it on realistic data and confirm that it can be rolled back or safely re-run.

## 4. Prove it

- Run the project's formatter, linter, type checker and the affected tests.
- Run the app and use the feature as a user would. Passing tests do not show that a screen works.
- If the change is visible, follow the checks in the `clean-ui` skill.
- Read your own diff. Remove debug output, dead code and unrelated edits.

Report what you ran and what you saw. If something was not checked, say so.
