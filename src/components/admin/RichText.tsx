"use client";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect } from "react";
import { cx } from "@/components/ui";

/** Minimal rich-text editor. Output is sanitized again on the server when rendered. */
export function RichText({ value, onChange, label, minimal = false }: { value: string; onChange: (html: string) => void; label: string; minimal?: boolean }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } } })],
    content: value || "",
    editorProps: { attributes: { class: "prose-unchunk min-h-[7rem] px-3 py-2 focus:outline-none", "aria-label": label, role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });
  useEffect(() => {
    if (editor && !editor.isFocused && value !== editor.getHTML() && !(value === "" && editor.isEmpty)) editor.commands.setContent(value || "", { emitUpdate: false });
  }, [value, editor]);
  if (!editor) return <div className="input min-h-[7rem]" aria-busy="true" />;
  const btn = (label: string, active: boolean, run: () => void, title: string) => (
    <button type="button" title={title} aria-label={title} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={run} className={cx("min-w-8 px-2 py-1 text-sm font-bold", active ? "bg-charcoal text-bone" : "hover:bg-bone-200")}>{label}</button>
  );
  return (
    <div className="border-2 border-stone-300 bg-white focus-within:border-charcoal">
      <div role="toolbar" aria-label={`${label} formatting`} className="flex flex-wrap gap-0.5 border-b border-stone-200 p-1">
        {btn("B", editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), "Bold")}
        {btn("I", editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), "Italic")}
        {btn("U", editor.isActive("underline"), () => editor.chain().focus().toggleUnderline().run(), "Underline")}
        {!minimal && btn("H2", editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), "Heading 2")}
        {!minimal && btn("H3", editor.isActive("heading", { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), "Heading 3")}
        {btn("•", editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run(), "Bulleted list")}
        {btn("1.", editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run(), "Numbered list")}
        {!minimal && btn("❝", editor.isActive("blockquote"), () => editor.chain().focus().toggleBlockquote().run(), "Quote")}
        {btn("🔗", editor.isActive("link"), () => {
          if (editor.isActive("link")) return editor.chain().focus().unsetLink().run();
          const url = window.prompt("Link URL (https://… or /path)");
          if (!url) return;
          if (!/^(https?:\/\/|\/|mailto:)/.test(url)) return window.alert("Links must start with https://, / or mailto:");
          editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
        }, editor.isActive("link") ? "Remove link" : "Add link")}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
