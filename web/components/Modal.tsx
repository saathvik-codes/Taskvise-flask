"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

// Accessible dialog: Escape and backdrop close it, focus moves in, and the page behind does not scroll.
export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close dialog" className="absolute inset-0 bg-black/35" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className={`relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl outline-none sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="font-[family-name:var(--font-head)] text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-lg hover:bg-[#f1efe9]"><X className="size-4" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Confirm({ open, title, text, action = "Delete", onConfirm, onClose }: { open: boolean; title: string; text: string; action?: string; onConfirm: () => void | Promise<void>; onClose: () => void }) {
  return (
    <Modal open={open} title={title} onClose={onClose}>
      <p className="text-sm text-slate">{text}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="dx-btn dx-ghost" onClick={onClose}>Cancel</button>
        <button className="dx-btn dx-primary" onClick={async () => { await onConfirm(); onClose(); }}>{action}</button>
      </div>
    </Modal>
  );
}
