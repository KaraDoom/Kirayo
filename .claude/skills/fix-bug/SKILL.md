---
name: fix-bug
description: Use when something in Kirayo is broken, such as an error, crash, failing test, wrong result, slow page or flaky behaviour. Finds and proves the cause before changing code.
---

# Fix a bug

1. **Reproduce it.** Get the smallest reliable set of steps, and record the exact error. If you cannot reproduce it, add logging or ask for the missing detail. Do not ship a guess as a fix.
2. **Locate it.** Read the whole stack trace. Trace the bad value back to where it first becomes wrong. If it used to work, `git log` or `git bisect` will often find the change faster than reading code.
3. **Explain it.** Write one sentence: "X happens because Y." It must account for every symptom. If it leaves one out, keep looking.
4. **Write a failing test** that captures the bug, and watch it fail for the reason you gave. Where a test is impractical, keep the manual steps.
5. **Fix the cause** with the smallest change that removes it. A retry, a delay, a broad `catch` or an extra null check usually hides the cause. Use one only if it is the correct behaviour, and say why.
6. **Look for siblings.** Search for the same mistake elsewhere. Fix close copies, and report the others.
7. **Confirm it.** Run the new test, the affected tests and the original steps.

After two failed fixes, stop editing. Your explanation is probably wrong, so return to step 2 and test an assumption you have been taking for granted.

In the pull request, give the cause, the fix, and how you confirmed it.
