"use client";

import { useEffect, useState, type InputHTMLAttributes } from "react";

const show = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : "");

/** A date field that always reads dd/mm/yyyy, whatever the phone's browser does with a native date input. */
export default function DateInput({ className = "", style, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(show(String(props.value ?? props.defaultValue ?? "")));
  useEffect(() => { if (props.value !== undefined) setShown(show(String(props.value))); }, [props.value]);
  return (
    <span className="relative block min-w-0">
      <input
        {...props}
        type="date"
        className={className}
        style={{ ...style, color: "transparent", WebkitTextFillColor: "transparent" }}
        onChange={(e) => { setShown(show(e.target.value)); props.onChange?.(e); }}
      />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-base" style={{ color: shown ? "#111" : "#9a8aa6" }}>
        {shown || "dd/mm/yyyy"}
      </span>
    </span>
  );
}
