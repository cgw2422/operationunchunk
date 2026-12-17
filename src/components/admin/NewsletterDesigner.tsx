"use client";
// Visual newsletter designer: block palette, sortable canvas, per-block settings, undo/redo,
// autosave, live desktop/mobile email preview, plain text, HTML export, approval.
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BLOCKS, BLOCK_MAP, PALETTE_SWATCHES, STYLE_FIELDS, makeBlock, type BlockStyle, type FieldDef, type NewsletterBlock } from "@/shared/newsletter";
import { newBlockId } from "@/shared/blocks";
import { saveIssueAction, previewIssueAction, beehiivSyncAction, publishWebAction, beehiivEditorLinkAction, unpublishWebAction, reopenIssueAction, saveTemplateFromIssueAction, saveReusableBlockAction, saveTemplateAction, previewTemplateAction } from "@/app/admin/newsletters/actions";
import { RichText } from "./RichText";
import { MissionReportPanel } from "./MissionReportPanel";
import { ImageField } from "./MediaPicker";
import { Alert, Badge, cx } from "@/components/ui";
import { ConfirmButton, CopyButton, Modal, SubmitButton } from "@/components/ui/client";
import { STATUS_TONE } from "./ui";

export interface DesignerDoc { title: string; subject: string; previewText: string | null; issueDate: string; coverImageId: string | null; blocks: NewsletterBlock[] }
export interface RefItem { id: string; title: string; status?: string; isPublished?: boolean }
type Problem = { blockId: string; level: "warning" | "blocker"; message: string };

interface Props {
  mode: "issue" | "template";
  id: string;
  issueNumber?: number;
  status?: string;
  initial: DesignerDoc;
  refs: Record<string, RefItem>;
  reusable: { id: string; name: string; block: NewsletterBlock }[];
  canApprove?: boolean;
  templateMeta?: { name: string; description: string | null };
  welcome?: boolean;
  /** Issue publishing state (Beehiiv draft + website archive). */
  publish?: PublishState;
}

export interface PublishState {
  beehiivReady: boolean;
  beehiivPostId: string | null;
  beehiivEditorUrl: string | null;
  beehiivSyncedAt: string | null;
  beehiivPostStatus: string | null;
  webPublishedAt: string | null;
  archiveUrl: string | null;
  isDevSeed: boolean;
}

const GROUPS = ["Layout", "Text", "Articles", "Progress", "Life", "Faith", "Media", "Future"] as const;

