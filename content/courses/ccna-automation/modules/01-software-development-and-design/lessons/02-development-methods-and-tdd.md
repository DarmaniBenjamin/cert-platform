---
key: 1.2
title: Development Methods and Test-Driven Development
description: Waterfall, agile and lean compared, and test-driven development's red-green-refactor cycle, with a test written before the code it checks.
objectives: 1.3, 1.4
---

## How Software Gets Built

### Three methods

| Method | How it works | Good for | Weakness |
|---|---|---|---|
| **Waterfall** | Phases in strict order: requirements, design, build, test, deploy, maintain. Each finishes before the next starts | Fixed, well-understood requirements | Changes are expensive; users see the product only at the end |
| **Agile** | Short **iterations** (sprints, often 2 weeks) each delivering working software; continuous feedback; Scrum and Kanban are agile frameworks | Changing requirements | Needs constant involvement from users |
| **Lean** | From manufacturing: eliminate **waste** (unused features, waiting, hand-offs), deliver fast, build in quality | Efficiency, small teams | Requires discipline to decide what's waste |

Agile's **Scrum** uses roles (product owner, scrum master, developers), a **backlog** of work, **sprints**, and short daily stand-ups. **Kanban** visualizes work on a board (to do, doing, done) and limits work in progress.

? [a12-waterfall] Which method completes each phase, such as design, before the next one starts? = waterfall

? [a12-agile] A team delivers working software every two weeks and changes priorities after each delivery based on feedback. Which method is this?
( ) Waterfall
(x) Agile
( ) Lean manufacturing
( ) V-model

## Test-Driven Development

### Red, green, refactor

In **TDD**, you write the **test first**, then just enough code to pass it:

1. **Red**: write a test for the next small piece of behaviour. Run it: it **fails**, because the code doesn't exist yet.
2. **Green**: write the simplest code that makes the test **pass**.
3. **Refactor**: clean up the code, re-running the tests to prove nothing broke.

Repeat for the next behaviour. The tests double as documentation, catch regressions when code changes later, and force small, testable functions.

```python Red, then green
#! expect: OK
import unittest

# Step 2 (green): the code, written after the test below failed
def prefix_to_mask(prefix):
    bits = (0xFFFFFFFF << (32 - prefix)) & 0xFFFFFFFF
    return ".".join(str((bits >> shift) & 255) for shift in (24, 16, 8, 0))

# Step 1 (red): the tests, written first
class TestPrefixToMask(unittest.TestCase):
    def test_slash_24(self):
        self.assertEqual(prefix_to_mask(24), "255.255.255.0")

    def test_slash_30(self):
        self.assertEqual(prefix_to_mask(30), "255.255.255.252")

    def test_slash_0(self):
        self.assertEqual(prefix_to_mask(0), "0.0.0.0")

unittest.main(argv=["x"], exit=False, verbosity=2)
```

Break the function (change `24` to `16` inside it) and run again to see the tests go red.

? [a12-tdd-first] In test-driven development, what do you write first? = the test | a test | test | a failing test

? [a12-refactor] What happens in the refactor step of TDD?
( ) New features are added without tests
(x) The code is cleaned up while the tests keep passing
( ) The tests are deleted
( ) The code is deployed to production

## Lesson Summary

### What to remember

- **Waterfall**: sequential phases. **Agile**: short iterations, feedback (Scrum, Kanban). **Lean**: remove waste.
- **TDD**: red (failing test first), green (simplest passing code), refactor (clean up, tests still pass).
- Tests catch regressions, document behaviour and push you towards small functions.
