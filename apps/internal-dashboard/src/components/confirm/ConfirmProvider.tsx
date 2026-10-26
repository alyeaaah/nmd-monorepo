import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { ConfirmModal, type ConfirmOptions } from "./ConfirmModal";

/** Resolves to the reason text (or "" without a reason field) when confirmed, null when cancelled. */
export type ConfirmFn = (options: ConfirmOptions) => Promise<string | null>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

type Pending = ConfirmOptions & { key: number };

/**
 * Mount once (main.tsx). Renders a single themed ConfirmModal that any
 * component can open with useConfirm() — unlike antd's static Modal.confirm,
 * it inherits ConfigProvider theme/locale.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  // Options stay mounted while the close animation runs (no flash of defaults).
  const [pending, setPending] = useState<Pending | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<((value: string | null) => void) | null>(null);
  const counter = useRef(0);

  const confirm = useCallback<ConfirmFn>((options) => {
    // A new request supersedes an unanswered one (treated as cancelled).
    resolver.current?.(null);
    counter.current += 1;
    setPending({ ...options, key: counter.current });
    setOpen(true);
    return new Promise<string | null>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const settle = (value: string | null) => {
    resolver.current?.(value);
    resolver.current = null;
    setOpen(false);
  };

  const { key, ...options } = pending ?? { key: 0 };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmModal
        key={key}
        {...options}
        open={open}
        onCancel={() => settle(null)}
        onConfirmed={(reason) => settle(reason)}
      />
    </ConfirmContext.Provider>
  );
}

/**
 * const confirm = useConfirm();
 *
 * // simple
 * if ((await confirm({ intent: "delete", title: `Delete ${name}?` })) === null) return;
 *
 * // run the action inside the dialog (loading state, inline error + retry)
 * await confirm({ intent: "delete", onConfirm: () => remove.mutateAsync() });
 *
 * // with a reason
 * const reason = await confirm({ intent: "reject", reason: { label: "Rejection reason" } });
 */
export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return confirm;
}
