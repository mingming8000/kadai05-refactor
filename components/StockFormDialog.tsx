"use client";
// 銘柄の登録フォーム（js-app の openForm と $("#stockForm").on("submit")）
//   js-app は $("#fPrice").val(s.price) で入力欄に値を入れていた。ここでは入力欄の値をまとめて1つの状態（form）で持つ
//   ダイアログを開くたびに中の部品（StockForm）が作り直されるので、初期値は useState の最初の値で入る
import { useState, type FormEvent } from "react";
import type { AppData, Stock } from "@/lib/types";
import { numOrNull } from "@/lib/format";
import Dialog from "./Dialog";

// 入力欄（id・ラベル・例）。Stock の項目名と同じ名前にしておく
const FIELDS: { key: keyof Stock; label: string; placeholder: string }[] = [
  { key: "price", label: "株価（円）", placeholder: "3501" },
  { key: "eps", label: "EPS（1株利益・円）", placeholder: "357" },
  { key: "bps", label: "BPS（1株純資産・円）", placeholder: "3212" },
  { key: "marginBuy", label: "信用買い残（株）", placeholder: "5200000" },
  { key: "marginSell", label: "信用売り残（株）", placeholder: "1800000" },
  { key: "shares", label: "株数（自己株を除く・株）", placeholder: "13000000000" },
  { key: "dividend", label: "年間配当（1株・円）", placeholder: "95" },
  { key: "sales", label: "売上高（億円）", placeholder: "480000" },
  { key: "op", label: "営業利益（億円）", placeholder: "48000" },
  { key: "equity", label: "自己資本（億円）", placeholder: "360000" },
  { key: "assets", label: "総資産（億円）", placeholder: "930000" },
];

export type StockFormValues = Omit<Stock, "code" | "favorite" | "comments" | "news">;

function StockForm({ stock, app, onSave, onCancel }: {
  stock: Stock | null; // 編集するときはその銘柄、新しく追加するときは null
  app: AppData;
  onSave: (code: string, values: StockFormValues) => boolean; // 保存できたら true
  onCancel: () => void;
}) {
  // 入力欄の文字をまとめて持つ（{ code: "7203", name: "…", price: "3501", … }）
  const [form, setForm] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = { code: stock?.code || "", name: stock?.name || "", sector33: stock?.sector33 || "" };
    for (const f of FIELDS) init[f.key] = stock && stock[f.key] != null ? String(stock[f.key]) : "";
    return init;
  });
  const set = (key: string, value: string) => setForm({ ...form, [key]: value });

  function submit(e: FormEvent) {
    e.preventDefault();
    const values: StockFormValues = {
      name: form.name.trim(),
      sector33: form.sector33,
      price: numOrNull(form.price),
      eps: numOrNull(form.eps),
      bps: numOrNull(form.bps),
      marginBuy: numOrNull(form.marginBuy),
      marginSell: numOrNull(form.marginSell),
      shares: numOrNull(form.shares),
      dividend: numOrNull(form.dividend),
      dividendForecast: false,
      sales: numOrNull(form.sales),
      op: numOrNull(form.op),
      equity: numOrNull(form.equity),
      assets: numOrNull(form.assets),
      updatedAt: new Date().toISOString(),
      sample: false,
    };
    onSave(form.code.trim().toUpperCase(), values);
  }

  return (
    <form onSubmit={submit}>
      <h2>{stock ? "数値を更新" : "銘柄を追加"}</h2>
      <div className="form-grid">
        <label>銘柄コード<input required maxLength={5} placeholder="7203" readOnly={!!stock} value={form.code} onChange={(e) => set("code", e.target.value)} /></label>
        <label>銘柄名<input required placeholder="トヨタ自動車" value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label className="span2">33業種
          <select value={form.sector33} onChange={(e) => set("sector33", e.target.value)}>
            <option value="">選んでください</option>
            {app.sectors33.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        {FIELDS.map((f) => (
          <label key={f.key}>{f.label}
            <input type="number" step="any" placeholder={f.placeholder} value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} />
          </label>
        ))}
      </div>
      <p className="note">数字は株探・四季報・Yahoo!ファイナンスなどで調べて入力します。空欄でも保存できます。</p>
      <div className="form-actions">
        <button className="btn btn-ghost" type="button" onClick={onCancel}>やめる</button>
        <button className="btn btn-primary" type="submit">保存する</button>
      </div>
    </form>
  );
}

export default function StockFormDialog({ open, stock, app, onSave, onClose }: {
  open: boolean;
  stock: Stock | null;
  app: AppData;
  onSave: (code: string, values: StockFormValues) => boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose}>
      <StockForm stock={stock} app={app} onSave={onSave} onCancel={onClose} />
    </Dialog>
  );
}
