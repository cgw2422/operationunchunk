"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { cx } from "./index";

export function SubmitButton({ children, className = "btn btn-primary", pendingLabel = "Saving…", ...rest }: { children: ReactNode; className?: string; pendingLabel?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || rest.disabled} aria-busy={pending} {...rest}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export function CopyButton({ text, label = "Copy", className = "btn btn-outline btn-sm" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          window.prompt("Copy this:", text);
        }
      }}
    >
      <span aria-live="polite">{done ? "Copied!" : label}</span>
    </button>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = `modal-title-${useId().replace(/:/g, "")}`;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={onClose}
      className={cx("m-auto w-[min(96vw,40rem)] rounded-[4px] bg-bone p-0 text-charcoal backdrop:bg-charcoal/60", wide && "w-[min(96vw,64rem)]")}
      aria-labelledby={titleId}
    >
      <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
        <h2 id={titleId} className="font-heading text-lg font-extrabold">{title}</h2>
        <button type="button" onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Close dialog">✕</button>
      </div>
      <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{open && children}</div>
    </dialog>
  );
}

export function ConfirmButton({ children, message, className = "btn btn-outline btn-sm", formAction, ...rest }: { children: ReactNode; message: string; className?: string; formAction?: (fd: FormData) => void } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="submit"
      className={className}
      formAction={formAction as never}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
