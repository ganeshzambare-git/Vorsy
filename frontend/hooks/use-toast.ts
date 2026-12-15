import { useUiStore } from "@/stores/use-ui-store";

export function useToast() {
  const toasts = useUiStore((s) => s.toasts);
  const addToast = useUiStore((s) => s.addToast);
  const dismissToast = useUiStore((s) => s.dismissToast);

  return {
    toasts,
    toast: addToast,
    dismiss: dismissToast,
  };
}
