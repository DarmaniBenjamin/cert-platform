"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { LABS, findLab } from "@/lib/netsim/labs";
import { checkLessonAnswer, lessonCorrection, parseLabTasks, parseLesson, publicSections } from "@/lib/lessons/content";
import { SNIPPETS, describeBlock, joinBlocks, moveBlock, splitBlocks } from "@/lib/lessons/editor";
import { LessonContent, TaskCard, type LessonApi, type LessonLabView } from "@/components/learning/lesson-content";
import { DeleteContentButton } from "@/components/admin/delete-content-button";

type LessonItem = {
  id: string;
  title: string;
  description: string | null;
  content: string;
  position: number;
  isPublished: boolean;
  contentFormat?: string | null;
  labId?: string | null;
  labObjectives?: string | null;
  labTasks?: string | null;
};

type LessonManagerProps = {
  courseId?: string;
  moduleId: string;
  initialLessons: LessonItem[];
};

type Draft = {
  title: string;
  description: string;
  content: string;
  rich: boolean;
  labId: string;
  labObjectives: string;
  labTasks: number[]; // 1-based task numbers
};

const EMPTY_DRAFT: Draft = { title: "", description: "", content: "", rich: true, labId: "", labObjectives: "", labTasks: [] };

function draftFrom(lesson: LessonItem): Draft {
  const spec = lesson.labId ? findLab(lesson.labId) : undefined;
  return {
    title: lesson.title,
    description: lesson.description ?? "",
    content: lesson.content,
    rich: lesson.contentFormat === "rich",
    labId: spec?.id ?? "",
    labObjectives: lesson.labObjectives ?? "",
    labTasks: spec ? parseLabTasks(lesson.labTasks, spec.tasks.length).map((index) => index + 1) : [],
  };
}

