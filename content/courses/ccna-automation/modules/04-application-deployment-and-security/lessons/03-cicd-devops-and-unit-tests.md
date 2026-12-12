---
key: 4.3
title: CI/CD, DevOps and Python Unit Tests
description: The principles of DevOps, the stages of a CI/CD pipeline from commit to deployment, and how to write and run Python unit tests with unittest that a pipeline runs on every change.
objectives: 4.4, 4.5, 4.12
---

## DevOps

### Principles

**DevOps** brings development and operations together so software is delivered **faster and more reliably**. Its principles, often summarized as **CALMS**:

- **Culture**: shared responsibility, no "throw it over the wall".
- **Automation**: build, test and deployment done by pipelines, not people.
- **Lean**: small batches, remove waste.
- **Measurement**: monitor deployments, failures and recovery time.
- **Sharing**: knowledge and tools shared across teams.

Practices that follow: version control for everything, **continuous integration**, **continuous delivery/deployment**, infrastructure as code, automated testing, and monitoring with fast feedback.

? [a43-devops] Which is a core DevOps practice?
( ) Releasing large changes twice a year
(x) Automating build, test and deployment with pipelines
( ) Keeping developers and operations in separate teams with hand-offs
( ) Testing only in production

## The CI/CD Pipeline

### From commit to production

```walkthrough A change through a CI/CD pipeline
devices: GIT | CI SERVER | TEST | STAGING | PROD
---
at: GIT > CI SERVER
title: A developer pushes a commit
Trigger: webhook from GitHub/GitLab on push or merge request
text: Every change starts the pipeline automatically.
---
at: CI SERVER
title: Build
Stage: build (compile, install dependencies, build a Docker image)
text: If it doesn't build, the pipeline stops and the author is told within minutes.
---
at: CI SERVER > TEST
title: Test
Stage: unit tests, linting, security scans, integration tests
text: Continuous integration: every change is merged often and tested automatically, so problems are small and found early.
---
at: TEST > STAGING
title: Deploy to staging
Stage: deploy the same artifact to a production-like environment
text: Continuous delivery: the change is always ready to release; a person approves the final step.
---
at: STAGING > PROD
title: Release to production
Stage: deploy, then monitor; roll back automatically if health checks fail
text: Continuous deployment goes one step further: every change that passes the pipeline is released without a manual approval.
```

- **Continuous integration (CI)**: merge to the main branch often; every merge is built and tested automatically.
- **Continuous delivery (CD)**: every passing build is **ready** to deploy; release is a button press.
- **Continuous deployment**: every passing build **is** deployed automatically.

Tools: Jenkins, GitLab CI, GitHub Actions, Drone; pipelines are defined in files kept in the repository.

? [a43-cd] What is the difference between continuous delivery and continuous deployment?
(x) Continuous delivery keeps every passing build ready but releases it with a manual approval; continuous deployment releases it automatically
( ) Continuous delivery skips testing
( ) Continuous deployment only builds the code and never releases it
( ) There is no difference

## Unit Tests in Python

### unittest

A **unit test** checks one small unit of code, usually a function, in isolation. Python's built-in **unittest**:

- A test class inherits from `unittest.TestCase`.
- Each method whose name starts with `test` is a test.
- **Assertions** check results: `assertEqual`, `assertTrue`, `assertFalse`, `assertIn`, `assertRaises`.
- `setUp()` runs before **each** test to prepare data.

```python Unit tests for a VLAN validator
#! expect: Ran 4 tests
#! expect: OK
import unittest

def valid_vlan(vlan_id):
    if not isinstance(vlan_id, int):
        raise TypeError("VLAN ID must be an integer")
    return 1 <= vlan_id <= 4094 and vlan_id not in range(1002, 1006)

class TestValidVlan(unittest.TestCase):
    def test_normal_vlan(self):
        self.assertTrue(valid_vlan(10))

    def test_out_of_range(self):
        self.assertFalse(valid_vlan(4095))

    def test_reserved_token_ring_vlans(self):
        self.assertFalse(valid_vlan(1003))

    def test_rejects_text(self):
        with self.assertRaises(TypeError):
            valid_vlan("10")

unittest.main(argv=["tests"], exit=False, verbosity=2)
```

On your computer you'd run the tests with `python -m unittest` (or `pytest`, a popular alternative that uses plain `assert` statements). In a pipeline, a failing test stops the change from being deployed.

? [a43-assert] Which unittest assertion checks that calling a function raises an exception? = assertraises | assertRaises | self.assertRaises

? [a43-prefix] What must a unittest test method's name start with? = test | test_

## Lesson Summary

### What to remember

- **DevOps (CALMS)**: culture, automation, lean, measurement, sharing.
- Pipeline: commit → build → test → staging → production. **CI** = merge and test often; **delivery** = always releasable (manual release); **deployment** = automatic release.
- **unittest**: `TestCase` classes, `test*` methods, `assertEqual/True/False/In/Raises`, `setUp`; run with `python -m unittest`.
