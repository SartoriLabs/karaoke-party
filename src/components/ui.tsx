"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "gold" | "pink" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-snow hover:bg-primary-dark",
  gold: "bg-gold text-night hover:brightness-95",
  pink: "bg-pink text-snow hover:brightness-95",
  ghost: "border border-line bg-surface text-fg hover:bg-surface-2",
  danger: "bg-pink text-snow hover:brightness-95",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Modal({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-fg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 text-xl font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  onYes,
  onNo,
}: {
  open: boolean;
  title: string;
  message: string;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onNo}>
      <p className="mb-6 text-muted">{message}</p>
      <div className="flex gap-3">
        <Button variant="ghost" className="flex-1" onClick={onNo}>
          Não
        </Button>
        <Button variant="pink" className="flex-1" onClick={onYes} autoFocus>
          Sim
        </Button>
      </div>
    </Modal>
  );
}

export function Spinner({ label = "Carregando…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 p-8 text-muted" role="status">
      <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <span>{label}</span>
    </div>
  );
}

export function Toast({ message, tone = "info" }: { message: string | null; tone?: "info" | "error" }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className={`fixed left-1/2 top-4 z-[60] w-[min(92vw,28rem)] -translate-x-1/2 rounded-xl px-4 py-3 text-center font-medium shadow-lg animate-fade-in ${
        tone === "error" ? "bg-pink text-snow" : "bg-gold text-night"
      }`}
    >
      {message}
    </div>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-black tracking-tight ${className}`}>
      <span className="text-primary dark:text-accent-text">Karaoke</span>{" "}
      <span className="text-pink">Party</span> 🎤
    </span>
  );
}
