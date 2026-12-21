"use client";

import { useRef, useState } from "react";
import Icon from "@/components/Icon";
import { IMAGE_BUCKET } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5 * 1024 * 1024;

type Target = { bucket: string; folder: string; id: string; hint: string; alt: string; contain?: boolean };
const articleTarget: Target = { bucket: IMAGE_BUCKET, folder: "articles", id: "featured-file", hint: "1600×900 recommended", alt: "Featured image preview" };

/**
 * Uploads an image straight to Supabase Storage with the admin's session.
 * Storage policies only allow admins to upload; the bucket itself enforces type and size.
 */
export default function ImageUpload({ value, onChange, error, target = articleTarget }: { value: string; onChange: (url: string) => void; error?: string; target?: Target }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function upload(file: File) {
    setMsg(null);
    const ext = TYPES[file.type];
    if (!ext) return setMsg("Use a JPG, PNG or WebP image.");
    if (file.size > MAX_BYTES) return setMsg("Image must be 5 MB or smaller.");

    setBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const now = new Date();
      const path = `${target.folder}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(target.bucket).upload(path, file, {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: false,
      });
      if (upErr) throw upErr;
      onChange(supabase.storage.from(target.bucket).getPublicUrl(path).data.publicUrl);
    } catch (e) {
      setMsg(e instanceof Error ? `Upload failed: ${e.message}` : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) upload(f);
        }}
        className={`relative grid aspect-[16/8] place-items-center overflow-hidden rounded-xl border border-dashed bg-void/60 ${
          error || msg ? "border-rose-400" : "border-line"
        }`}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- preview of a just-uploaded image
          <img src={value} alt={target.alt} className={`absolute inset-0 h-full w-full ${target.contain ? "bg-white object-contain" : "object-cover"}`} />
        ) : (
          <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-mist">
            <Icon name="image" size={32} className="text-neon-soft" />
            <p>Drag an image here or choose a file</p>
            <p className="text-xs">JPG, PNG or WebP · up to 5 MB · {target.hint}</p>
          </div>
        )}
        {busy && <div className="absolute inset-0 grid place-items-center bg-void/70 text-sm font-semibold">Uploading...</div>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <label htmlFor={target.id} className="btn btn-ghost h-10 cursor-pointer text-sm">
          <Icon name="image" size={16} /> {value ? "Replace image" : "Choose image"}
        </label>
        <input
          ref={input}
          id={target.id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
        {value && (
          <button type="button" onClick={() => onChange("")} className="btn h-10 text-sm text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/10">
            Remove
          </button>
        )}
      </div>
      {(msg || error) && <p className="mt-1.5 text-sm text-rose-300">{msg ?? error}</p>}
    </div>
  );
}
