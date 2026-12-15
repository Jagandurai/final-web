"use client";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

const accent = { success: "border-l-emerald-500", error: "border-l-rose-500", warning: "border-l-amber-500", info: "border-l-[#8e24aa]", default: "border-l-[#8e24aa]" } as const;

export default function Toaster() {
  return (
    <ToastContainer
      className="admin-toasts"
      position="top-right"
      autoClose={3500}
      newestOnTop
      pauseOnFocusLoss={false}
      closeButton={false}
      toastClassName={(ctx) => `relative mb-3 flex min-h-14 cursor-pointer items-center gap-1 overflow-hidden rounded-2xl border border-[#eadcf5] border-l-4 ${accent[(ctx?.type as keyof typeof accent) ?? "default"]} bg-white px-3 py-3 text-sm font-semibold text-[#2b0a3d] shadow-xl shadow-purple-900/10`}
      progressClassName="!h-1 !bg-gradient-to-r !from-[#7b1fa2] !to-[#d81b60]"
    />
  );
}