export function NewsletterDesigner({ mode, id, issueNumber, status = "DRAFT", initial, refs: initialRefs, reusable, canApprove, templateMeta, welcome = false, publish }: Props) {
  const fileBase = welcome ? "welcome-email" : mode === "template" ? "newsletter-template" : `daily-unchunk-${String(issueNumber).padStart(3, "0")}`;
  const router = useRouter();
  const locked = mode === "issue" && status !== "DRAFT";
  const [doc, setDoc] = useState<DesignerDoc>(initial);
  const [tpl, setTpl] = useState(templateMeta ?? { name: "", description: null });
  const [refs, setRefs] = useState(initialRefs);
  const [selected, setSelected] = useState<string | null>(initial.blocks[0]?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<{ at?: string; error?: string; saving?: boolean }>({});
  const [past, setPast] = useState<DesignerDoc[]>([]);
  const [future, setFuture] = useState<DesignerDoc[]>([]);
  const lastPush = useRef<{ key: string; t: number }>({ key: "", t: 0 });
  const [view, setView] = useState<"design" | "preview">(locked ? "preview" : "design");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [preview, setPreview] = useState<{ html?: string; text?: string; problems?: Problem[]; error?: string; loading?: boolean }>({});
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const seq = useRef(0);

  // ── history ──
  const change = useCallback((fn: (d: DesignerDoc) => DesignerDoc, coalesceKey = "") => {
    if (locked) return;
    setDoc((cur) => {
      const now = Date.now();
      const coalesce = coalesceKey && lastPush.current.key === coalesceKey && now - lastPush.current.t < 1000;
      if (!coalesce) { setPast((p) => [...p.slice(-60), cur]); setFuture([]); }
      lastPush.current = { key: coalesceKey, t: now };
      return fn(cur);
    });
    setDirty(true);
  }, [locked]);
  const undo = useCallback(() => {
    setPast((p) => {
      if (!p.length) return p;
      const prev = p[p.length - 1];
      setDoc((cur) => { setFuture((f) => [cur, ...f]); return prev; });
      setDirty(true);
      return p.slice(0, -1);
    });
  }, []);
  const redo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f;
      const next = f[0];
      setDoc((cur) => { setPast((p) => [...p, cur]); return next; });
      setDirty(true);
      return f.slice(1);
    });
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(".ProseMirror")) return; // TipTap has its own undo
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [undo, redo]);

  const setBlocks = (fn: (b: NewsletterBlock[]) => NewsletterBlock[], key = "") => change((d) => ({ ...d, blocks: fn(d.blocks) }), key);
  const updateBlock = (bid: string, patch: Partial<NewsletterBlock>, key = "") => setBlocks((all) => all.map((b) => (b.id === bid ? { ...b, ...patch } : b)), key);

  // ── save ──
  const payload = useMemo(() => ({ ...doc, previewText: doc.previewText || null }), [doc]);
  const save = useCallback(async (revision = false) => {
    if (locked) return true;
    const my = ++seq.current;
    setSaveState((s) => ({ ...s, saving: true }));
    const r = mode === "issue" ? await saveIssueAction(id, payload, { revision }) : await saveTemplateAction(id, { name: tpl.name, description: tpl.description, subject: doc.subject, previewText: doc.previewText, blocks: doc.blocks });
    if (my !== seq.current && !revision) return r.ok;
    if (r.ok) { setDirty(false); setSaveState({ at: r.savedAt }); } else setSaveState({ error: r.error });
    return r.ok;
  }, [locked, mode, id, payload, tpl, doc]);
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { void save(false); }, 2500);
    return () => clearTimeout(t);
  }, [dirty, payload, tpl, save]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // ── preview ──
  const loadPreview = useCallback(async () => {
    setPreview((p) => ({ ...p, loading: true, error: undefined }));
    const r = mode === "issue" ? await previewIssueAction(id, payload) : await previewTemplateAction({ subject: doc.subject, previewText: doc.previewText, blocks: doc.blocks, kind: welcome ? "welcome" : "issue" });
    setPreview(r.ok ? { html: r.html, text: r.text, problems: r.problems } : { error: r.error });
  }, [mode, id, payload, doc, welcome]);
  useEffect(() => { if (view === "preview") void loadPreview(); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Runs a publishing step on the latest saved content. */
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => {
    setMsg({});
    if (dirty && !(await save(true))) return setMsg({ error: "Fix the save error first." });
    const r = await fn();
    if (r.ok) { setMsg({ ok: r.message }); router.refresh(); } else setMsg({ error: r.error });
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    setBlocks((b) => arrayMove(b, b.findIndex((x) => x.id === e.active.id), b.findIndex((x) => x.id === e.over!.id)));
  };
  const addBlock = (b: NewsletterBlock) => {
    const at = selected ? doc.blocks.findIndex((x) => x.id === selected) + 1 : doc.blocks.length;
    setBlocks((all) => [...all.slice(0, at), b, ...all.slice(at)]);
    setSelected(b.id);
    setPaletteOpen(false);
  };
  const sel = doc.blocks.find((b) => b.id === selected) ?? null;
  const problemsFor = (bid: string) => (preview.problems ?? []).filter((p) => p.blockId === bid);
  const blockerCount = (preview.problems ?? []).filter((p) => p.level === "blocker").length;

  const download = (content: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      {/* toolbar */}
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-bone/95 px-4 py-2 text-sm backdrop-blur sm:-mx-8 sm:px-8">
        {mode === "issue" && <Badge tone={STATUS_TONE[status] ?? "stone"}>{status.toLowerCase()}</Badge>}
        {!locked && <span aria-live="polite" className="text-stone-700">{saveState.saving ? "Saving…" : saveState.error ? <span className="text-danger">⚠ {saveState.error}</span> : dirty ? "Unsaved changes" : saveState.at ? `Saved ${new Date(saveState.at).toLocaleTimeString()}` : "All changes saved"}</span>}
        {locked && <span className="text-stone-700">🔒 {publish?.webPublishedAt ? "Published on the website, so the content is locked. Unpublish it from the website to edit." : "Approved content is locked. Reopen to edit."}</span>}
        <span className="flex-1" />
        {!locked && <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={undo} disabled={!past.length} aria-label="Undo">↶ Undo</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={redo} disabled={!future.length} aria-label="Redo">↷ Redo</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void save(true)}>Save Draft</button>
        </>}
        {(
          <div role="tablist" aria-label="View" className="flex rounded border border-stone-300">
            <button role="tab" aria-selected={view === "design"} type="button" disabled={locked} className={cx("px-3 py-1", view === "design" && "bg-charcoal text-bone")} onClick={() => setView("design")}>Design</button>
            <button role="tab" aria-selected={view === "preview"} type="button" className={cx("px-3 py-1", view === "preview" && "bg-charcoal text-bone")} onClick={() => setView("preview")}>Preview Newsletter</button>
          </div>
        )}
      </div>

      {mode === "issue" && publish && canApprove && (
        <PublishPanel id={id} status={status} locked={locked} p={publish} pending={pending} run={run} onPreview={() => setView("preview")} onSave={() => void save(true)} />
      )}
      {msg.ok && <Alert tone="success">{msg.ok}</Alert>}
      {msg.error && <Alert tone="error">{msg.error}</Alert>}

      {view === "design" && (
        <div className="grid gap-4 xl:grid-cols-[14rem_minmax(0,1fr)_22rem]">
          {/* palette */}
          <aside aria-label="Block palette" className={cx("panel max-h-[75vh] overflow-y-auto p-3 xl:block", paletteOpen ? "block" : "hidden")}>
            <h2 className="mb-2 font-heading font-extrabold">Add a block</h2>
            {GROUPS.map((g) => (
              <div key={g} className="mb-3">
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-700">{g}</h3>
                <ul className="space-y-1">
                  {BLOCKS.filter((b) => b.group === g).map((b) => (
                    <li key={b.type}><button type="button" title={b.description} onClick={() => addBlock(makeBlock(b.type))} className="w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100 focus-visible:bg-stone-100">+ {b.label}</button></li>
                  ))}
                </ul>
              </div>
            ))}
            {reusable.length > 0 && (
              <div className="mb-3">
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-700">Saved blocks</h3>
                <ul className="space-y-1">{reusable.map((r) => <li key={r.id}><button type="button" onClick={() => addBlock({ ...structuredClone(r.block), id: newBlockId(), data: null })} className="w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100">★ {r.name}</button></li>)}</ul>
              </div>
            )}
          </aside>

          {/* canvas */}
          <div className="min-w-0 space-y-3">
            <div className="panel grid gap-3 p-4 sm:grid-cols-2">
              {mode === "template" ? (
                <>
                  <div className="field"><label className="label" htmlFor="nd-tname">Template name</label><input id="nd-tname" className="input" value={tpl.name} onChange={(e) => { setTpl({ ...tpl, name: e.target.value }); setDirty(true); }} /></div>
                  <div className="field"><label className="label" htmlFor="nd-tdesc">Description</label><input id="nd-tdesc" className="input" value={tpl.description ?? ""} onChange={(e) => { setTpl({ ...tpl, description: e.target.value }); setDirty(true); }} /></div>
                </>
              ) : (
                <>
                  <div className="field"><label className="label" htmlFor="nd-title">Internal title</label><input id="nd-title" className="input" value={doc.title} onChange={(e) => change((d) => ({ ...d, title: e.target.value }), "title")} /></div>
                  <div className="field"><label className="label" htmlFor="nd-date">Issue date</label><input id="nd-date" type="date" className="input" value={doc.issueDate} onChange={(e) => change((d) => ({ ...d, issueDate: e.target.value }), "date")} /></div>
                </>
              )}
              <div className="field sm:col-span-2"><label className="label" htmlFor="nd-subj">Subject line</label><input id="nd-subj" className="input" maxLength={200} value={doc.subject} onChange={(e) => change((d) => ({ ...d, subject: e.target.value }), "subject")} /><p className="hint">{doc.subject.length}/200 · aim for under 60 characters.</p></div>
              <div className="field sm:col-span-2"><label className="label" htmlFor="nd-pre">Preview text</label><input id="nd-pre" className="input" maxLength={300} value={doc.previewText ?? ""} onChange={(e) => change((d) => ({ ...d, previewText: e.target.value }), "pre")} /><p className="hint">Shown after the subject in most inboxes.</p></div>
              {mode === "issue" && <div className="sm:col-span-2"><ImageField label="Cover image (1200×630, for the archive and social)" value={doc.coverImageId} onChange={(v) => change((d) => ({ ...d, coverImageId: v }))} /></div>}
            </div>

            <div className="flex items-center gap-2">
              <h2 className="font-heading text-lg font-extrabold">Blocks {issueNumber ? <span className="text-stone-700">· Issue #{String(issueNumber).padStart(3, "0")}</span> : null}</h2>
              <span className="flex-1" />
              <button type="button" className="btn btn-outline btn-sm xl:hidden" onClick={() => setPaletteOpen((o) => !o)} aria-expanded={paletteOpen}>{paletteOpen ? "Close palette" : "+ Add block"}</button>
            </div>
            {doc.blocks.length === 0 && <p className="panel p-6 text-center text-sm text-stone-700">Empty. Add blocks from the palette.</p>}
            <DndContext id="newsletter-canvas" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={doc.blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                <ol className="space-y-2" aria-label="Newsletter blocks">
                  {doc.blocks.map((b, i) => (
                    <CanvasItem key={b.id} b={b} i={i} count={doc.blocks.length} active={selected === b.id} refs={refs} problems={problemsFor(b.id)}
                      onSelect={() => setSelected(b.id)}
                      onMove={(dlt) => setBlocks((all) => arrayMove(all, i, i + dlt))}
                      onDuplicate={() => { const c = { ...structuredClone(b), id: newBlockId() }; setBlocks((all) => [...all.slice(0, i + 1), c, ...all.slice(i + 1)]); setSelected(c.id); }}
                      onRemove={() => { setBlocks((all) => all.filter((x) => x.id !== b.id)); if (selected === b.id) setSelected(null); }}
                      onToggleHidden={() => updateBlock(b.id, { style: { ...b.style, hidden: !b.style.hidden } })} />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          </div>

          {/* settings */}
          <aside aria-label="Block settings" className="panel max-h-[80vh] space-y-3 overflow-y-auto p-4">
            {!sel ? <p className="text-sm text-stone-700">Select a block to edit its content and style.</p> : (
              <BlockSettings key={sel.id} b={sel} refs={refs} setRefs={setRefs}
                onProps={(props, key) => updateBlock(sel.id, { props: { ...sel.props, ...props } }, key)}
                onStyle={(style, key) => updateBlock(sel.id, { style: { ...sel.style, ...style } }, key)} />
            )}
            {sel && <SaveReusable block={sel} />}
          </aside>
        </div>
      )}

      {view === "preview" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Device" className="flex rounded border border-stone-300 text-sm">
                <button type="button" aria-pressed={device === "desktop"} className={cx("px-3 py-1", device === "desktop" && "bg-charcoal text-bone")} onClick={() => setDevice("desktop")}>Desktop</button>
                <button type="button" aria-pressed={device === "mobile"} className={cx("px-3 py-1", device === "mobile" && "bg-charcoal text-bone")} onClick={() => setDevice("mobile")}>Mobile</button>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void loadPreview()} disabled={preview.loading}>{preview.loading ? "Refreshing…" : "Refresh preview"}</button>
            </div>
            <div className="rounded border border-stone-200 bg-stone-100 p-2 text-sm"><strong>{doc.subject}</strong>{doc.previewText ? <span className="text-stone-700"> — {doc.previewText}</span> : null}</div>
            {preview.error && <Alert tone="error">{preview.error}</Alert>}
            {preview.html ? (
              <div className="flex justify-center rounded border border-stone-200 bg-[#e9e4d8] p-3">
                <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[80vh] border-0 bg-white shadow" style={{ width: device === "desktop" ? 680 : 380, maxWidth: "100%" }} />
              </div>
            ) : !preview.error && <p className="text-sm text-stone-700">Loading preview…</p>}
            {preview.text && (
              <details className="panel p-3"><summary className="cursor-pointer font-semibold">Plain-text version</summary><pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap text-xs">{preview.text}</pre></details>
            )}
          </div>
          <aside className="space-y-4">
            <section className="panel space-y-2 p-4" aria-label="Checks">
              <h2 className="font-heading font-extrabold">Checks</h2>
              {(preview.problems ?? []).length === 0 ? <p className="text-sm">✅ No problems found.</p> : (
                <ul className="space-y-1 text-sm">{(preview.problems ?? []).map((p, i) => <li key={i} className={p.level === "blocker" ? "text-danger" : "text-stone-700"}>{p.level === "blocker" ? "⛔" : "ℹ️"} {p.message}</li>)}</ul>
              )}
            </section>
            {preview.html && (
              <section className="panel space-y-2 p-4" aria-label="Export">
                <h2 className="font-heading font-extrabold">{mode === "issue" ? "Manual export (backup)" : "Export"}</h2>
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={preview.html} label="Copy HTML" />
                  <CopyButton text={preview.text ?? ""} label="Copy plain text" />
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => download(preview.html!, `${fileBase}.html`, "text/html")}>Download HTML</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => download(preview.text ?? "", `${fileBase}.txt`, "text/plain")}>Download text</button>
                </div>
                {mode === "issue" && <p className="hint">Backup if Beehiiv&apos;s API isn&apos;t available: paste this HTML into a Beehiiv post (as an HTML snippet).</p>}
                {welcome && <p className="hint">Paste this into your email platform&apos;s welcome email settings (in Beehiiv: Settings → Welcome email). Beehiiv&apos;s API doesn&apos;t manage welcome emails, so this step is manual.</p>}
              </section>
            )}
            {!locked && mode === "issue" && <SaveAsTemplate issueId={id} beforeSave={() => save(true)} />}
          </aside>
        </div>
      )}
    </div>
  );
}

function summary(b: NewsletterBlock, refs: Record<string, RefItem>): string {
  const p = b.props;
  const ids = (p.articleIds as string[] | undefined) ?? [];
  if (ids.length) return ids.map((i) => refs[i]?.title ?? "(missing article)").join(", ");
  if (typeof p.heading === "string" && p.heading) return p.heading;
  if (typeof p.html === "string" && p.html) return p.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
  if (typeof p.reference === "string") return p.reference;
  if (typeof p.label === "string") return p.label;
  if (typeof p.title === "string") return p.title;
  return "";
}

function CanvasItem({ b, i, count, active, refs, problems, onSelect, onMove, onDuplicate, onRemove, onToggleHidden }: {
  b: NewsletterBlock; i: number; count: number; active: boolean; refs: Record<string, RefItem>; problems: Problem[];
  onSelect: () => void; onMove: (d: number) => void; onDuplicate: () => void; onRemove: () => void; onToggleHidden: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: b.id });
  const def = BLOCK_MAP[b.type];
  const unpublished = ((b.props.articleIds as string[] | undefined) ?? []).filter((id) => refs[id] && refs[id].status && refs[id].status !== "PUBLISHED");
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cx("panel flex items-stretch gap-2 p-2", active && "ring-2 ring-signal", isDragging && "opacity-70", b.style.hidden && "opacity-60")}>
      <button type="button" className="cursor-grab px-1 text-stone-700" aria-label={`Drag ${def?.label ?? b.type}`} {...attributes} {...listeners}>⠿</button>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left" aria-pressed={active}>
        <span className="block text-xs font-bold uppercase tracking-wider text-mission">{def?.label ?? b.type}{b.style.hidden ? " · hidden" : ""}</span>
        <span className="block truncate text-sm">{summary(b, refs) || <span className="text-stone-700">—</span>}</span>
        {unpublished.length > 0 && <span className="block text-xs text-danger">⚠ {unpublished.length} unpublished article{unpublished.length > 1 ? "s" : ""} — blocks approval</span>}
        {def?.gatedBy && <span className="block text-xs text-danger">Future feature — disabled</span>}
        {problems.map((p, k) => <span key={k} className={cx("block text-xs", p.level === "blocker" ? "text-danger" : "text-stone-700")}>{p.message}</span>)}
      </button>
      <div className="flex shrink-0 items-start gap-1 text-sm">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onMove(-1)} disabled={i === 0} aria-label="Move up">↑</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onMove(1)} disabled={i === count - 1} aria-label="Move down">↓</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onToggleHidden} aria-label={b.style.hidden ? "Show block" : "Hide block"}>{b.style.hidden ? "👁" : "⊘"}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDuplicate} aria-label="Duplicate block">⧉</button>
        <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={onRemove} aria-label="Remove block">✕</button>
      </div>
    </li>
  );
}

