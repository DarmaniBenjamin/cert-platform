# PassPath course package format

Course packages live in `content/courses/<course-slug>/` and are imported from
**Admin → Import**. Everything is checked before anything is saved. New items
are created as unpublished drafts; items you have edited or published in the
admin are never overwritten; student records are never touched.

```
content/courses/<course-slug>/
  course.json
  modules/
    01-<name>/
      module.json
      questions.json            (optional question bank)
      lessons/
        01-<name>.md
        02-<name>.md
    02-<name>/
      ...
  media/                        (optional) images used by lessons
    <name>.svg / .png
  exams/                        (optional)
    exams.json                  timed mock exams
    questions-1-<name>.json     questions written for the exams (one or more files)
```

Folder and file name prefixes (`01-`, `02-` …) set the order.

## course.json

```json
{
  "slug": "ccna-networking-fundamentals",
  "name": "CCNA Fundamentals",
  "fullName": "CCNA Networking Fundamentals – Complete Beginner to CCNA 200-301",
  "provider": "Cisco",
  "category": "Networking",
  "level": "Beginner to Advanced",
  "description": "Two or three sentences.",
  "objectives": [
    { "code": "1.0", "title": "Network Fundamentals" },
    { "code": "1.1", "title": "Explain the role and function of network components" },
    { "code": "1.1.a", "title": "Routers" }
  ]
}
```

`slug` must equal the folder name. `"image"` is optional: the course logo, as a
path on the site (put the file in `public/`, e.g. `"/course-logos/ccnp-enterprise-core.svg"`)
or an `https://` address. It is set when the course is created, or later if the
course has no image yet; an image set in the admin is never replaced.

Domains (`1.0` … `6.0`) are listed as objectives
too, so a question's domain can be checked against its objective codes.
The price is never set by the importer.

## module.json

```json
{ "key": "m01", "title": "Introduction to Computer Networking", "description": "One sentence." }
```

`key` is permanent: it is how the importer recognises the module on later imports.

## Lesson files

A header between `---` lines, then the lesson content.

```
---
key: 1.1
title: What Is a Computer Network?
description: One sentence shown under the title.
lab: none
labTasks: all
objectives: 1.1.f, 1.1.g
labObjectives:
- One objective per line (only used when the lesson has a lab)
---

## First section
...
```

- `key` is permanent and unique in the course (e.g. `2.6`).
- `lab` is `none` or a lab id from the simulator catalogue (e.g. `basic-lan`).
- `labTasks` is `all` or task numbers such as `1, 2, 3`.
- `objectives` are codes from course.json (may be empty).

### Lesson content

- `## Section` starts a collapsible section; `### Heading` is a heading inside it.
- Plain paragraphs, `**bold**`, `` `code` ``, `- ` bullet lists (no numbered lists, no tables, no HTML).
- `> Note: text` highlighted note.
- `![Figure caption](/media/ID)` image, using an image uploaded in the lesson editor.
- `![Figure caption](media/name.svg)` image from the package's `media/` folder (PNG,
  JPEG, GIF, WebP or a plain SVG drawing with no scripts or links). The importer
  uploads it once and reuses it on later imports.
  Until the image exists, write `> [Diagram: description]` (the importer reminds you to replace it).
- ```` ```cli ```` … ```` ``` ```` terminal example.
- ```` ```correction Show correction ```` … ```` ``` ```` hidden until the student clicks.
- `[task 2]` live status of lab task 2 (only in lessons with a lab).
- `[drill mask, subnet-facts 5]` practice drill with freshly generated questions; 5 correct completes it.
  Kinds: `binary`, `mask`, `subnet-facts`, `hosts-needed`, `same-subnet`, `borrow-bits`, `eui64`,
  `link-local`, `compress`, `expand`, `ipv6-type`, or the groups `subnetting` and `ipv6`. Goal 1–20 (default 5).
