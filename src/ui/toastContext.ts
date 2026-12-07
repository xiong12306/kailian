import { createContext, useContext } from "react";

export type ShowToast = (message: string) => void;

export const ToastContext = createContext<ShowToast | null>(null);

/** Returns show(message): a short confirmation near the bottom that fades after a moment. Needs ToastProvider. */
export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast 需要放在 ToastProvider 里面");
  return show;
}