function BlockSettings({ b, refs, setRefs, onProps, onStyle }: { b: NewsletterBlock; refs: Record<string, RefItem>; setRefs: (fn: (r: Record<string, RefItem>) => Record<string, RefItem>) => void; onProps: (p: Record<string, unknown>, key?: string) => void; onStyle: (s: Partial<BlockStyle>, key?: string) => void }) {
  const def = BLOCK_MAP[b.type];
  if (!def) return <p>Unknown block.</p>;
  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-heading font-extrabold">{def.label}</h2>
        <p className="text-xs text-stone-700">{def.description}</p>
      </div>
      {def.gatedBy && <Alert tone="warning">This is a future feature. It stays disabled (and blocks approval) until the matching feature flag is turned on.</Alert>}
      {def.fields.map((f) => <FieldInput key={f.key} f={f} id={`${b.id}-${f.key}`} value={b.props[f.key]} refs={refs} setRefs={setRefs} onChange={(v) => onProps({ [f.key]: v }, `${b.id}:${f.key}`)} />)}
      {b.type === "missionReport" && <MissionReportPanel props={b.props} onProps={(p) => onProps(p)} />}
      <details className="border-t border-stone-200 pt-2">
        <summary className="cursor-pointer text-sm font-semibold">Style</summary>
        <div className="mt-2 space-y-2">
          {STYLE_FIELDS.map((s) => {
            const id = `${b.id}-style-${s.key}`;
            const v = b.style[s.key];
            if (s.kind === "color") return (
              <div key={s.key} className="field"><span className="label" id={`${id}-l`}>{s.label}</span>
                <div className="flex flex-wrap items-center gap-1" role="group" aria-labelledby={`${id}-l`}>
                  {PALETTE_SWATCHES.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={v === c} onClick={() => onStyle({ [s.key]: c })} className={cx("h-6 w-6 border", v === c ? "border-signal ring-2 ring-signal" : "border-stone-300")} style={{ background: c }} />)}
                  <input type="color" aria-label={`${s.label} custom`} value={typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : "#ffffff"} onChange={(e) => onStyle({ [s.key]: e.target.value }, id)} className="h-7 w-9" />
                  {v ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => onStyle({ [s.key]: undefined })}>Reset</button> : null}
                </div></div>
            );
            if (s.kind === "number") return <div key={s.key} className="field"><label className="label" htmlFor={id}>{s.label}</label><input id={id} type="number" min={0} max={80} className="input" value={typeof v === "number" ? v : ""} onChange={(e) => onStyle({ [s.key]: e.target.value === "" ? undefined : Number(e.target.value) }, id)} /></div>;
            if (s.kind === "select") return <div key={s.key} className="field"><label className="label" htmlFor={id}>{s.label}</label><select id={id} className="input" value={(v as string) ?? ""} onChange={(e) => onStyle({ [s.key]: e.target.value || undefined })}><option value="">Default</option>{s.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>;
            return <label key={s.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v} onChange={(e) => onStyle({ [s.key]: e.target.checked })} className="h-5 w-5" /> {s.label}</label>;
          })}
        </div>
      </details>
    </div>
  );
}