export function LessonManager({ courseId, moduleId, initialLessons }: LessonManagerProps) {
  const [lessons, setLessons] = useState(initialLessons);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [view, setView] = useState<"blocks" | "text" | "preview">("blocks");
  const [openBlock, setOpenBlock] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [updatingLessonId, setUpdatingLessonId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const spec = draft.labId ? findLab(draft.labId) : undefined;
  const blocks = useMemo(() => splitBlocks(draft.content), [draft.content]);
  const editingLesson = lessons.find((lesson) => lesson.id === editingId) ?? null;

  function update(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function setBlocks(next: string[]) {
    update({ content: joinBlocks(next) });
  }

  /** Insert after the block being edited, or at the end. */
  function insert(snippet: string) {
    // Give each new question its own fixed id.
    let text = snippet;
    if (text.includes("[question-id]")) {
      let n = 1;
      while (draft.content.includes(`[check-${n}]`)) n++;
      text = text.replace("[question-id]", `[check-${n}]`);
    }
    const at = openBlock === null ? blocks.length : openBlock + 1;
    const next = [...blocks.slice(0, at), text, ...blocks.slice(at)];
    setBlocks(next);
    setOpenBlock(at);
    setView("blocks");
  }

  function startEdit(lesson: LessonItem) {
    setEditingId(lesson.id);
    setDraft(draftFrom(lesson));
    setOpenBlock(null);
    setView("blocks");
    setError("");
    setMessage("");
  }

  function startNew() {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setOpenBlock(null);
    setError("");
    setMessage("");
  }

  async function uploadImage(file: File) {
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/admin/media", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Upload failed.");
      const caption = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
      insert(`![${caption}](${result.url})`);
      setMessage("Image uploaded — edit its caption in the block list.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const payload = {
      title: draft.title,
      description: draft.description,
      content: draft.content,
      contentFormat: draft.rich ? "rich" : null,
      labId: draft.labId || null,
      labObjectives: draft.labObjectives,
      labTasks: draft.labTasks,
    };

    try {
      const response = await fetch(`/api/admin/modules/${moduleId}/lessons`, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { ...payload, lessonId: editingId } : payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save lesson.");

      if (editingId) {
        setLessons((previous) => previous.map((item) => (item.id === editingId ? result.lesson : item)));
        setMessage("Lesson updated.");
      } else {
        setLessons((previous) => [...previous, result.lesson]);
        setEditingId(result.lesson.id);
        setMessage("Lesson saved as a draft. Preview it as a student before publishing.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function moveLesson(lessonId: string, direction: "up" | "down") {
    setUpdatingLessonId(lessonId);
    setError("");
    try {
      const response = await fetch(`/api/admin/modules/${moduleId}/lessons`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, move: direction }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to move lesson.");
      setLessons((items) => result.order.map((id: string, index: number) => ({ ...items.find((item) => item.id === id)!, position: index + 1 })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to move lesson.");
    } finally {
      setUpdatingLessonId(null);
    }
  }

  async function togglePublication(lesson: LessonItem) {
    setUpdatingLessonId(lesson.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/modules/${moduleId}/lessons`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: lesson.id, isPublished: !lesson.isPublished }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update publication status.");
      setLessons((previous) => previous.map((item) => (item.id === lesson.id ? result.lesson : item)));
      setMessage(result.lesson.isPublished ? `"${lesson.title}" is now live.` : `"${lesson.title}" has been unpublished.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setUpdatingLessonId(null);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-emerald-500";
  const tabClass = (active: boolean) =>
    `rounded-md px-4 py-1.5 text-xs font-semibold transition ${active ? "bg-primary text-primary-foreground" : "border border-border text-muted hover:text-foreground"}`;
  const previewHref = courseId && editingId ? `/admin/courses/${courseId}/preview?lesson=${editingId}` : null;

  return (
    <div className="mt-10 grid gap-8 xl:grid-cols-[1.4fr_1fr]">
      <section className="h-fit rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{editingId ? "Edit lesson" : "Create a lesson"}</h2>
            <p className="mt-2 text-sm text-muted">
              {editingId ? `Editing "${editingLesson?.title ?? draft.title}". Changes go live for students when you save a published lesson.` : "Add the teaching material for this module."}
            </p>
          </div>
          {editingId && (
            <button type="button" onClick={startNew} className="rounded-md border border-border px-4 py-2 text-xs font-medium hover:border-emerald-500/40">
              + New lesson
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <label className="block text-sm font-medium">
            Lesson title *
            <input required maxLength={150} className={inputClass} placeholder="Example: Understanding IPv4 Addresses" value={draft.title} onChange={(event) => update({ title: event.target.value })} />
          </label>

          <label className="block text-sm font-medium">
            Short description
            <input maxLength={300} className={inputClass} placeholder="A short introduction to this lesson" value={draft.description} onChange={(event) => update({ description: event.target.value })} />
          </label>

          <label className="flex items-start gap-3 rounded-xl border border-border p-4 text-sm">
            <input type="checkbox" className="mt-1" checked={draft.rich} onChange={(event) => update({ rich: event.target.checked })} />
            <span>
              <span className="font-medium">Interactive lesson format</span>
              <span className="mt-1 block text-xs leading-5 text-muted">
                Sections, images, notes, CLI examples, corrections and knowledge checks. Turn this off to show the content as plain text exactly as typed
                {editingLesson && editingLesson.contentFormat !== "rich" ? " (this lesson is currently plain text — check the preview before switching)" : ""}.
              </span>
            </span>
          </label>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Lesson content *</span>
              <div className="flex gap-2">
                <button type="button" className={tabClass(view === "blocks")} onClick={() => setView("blocks")}>
                  Blocks
                </button>
                <button type="button" className={tabClass(view === "text")} onClick={() => setView("text")}>
                  Text
                </button>
                <button type="button" className={tabClass(view === "preview")} onClick={() => setView("preview")}>
                  Preview
                </button>
              </div>
            </div>

            {view !== "preview" && draft.rich && (
              <div className="mt-3 flex flex-wrap gap-2">
                {SNIPPETS.map((snippet) => (
                  <button key={snippet.label} type="button" onClick={() => insert(snippet.text)} className="rounded-lg border border-border px-2.5 py-1 text-[0.6875rem] hover:border-emerald-500/50 hover:text-primary">
                    + {snippet.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInput.current?.click()}
                  className="rounded-lg border border-emerald-500/40 px-2.5 py-1 text-[0.6875rem] text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-300"
                >
                  {uploading ? "Uploading…" : "+ Upload image"}
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadImage(file);
                  }}
                />
                {spec &&
                  spec.tasks.map((task, index) => (
                    <button key={task.title} type="button" onClick={() => insert(`[task ${index + 1}]`)} className="rounded-lg border border-sky-500/40 px-2.5 py-1 text-[0.6875rem] text-sky-700 hover:bg-sky-500/10 dark:text-sky-300" title={task.title}>
                      + Task {index + 1}
                    </button>
                  ))}
              </div>
            )}

            {view === "text" || (view === "blocks" && !draft.rich) ? (
              <textarea
                required
                rows={18}
                className={`${inputClass} font-mono text-xs leading-6`}
                placeholder="Write the lesson material here..."
                value={draft.content}
                onChange={(event) => update({ content: event.target.value })}
              />
            ) : view === "blocks" ? (
              <BlockList
                blocks={blocks}
                openBlock={openBlock}
                onOpen={setOpenBlock}
                onChange={setBlocks}
              />
            ) : (
              <DraftPreview draft={draft} />
            )}
            {view === "blocks" && draft.rich && <input type="hidden" required value={draft.content} readOnly />}
          </div>

          <fieldset className="rounded-xl border border-border p-4">
            <legend className="px-1 text-sm font-medium">Interactive lab</legend>
            <select
              className={inputClass}
              value={draft.labId}
              onChange={(event) => {
                const next = findLab(event.target.value);
                update({ labId: event.target.value, labTasks: next ? next.tasks.map((_, index) => index + 1) : [] });
              }}
            >
              <option value="">No lab in this lesson</option>
              {LABS.map((lab) => (
                <option key={lab.id} value={lab.id}>
                  {lab.level} · {lab.topic} · {lab.title}
                </option>
              ))}
            </select>

            {spec && (
              <div className="mt-4 space-y-4">
                <p className="text-xs leading-5 text-muted">{spec.summary} The simulator appears beside the lesson; grading and the flag are the lab&apos;s own.</p>
                <label className="block text-sm font-medium">
                  Objectives (one per line)
                  <textarea rows={3} className={inputClass} placeholder={"Name the router and switch\nBring up the LAN gateway"} value={draft.labObjectives} onChange={(event) => update({ labObjectives: event.target.value })} />
                </label>
                <div>
                  <p className="text-sm font-medium">Tasks this lesson expects</p>
                  <div className="mt-2 space-y-2">
                    {spec.tasks.map((task, index) => {
                      const number = index + 1;
                      const checked = draft.labTasks.includes(number);
                      return (
                        <label key={task.title} className="flex items-start gap-2 text-xs">
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={checked}
                            onChange={() =>
                              update({ labTasks: checked ? draft.labTasks.filter((item) => item !== number) : [...draft.labTasks, number].sort((a, b) => a - b) })
                            }
                          />
                          <span>
                            <span className="font-medium">
                              {number}. {task.title}
                            </span>
                            <span className="block text-muted">{task.detail}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[0.6875rem] text-muted">Tasks not placed in the content with “+ Task N” are listed after the lesson. Unchecked tasks show as optional.</p>
                </div>
              </div>
            )}
          </fieldset>

          {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
          {message && <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="submit" disabled={saving || !draft.content.trim()} className="flex-1 rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
              {saving ? "Saving..." : editingId ? "Save changes" : "Save lesson draft"}
            </button>
            {previewHref && (
              <Link href={previewHref} target="_blank" className="rounded-md border border-border px-6 py-3 text-center text-sm font-semibold transition hover:border-emerald-500/40">
                Preview as student ↗
              </Link>
            )}
          </div>
        </form>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Lessons in this module</h2>
        <p className="mt-1 text-sm text-muted">
          {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"} created
        </p>
        {error && !editingId && <p className="mt-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}

        {lessons.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="font-medium">No lessons yet</p>
            <p className="mt-2 text-sm text-muted">Create your first lesson using the form.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {lessons.map((lesson, index) => {
              const lab = lesson.labId ? findLab(lesson.labId) : undefined;
              return (
                <article key={lesson.id} className={`rounded-2xl border bg-surface p-5 ${editingId === lesson.id ? "border-emerald-500/50" : "border-border"}`}>
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-sm font-bold text-emerald-600 dark:text-emerald-400">{index + 1}</div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold">{lesson.title}</h3>
                      <p className="mt-1 text-sm text-muted">{lesson.description || "No description added."}</p>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted">{lesson.content.length.toLocaleString()} characters</span>
                        <span className="rounded-md border border-border px-3 py-1 text-xs text-muted">{lesson.contentFormat === "rich" ? "Interactive" : "Plain text"}</span>
                        {lab && <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs text-sky-700 dark:text-sky-300">Lab: {lab.title}</span>}
                        {lesson.isPublished ? (
                          <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-600 dark:text-emerald-400">Published</span>
                        ) : (
                          <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-600 dark:text-amber-400">Draft</span>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" onClick={() => startEdit(lesson)} className="rounded-md border border-border px-5 py-2 text-xs font-semibold transition hover:border-emerald-500/50">
                          Edit
                        </button>
                        <button type="button" aria-label="Move lesson up" disabled={index === 0 || updatingLessonId !== null} onClick={() => moveLesson(lesson.id, "up")} className="rounded-md border border-border px-3 py-2 text-xs disabled:opacity-30">
                          ↑
                        </button>
                        <button type="button" aria-label="Move lesson down" disabled={index === lessons.length - 1 || updatingLessonId !== null} onClick={() => moveLesson(lesson.id, "down")} className="rounded-md border border-border px-3 py-2 text-xs disabled:opacity-30">
                          ↓
                        </button>
                        {courseId && (
                          <Link href={`/admin/courses/${courseId}/preview?lesson=${lesson.id}`} target="_blank" className="rounded-md border border-border px-5 py-2 text-xs font-semibold transition hover:border-emerald-500/50">
                            Preview ↗
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => togglePublication(lesson)}
                          disabled={updatingLessonId !== null}
                          className={`rounded-md px-5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            lesson.isPublished ? "border border-border text-foreground hover:border-red-500/50 hover:text-red-500" : "bg-primary text-primary-foreground hover:opacity-90"
                          }`}
                        >
                          {updatingLessonId === lesson.id ? "Updating..." : lesson.isPublished ? "Unpublish lesson" : "Publish lesson"}
                        </button>
                      </div>
                      <div className="mt-3">
                        <DeleteContentButton
                          endpoint={`/api/admin/modules/${moduleId}/lessons?lessonId=${encodeURIComponent(lesson.id)}`}
                          confirmMessage={`Delete lesson "${lesson.title}"?`}
                          onDeleted={() => {
                            setLessons((items) => items.filter((item) => item.id !== lesson.id));
                            if (editingId === lesson.id) startNew();
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function BlockList({ blocks, openBlock, onOpen, onChange }: { blocks: string[]; openBlock: number | null; onOpen: (index: number | null) => void; onChange: (blocks: string[]) => void }) {
  if (!blocks.length) {
    return <p className="mt-3 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">Add content with the buttons above, or switch to Text and type.</p>;
  }
  const iconButton = "rounded-md border border-border px-2 py-1 text-[0.6875rem] text-muted transition hover:border-emerald-500/50 hover:text-foreground disabled:opacity-30";
  return (
    <ol className="mt-3 space-y-2">
      {blocks.map((block, index) => {
        const info = describeBlock(block);
        const open = openBlock === index;
        return (
          <li key={index} className={`rounded-xl border ${open ? "border-emerald-500/50" : "border-border"} bg-background`}>
            <div className="flex items-center gap-2 px-3 py-2">
              <span className={`shrink-0 rounded-md px-2 py-0.5 text-[0.625rem] font-semibold ${info.kind === "Section" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-surface-secondary text-muted"}`}>{info.kind}</span>
              <button type="button" onClick={() => onOpen(open ? null : index)} className="min-w-0 flex-1 truncate text-left text-xs">
                {info.text || "(empty)"}
              </button>
              <button type="button" className={iconButton} disabled={index === 0} onClick={() => onChange(moveBlock(blocks, index, -1))} aria-label="Move up">
                ↑
              </button>
              <button type="button" className={iconButton} disabled={index === blocks.length - 1} onClick={() => onChange(moveBlock(blocks, index, 1))} aria-label="Move down">
                ↓
              </button>
              <button type="button" className={iconButton} onClick={() => onOpen(open ? null : index)} aria-label="Edit block">
                ✎
              </button>
              <button
                type="button"
                className={`${iconButton} hover:text-red-500`}
                onClick={() => {
                  onChange(blocks.filter((_, item) => item !== index));
                  onOpen(null);
                }}
                aria-label="Delete block"
              >
                ✕
              </button>
            </div>
            {open && (
              <textarea
                autoFocus
                rows={Math.min(14, Math.max(3, block.split("\n").length + 1))}
                className="w-full rounded-b-xl border-t border-border bg-surface-secondary/40 px-3 py-2 font-mono text-xs leading-6 outline-none"
                value={block}
                onChange={(event) => onChange(blocks.map((item, position) => (position === index ? event.target.value : item)))}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** What students will see, rendered from the unsaved draft (lab tasks shown, simulator in the full preview). */
function DraftPreview({ draft }: { draft: Draft }) {
  const sections = useMemo(() => publicSections(parseLesson(draft.content)), [draft.content]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [open, setOpen] = useState<number[]>(sections.map((_, index) => index));
  const spec = draft.labId ? findLab(draft.labId) : undefined;
  const lab: LessonLabView | null = spec
    ? { tasks: spec.tasks, progress: spec.tasks.map(() => false), required: draft.labTasks.map((n) => n - 1), started: false }
    : null;

  const api: LessonApi = {
    async check(questionId, value) {
      return checkLessonAnswer(draft.content, questionId, value);
    },
    async correction(correctionId) {
      return lessonCorrection(draft.content, correctionId);
    },
  };

  if (!draft.rich) {
    return (
      <div className="mt-3 rounded-2xl border border-border bg-background p-6">
        <div className="whitespace-pre-wrap text-sm leading-8 text-foreground/85">{draft.content.trim() || "Lesson content will be available soon."}</div>
      </div>
    );
  }

  return (
    <div className="mt-3 max-h-[70vh] space-y-3 overflow-y-auto rounded-2xl border border-border bg-background p-4">
      <LessonContent
        sections={sections}
        answers={answers}
        api={api}
        onCorrect={(id) => setAnswers((list) => [...list, id])}
        lab={lab}
        openSections={open}
        onToggleSection={(index) => setOpen((list) => (list.includes(index) ? list.filter((item) => item !== index) : [...list, index]))}
      />
      {spec && lab && lab.required.length > 0 && (
        <div className="space-y-2">
          {lab.required
            .filter((index) => !draft.content.match(new RegExp(`^\\[task\\s+${index + 1}\\]$`, "im")))
            .map((index) => (
              <TaskCard key={index} index={index} lab={lab} />
            ))}
        </div>
      )}
      <p className="text-center text-[0.6875rem] text-muted">Save, then use “Preview as student” to try the lab beside the lesson.</p>
    </div>
  );
}