- `[interactive NAME]` an interactive explainer or practice tool:
  `binary` (bit switches and target numbers), `anding` (address AND mask, bit by bit),
  `block-size` (step-by-step block-size walkthrough), `cheat-sheet` (the subnetting table, then
  writing it from memory), `guided` (subnet an address one step at a time with hints),
  `vlsm` (visual VLSM planner), `ipv6-prefix` (/48 into /64 subnets), and
  `speed` (timed rounds of 10 with a personal best). `speed` takes drill types:
  `[interactive speed mask, subnet-facts]`; with none it uses `subnetting`.

Knowledge checks:

```
? [unique-id] Question text = answer | another accepted answer

? [unique-id] Question text
( ) wrong option
(x) correct option
( ) wrong option
```

Rules the importer enforces:

- Every question has an id in square brackets: lowercase letters, numbers and
  hyphens, starting with a letter, unique within the lesson.
- A short answer is on the **same line** as the question, and each accepted
  answer is 6 words or fewer (it must be typed exactly, ignoring capitals).
- Question text must not contain ` = ` (that marks a short answer).
- Multiple choice options follow directly under the question, written `(x)` /
  `( )` with no `- ` in front, with **exactly one** `(x)`.
- Leave a blank line between blocks.

## questions.json (module question bank)

```json
[
  {
    "id": "m01-q01",
    "lesson": "1.2",
    "topic": "Network devices",
    "difficulty": "Beginner",
    "domain": "1.0",
    "objectives": ["1.1.a"],
    "question": "Question text",
    "options": [
      { "text": "Wrong", "correct": false },
      { "text": "Right", "correct": true }
    ],
    "explanation": "Why the right answer is right."
  }
]
```

- `id` is permanent and unique in the course.
- `difficulty` is Beginner, Intermediate or Advanced.
- `lesson` (optional) is a lesson key from this course.
- `domain` (optional) must match the objectives' domain.
- Exactly one option is correct.

## exams/ (mock exams)

`exams/questions*.json` (one file, or several such as one per exam domain) use
the same format as a module question bank. These
questions usually have no `lesson`, so they appear only in exams (the daily
review only asks about lessons a student has finished). Show device output in a
question by putting it between ``` lines inside the question text.

`exams/exams.json` lists the timed mock exams:

```json
[
  {
    "key": "ccna-full-exam",
    "title": "CCNA 200-301 Full Practice Exam",
    "description": "One or two sentences.",
    "questionCount": 100,
    "timeLimitMinutes": 120,
    "passingScore": 82,
    "domains": { "1.0": 20, "2.0": 20, "3.0": 25, "4.0": 10, "5.0": 15, "6.0": 10 },
    "labs": ["exam-access-layer", "exam-ospf"],
    "labCount": 1
  }
]
```

- An exam's pool is every question in the course (module banks and the exam
  bank) whose objectives fall in one of its `domains`.
- Each sitting draws `questionCount` questions at random, split between the
  domains by their shares. Use one domain (`{ "3.0": 1 }`) for a topic exam.
- `timeLimitMinutes` is optional; leave it out for an untimed exam.
- `labs` (optional) lists exam labs from `lib/netsim/exam-labs.ts`: simulations
  shown after the questions, with no hints, marked when the exam is submitted.
  Each lab task is worth one mark. A lab's domain must be one of the exam's
  `domains`. Each sitting draws `labCount` of them (default: all), from
  different domains where possible. Exam labs always follow the package on
  re-import; the first time an exam gets labs it also takes the package's
  `questionCount` and `timeLimitMinutes`.
- `difficulty` (optional): `"Advanced"` (or a list such as `["Intermediate", "Advanced"]`)
  limits a hard exam to questions of those difficulties.
- `topics` (optional): a list of question topics, such as `["Longest prefix match", "Administrative distance"]`,
  limits the exam to questions with those topics (a drill on one skill).
- New questions in an exam's domains (and difficulty and topics) join it on later imports.
  Exams are imported as drafts like everything else.