function FieldInput({ f, id, value, onChange, refs, setRefs }: { f: FieldDef; id: string; value: unknown; onChange: (v: unknown) => void; refs: Record<string, RefItem>; setRefs: (fn: (r: Record<string, RefItem>) => Record<string, RefItem>) => void }) {
  const str = typeof value === "string" ? value : "";
  switch (f.kind) {
    case "text": case "url":
      return <div className="field"><label className="label" htmlFor={id}>{f.label}</label><input id={id} type={f.kind === "url" ? "url" : "text"} className="input" value={str} onChange={(e) => onChange(e.target.value)} placeholder={f.kind === "url" ? "https://… or /path" : undefined} />{f.hint && <p className="hint">{f.hint}</p>}</div>;
    case "textarea":
      return <div className="field"><label className="label" htmlFor={id}>{f.label}</label><textarea id={id} rows={4} className="input" value={str} onChange={(e) => onChange(e.target.value)} />{f.hint && <p className="hint">{f.hint}</p>}</div>;
    case "number":
      return <div className="field"><label className="label" htmlFor={id}>{f.label}</label><input id={id} type="number" className="input" value={typeof value === "number" ? value : ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></div>;
    case "date":
      return <div className="field"><label className="label" htmlFor={id}>{f.label}</label><input id={id} type="date" className="input" value={str} onChange={(e) => onChange(e.target.value || null)} />{f.hint && <p className="hint">{f.hint}</p>}</div>;
    case "toggle":
      return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value !== false} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5" /> {f.label}</label>;
    case "select":
      return <div className="field"><label className="label" htmlFor={id}>{f.label}</label><select id={id} className="input" value={str} onChange={(e) => onChange(e.target.value)}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>;
    case "color":
      return <div className="field"><label className="label" htmlFor={id}>{f.label}</label><input id={id} type="color" value={str || "#ffffff"} onChange={(e) => onChange(e.target.value)} /></div>;
    case "rich":
      return <div className="field"><span className="label">{f.label}</span><RichText label={f.label} value={str} onChange={onChange} /></div>;
    case "image":
      return <ImageField label={f.label} value={str || null} onChange={onChange} />;
    case "images": {
      const ids = (Array.isArray(value) ? value : []) as string[];
      return (
        <div className="space-y-2">
          <span className="label">{f.label}</span>
          {ids.map((im, k) => <ImageField key={k} label={`Image ${k + 1}`} value={im} onChange={(v) => onChange(v ? ids.map((x, j) => (j === k ? v : x)) : ids.filter((_, j) => j !== k))} />)}
          {ids.length < 8 && <ImageField label="Add image" value={null} onChange={(v) => v && onChange([...ids, v])} />}
        </div>
      );
    }
    case "article": case "articles": case "video":
      return <RefPicker f={f} id={id} value={(Array.isArray(value) ? value : []) as string[]} refs={refs} setRefs={setRefs} onChange={onChange} />;
  }
  return null;
}

