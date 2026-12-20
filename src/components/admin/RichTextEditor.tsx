"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { useState } from "react";
import { inputCls } from "./ui";

type Btn = { label: string; title: string; active?: boolean; run: () => void; disabled?: boolean };

/** Rich text editor (TipTap). Output HTML is sanitized again on the server before saving. */
export default function RichTextEditor({
  value,
  onChange,
  invalid,
  describedBy,
}: {
  value: string;
  onChange: (html: string) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState("");

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, protocols: ["http", "https"], defaultProtocol: "https" },
      }),
      Placeholder.configure({ placeholder: "Write the article..." }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: "article-body px-4 py-3",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Article content",
        ...(invalid ? { "aria-invalid": "true" } : {}),
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });

  if (!editor) {
    return <div className={`${inputCls} min-h-[380px] animate-pulse`} aria-hidden />;
  }

  const text = editor.getText().trim();
  const s = {
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    underline: editor.isActive("underline"),
    strike: editor.isActive("strike"),
    h2: editor.isActive("heading", { level: 2 }),
    h3: editor.isActive("heading", { level: 3 }),
    bullet: editor.isActive("bulletList"),
    ordered: editor.isActive("orderedList"),
    quote: editor.isActive("blockquote"),
    link: editor.isActive("link"),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    words: text ? text.split(/\s+/).length : 0,
  };

  const chain = () => editor.chain().focus();
  const groups: Btn[][] = [
    [
      { label: "B", title: "Bold", active: s.bold, run: () => chain().toggleBold().run() },
      { label: "I", title: "Italic", active: s.italic, run: () => chain().toggleItalic().run() },
      { label: "U", title: "Underline", active: s.underline, run: () => chain().toggleUnderline().run() },
      { label: "S", title: "Strikethrough", active: s.strike, run: () => chain().toggleStrike().run() },
    ],
    [
      { label: "H2", title: "Heading", active: s.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
      { label: "H3", title: "Subheading", active: s.h3, run: () => chain().toggleHeading({ level: 3 }).run() },
      { label: "• List", title: "Bulleted list", active: s.bullet, run: () => chain().toggleBulletList().run() },
      { label: "1. List", title: "Numbered list", active: s.ordered, run: () => chain().toggleOrderedList().run() },
      { label: "❝", title: "Quote", active: s.quote, run: () => chain().toggleBlockquote().run() },
      { label: "—", title: "Divider", run: () => chain().setHorizontalRule().run() },
    ],
    [
      {
        label: "Link",
        title: s.link ? "Edit link" : "Add link",
        active: s.link || linkOpen,
        run: () => {
          setUrl(editor.getAttributes("link").href ?? "");
          setLinkOpen((o) => !o);
        },
      },
    ],
    [
      { label: "↶", title: "Undo", run: () => chain().undo().run(), disabled: !s.canUndo },
      { label: "↷", title: "Redo", run: () => chain().redo().run(), disabled: !s.canRedo },
    ],
  ];

  const applyLink = () => {
    const href = url.trim();
    if (!href) chain().extendMarkRange("link").unsetLink().run();
    else if (/^https?:\/\//i.test(href)) chain().extendMarkRange("link").setLink({ href }).run();
    else return;
    setLinkOpen(false);
  };

  return (
    <div className={`overflow-hidden rounded-xl border bg-void/60 ${invalid ? "border-rose-400" : "border-line focus-within:border-volt"}`}>
      <div className="flex flex-wrap items-center gap-1 border-b border-line bg-panel-2/60 p-1.5" role="toolbar" aria-label="Formatting">
        {groups.map((g, i) => (
          <div key={i} className="flex gap-1 border-line pr-1 [&:not(:last-child)]:border-r">
            {g.map((b) => (
              <button
                key={b.title}
                type="button"
                title={b.title}
                aria-label={b.title}
                aria-pressed={b.active}
                disabled={b.disabled}
                onMouseDown={(e) => e.preventDefault()}
                onClick={b.run}
                className={`h-9 min-w-9 rounded-lg px-2 text-sm font-semibold transition-colors disabled:opacity-30 ${
                  b.active ? "bg-neon/25 text-white ring-1 ring-neon/50" : "text-mist hover:bg-panel hover:text-white"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        ))}
        <span className="ml-auto px-2 text-xs text-mist">{s.words} words</span>
      </div>
      {linkOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-panel-2/40 p-2">
          <label htmlFor="link-url" className="sr-only">
            Link URL
          </label>
          <input
            id="link-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
            }}
            placeholder="https://example.com (leave empty to remove)"
            className={`${inputCls} h-10 flex-1 py-1.5`}
          />
          <button type="button" onClick={applyLink} className="btn btn-primary h-10 text-sm">
            Apply
          </button>
          <button type="button" onClick={() => setLinkOpen(false)} className="btn btn-ghost h-10 text-sm">
            Cancel
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
