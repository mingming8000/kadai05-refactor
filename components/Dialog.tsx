"use client";
// =========================================================
// ダイアログ（<dialog> の showModal / close を、open という状態で動かす部品）
//   js-app では $("#stockDialog")[0].showModal() と直接呼んでいた所を、
//   「開いているか」を useState で持ち、変わったら useEffect で showModal / close を呼ぶ形にする
// =========================================================
import { useEffect, useRef, type ReactNode } from "react";

export default function Dialog({ open, onClose, className = "dialog", children }: {
  open: boolean;
  onClose: () => void; // Esc キーなどで閉じたとき（状態を false に戻す）
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={className} onClose={onClose}>
      {open ? children : null}
    </dialog>
  );
}