function RefPicker({ f, id, value, refs, setRefs, onChange }: { f: FieldDef; id: string; value: string[]; refs: Record<string, RefItem>; setRefs: (fn: (r: Record<string, RefItem>) => Record<string, RefItem>) => void; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<RefItem[]>([]);
  const [busy, setBusy] = useState(false);
  const videos = f.kind === "video";
  const search = async () => {
    setBusy(true);
    const types = f.articleTypes?.length === 1 ? `&type=${f.articleTypes[0]}` : "";
    const r = await fetch(`/api/admin/search?kind=${videos ? "videos" : "articles"}&q=${encodeURIComponent(q)}${types}`);
    setBusy(false);
    if (!r.ok) return;
    const j = (await r.json()) as { items: { id: string; title: string; status?: string; isPublished?: boolean }[] };
    setItems(j.items.map((x) => ({ id: x.id, title: x.title, status: videos ? (x.isPublished ? "PUBLISHED" : "DRAFT") : x.status })));
  };
  const add = (it: RefItem) => { setRefs((r) => ({ ...r, [it.id]: it })); onChange([...value.filter((v) => v !== it.id), it.id]); };
  return (
    <div className="field">
      <span className="label">{f.label}</span>
      {value.length === 0 ? <p className="text-sm text-stone-700">{videos ? "None selected — the latest published videos are used." : "None selected."}</p> : (
        <ol className="space-y-1">
          {value.map((v, k) => {
            const r = refs[v];
            const unpub = r?.status && r.status !== "PUBLISHED";
            return (
              <li key={v} className="flex items-center gap-1 rounded border border-stone-200 px-2 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate">{r?.title ?? "(missing)"}{unpub && <span className="ml-1 text-danger">· {r!.status!.toLowerCase()} — not published</span>}</span>
                <button type="button" className="btn btn-ghost btn-sm" disabled={k === 0} onClick={() => onChange(arrayMove(value, k, k - 1))} aria-label="Move up">↑</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remove ${r?.title ?? "item"}`}>✕</button>
              </li>
            );
          })}
        </ol>
      )}
      <div className="mt-2 flex gap-1"><label htmlFor={`${id}-q`} className="sr-only">Search</label><input id={`${id}-q`} className="input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} placeholder={videos ? "Search videos" : "Search articles"} /><button type="button" className="btn btn-outline btn-sm" onClick={() => void search()} disabled={busy}>Find</button></div>
      {items.length > 0 && (
        <ul className="mt-1 max-h-48 space-y-1 overflow-y-auto">
          {items.map((it) => (
            <li key={it.id}><button type="button" onClick={() => add(it)} className="w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100">+ {it.title} <span className={it.status === "PUBLISHED" ? "text-mission" : "text-danger"}>({(it.status ?? "").toLowerCase()})</span></button></li>
          ))}
        </ul>
      )}
      {!videos && <p className="hint">Only published articles can be sent — links to drafts would be broken. Links get newsletter UTM tags automatically.</p>}
    </div>
  );
}

function SaveReusable({ block }: { block: NewsletterBlock }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [m, setM] = useState<{ ok?: string; error?: string }>({});
  return (
    <div className="border-t border-stone-200 pt-3">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>★ Save block for reuse</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Save reusable block">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const r = await saveReusableBlockAction(name, block); setM(r.ok ? { ok: r.message } : { error: r.error }); if (r.ok) setName(""); }}>
          <div className="field"><label className="label" htmlFor="rb-name">Name</label><input id="rb-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} /></div>
          {m.ok && <Alert tone="success">{m.ok}</Alert>}{m.error && <Alert tone="error">{m.error}</Alert>}
          <button className="btn btn-primary">Save</button>
        </form>
      </Modal>
    </div>
  );
}

function SaveAsTemplate({ issueId, beforeSave }: { issueId: string; beforeSave: () => Promise<boolean | undefined> }) {
  const [name, setName] = useState("");
  const [m, setM] = useState<{ ok?: string; error?: string }>({});
  return (
    <section className="panel space-y-2 p-4">
      <h2 className="font-heading font-extrabold">Save layout as template</h2>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await beforeSave(); const r = await saveTemplateFromIssueAction(issueId, name); setM(r.ok ? { ok: r.message } : { error: r.error }); }}>
        <label htmlFor="st-name" className="sr-only">Template name</label>
        <input id="st-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Template name" />
        <button className="btn btn-outline btn-sm">Save</button>
      </form>
      {m.ok && <p className="text-sm text-mission">{m.ok}</p>}{m.error && <p className="text-sm text-danger">{m.error}</p>}
    </section>
  );
}

const fmtWhen = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "");

/** Save Draft · Preview Newsletter · Save Draft to Beehiiv / Update Beehiiv Draft · Open in Beehiiv · Publish to Website */
function PublishPanel({ id, status, locked, p, pending, run, onPreview, onSave }: { id: string; status: string; locked: boolean; p: PublishState; pending: boolean; run: (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => void; onPreview: () => void; onSave: () => void }) {
  const [confirmUpdate, setConfirmUpdate] = useState(false);
  const [overwrite, setOverwrite] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [linkSetup, setLinkSetup] = useState(false);
  const has = !!p.beehiivPostId;
  const sentInBeehiiv = p.beehiivPostStatus && p.beehiivPostStatus !== "draft";
  return (
    <section aria-label="Publish" className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        {!locked && <button type="button" className="btn btn-outline btn-sm" onClick={onSave}>Save Draft</button>}
        <button type="button" className="btn btn-outline btn-sm" onClick={onPreview}>Preview Newsletter</button>
        {p.isDevSeed ? <span className="text-sm text-stone-700">Sample issue: Beehiiv and the website are disabled.</span> : <>
          {!has && <button type="button" className="btn btn-primary btn-sm" disabled={pending || !p.beehiivReady} onClick={() => run(() => beehiivSyncAction(id))}>{pending ? "Working…" : "Save Draft to Beehiiv"}</button>}
          {has && <button type="button" className="btn btn-primary btn-sm" disabled={pending || !p.beehiivReady || !!sentInBeehiiv} onClick={() => { setOverwrite(false); setConfirmUpdate(true); }}>Update Beehiiv Draft</button>}
          {has && (p.beehiivEditorUrl
            ? <a href={p.beehiivEditorUrl} target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-sm">Open in Beehiiv <span aria-hidden>↗</span><span className="sr-only"> (opens in a new tab)</span></a>
            : <button type="button" className="btn btn-dark btn-sm" onClick={() => setLinkSetup(true)}>Open in Beehiiv</button>)}
          {!p.webPublishedAt
            ? <button type="button" className="btn btn-outline btn-sm" disabled={pending} onClick={() => { setReviewed(false); setConfirmPublish(true); }}>Publish to Website</button>
            : <a href={p.archiveUrl ?? "#"} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">View on website <span aria-hidden>↗</span></a>}
        </>}
      </div>
      {!p.isDevSeed && (
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><dt className="inline font-semibold">Beehiiv: </dt><dd className="inline">{!p.beehiivReady ? <>not set up. <a className="underline" href="/admin/integrations">Set up Beehiiv</a></> : has ? <>draft saved{p.beehiivSyncedAt ? <> · last synced <time dateTime={p.beehiivSyncedAt}>{fmtWhen(p.beehiivSyncedAt)}</time></> : null}{sentInBeehiiv ? <strong> · {p.beehiivPostStatus === "confirmed" ? "scheduled or sent in Beehiiv" : p.beehiivPostStatus}</strong> : null}</> : "no draft yet"}</dd></div>
          <div><dt className="inline font-semibold">Website: </dt><dd className="inline">{p.webPublishedAt ? <>published <time dateTime={p.webPublishedAt}>{fmtWhen(p.webPublishedAt)}</time></> : "not published"}</dd></div>
        </dl>
      )}
      {has && <p className="hint">Add ads, make final edits, send tests, schedule and send in Beehiiv. Unchunk HQ never sends or schedules anything.</p>}
      {locked && p.webPublishedAt && (
        <form action={unpublishWebAction}><input type="hidden" name="id" value={id} /><ConfirmButton className="btn btn-ghost btn-sm" message="Remove this issue from the public archive on OperationUnchunk.com? Your Beehiiv draft is not affected.">Unpublish from website</ConfirmButton></form>
      )}
      {locked && !p.webPublishedAt && (status === "APPROVED" || status === "SCHEDULED") && (
        <form action={reopenIssueAction}><input type="hidden" name="id" value={id} /><ConfirmButton className="btn btn-ghost btn-sm" message="Reopen this issue for editing?">Reopen for editing</ConfirmButton></form>
      )}

      <Modal open={confirmUpdate} onClose={() => setConfirmUpdate(false)} title="Update Beehiiv Draft?">
        <div className="space-y-3 text-sm">
          <Alert tone="warning" title="This may overwrite changes made in Beehiiv">Beehiiv&apos;s API can&apos;t edit an existing post. Updating creates a fresh draft from this design and deletes the current Beehiiv draft, so <strong>ads, edits and anything else you added in Beehiiv will be lost</strong>. If you&apos;ve already worked on it in Beehiiv, make your remaining changes there instead.</Alert>
          <p>Only a post that is still a draft is replaced. Scheduled or sent posts are never touched.</p>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 h-5 w-5" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} /> I understand changes made directly in Beehiiv will be replaced.</label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={!overwrite || pending} onClick={() => { setConfirmUpdate(false); run(() => beehiivSyncAction(id, { replace: true, confirmOverwrite: true })); }}>Replace Beehiiv draft</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmUpdate(false)}>Cancel</button>
          </div>
        </div>
      </Modal>

      <Modal open={confirmPublish} onClose={() => setConfirmPublish(false)} title="Publish to Website?">
        <div className="space-y-3 text-sm">
          <p>This adds the issue to the public archive on OperationUnchunk.com and locks its content. It doesn&apos;t send any email, and it doesn&apos;t change your Beehiiv draft.</p>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 h-5 w-5" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> I reviewed the preview, every number and every link.</label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={!reviewed || pending} onClick={() => { setConfirmPublish(false); run(() => publishWebAction(id, true)); }}>Publish to website</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmPublish(false)}>Cancel</button>
          </div>
        </div>
      </Modal>

      <Modal open={linkSetup} onClose={() => setLinkSetup(false)} title="Connect “Open in Beehiiv”">
        <form action={beehiivEditorLinkAction} className="space-y-3 text-sm">
          <input type="hidden" name="id" value={id} />
          <p>Beehiiv&apos;s API doesn&apos;t provide a link to its editor, so this is a one-time setup:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>In Beehiiv, open <strong>Posts</strong> and open this issue&apos;s draft.</li>
            <li>Copy the address from your browser&apos;s address bar and paste it below.</li>
          </ol>
          <p>After that, every draft gets its own “Open in Beehiiv” link.</p>
          <div className="field"><label className="label" htmlFor="bh-editor-url">Beehiiv draft address</label><input id="bh-editor-url" name="editorUrl" type="url" required className="input" placeholder="https://app.beehiiv.com/…" /></div>
          <p className="hint">Beehiiv post ID: <code>{p.beehiivPostId}</code></p>
          <SubmitButton className="btn btn-primary btn-sm">Save link</SubmitButton>
        </form>
      </Modal>
    </section>
  );
}
