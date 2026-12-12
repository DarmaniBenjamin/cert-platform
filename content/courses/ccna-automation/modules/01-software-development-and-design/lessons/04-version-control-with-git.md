---
key: 1.4
title: Version Control with Git
description: Why version control matters, Git's working directory, staging area and repository, and the commands the exam expects - clone, add, remove, commit, push, pull, branch, merge and resolving conflicts, and diff.
objectives: 1.7, 1.8
---

## Why Version Control

### History, collaboration, rollback

Version control records every change to a set of files: who changed what, when and why. For automation code and network configurations it gives:

- **History and accountability**: every change has an author and a message.
- **Rollback**: return to any earlier version.
- **Collaboration**: many people work at once on **branches**, then merge.
- **Review**: changes are proposed (pull requests) and reviewed before they're merged.

**Git** is distributed: every clone holds the **full history**, so you can work offline. GitHub, GitLab and Bitbucket host shared repositories.

## The Three Areas

### Working directory, staging area, repository

```text
 working directory  --git add-->  staging area  --git commit-->  local repository  --git push-->  remote
                    <--------------------------------------------- git pull (fetch + merge) <--
```

- **Working directory**: the files you edit.
- **Staging area** (index): the changes chosen for the next commit, with `git add`.
- **Repository**: the committed history, in the `.git` folder.

? [a14-stage] Which command moves a changed file into the staging area? = git add | add

## The Commands

### Everyday Git

```cli
$ git clone https://github.com/example/net-automation.git     copy a remote repository
$ git status                                                   what's changed and staged
$ git add backup.py                                            stage a file (git add . for all)
$ git rm old_script.py                                         delete a file and stage the deletion
$ git commit -m "Add nightly backup script"                    record the staged changes
$ git push origin main                                         send commits to the remote
$ git pull                                                     fetch and merge others' commits
$ git log --oneline                                            history
$ git diff                                                     unstaged changes (git diff --staged for staged)
```

### Branches and merging

```cli
$ git branch feature-vlan-audit          create a branch
$ git checkout feature-vlan-audit        switch to it (or: git switch feature-vlan-audit)
$ git checkout -b feature-vlan-audit     create and switch in one step
$ git merge feature-vlan-audit           (on main) merge the branch in
```

A **merge conflict** happens when two branches change the **same lines**. Git marks them in the file:

```text
<<<<<<< HEAD
standard_vlans = [10, 20, 30]
=======
standard_vlans = [10, 20, 40]
>>>>>>> feature-vlan-audit
```

Edit the file to the correct result, remove the markers, then `git add` and `git commit` to finish the merge.

? [a14-conflict] What causes a Git merge conflict?
( ) Two people commit on the same day
(x) Two branches change the same lines of the same file
( ) A file is renamed
( ) A branch has no commits

? [a14-switch] Which single command creates a branch called test and switches to it? = git checkout -b test | git switch -c test

? [a14-pull] git pull is a combination of which two operations?
(x) git fetch and git merge
( ) git add and git commit
( ) git clone and git push
( ) git status and git diff

## Lesson Summary

### What to remember

- Version control gives history, rollback, collaboration and review; Git is **distributed**.
- Working directory → `git add` → staging area → `git commit` → repository → `git push` → remote; `git pull` = fetch + merge.
- `clone`, `status`, `add`, `rm`, `commit -m`, `push`, `pull`, `log`, `diff`, `branch`, `checkout`/`switch`, `merge`.
- **Conflicts**: same lines changed on two branches; fix the file, remove the markers, `add`, `commit`.
