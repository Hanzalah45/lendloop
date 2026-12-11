"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Modal } from "./modal";

type Options = {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "danger" | "primary";
};
type Ask = (options: Options) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(async () => false);

/** `const ok = await confirm({...})` instead of the browser's window.confirm. */
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<Options | null>(null);
  const resolver = useRef<(value: boolean) => void>(() => {});

  const ask = useCallback<Ask>((next) => {
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (value: boolean) => {
    resolver.current(value);
    setOptions(null);
  };

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Modal open={options !== null} onClose={() => close(false)} title={options?.title} size="sm">
        <p className="-mt-2 text-[15px] text-muted">{options?.description}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button
            variant={options?.tone === "danger" ? "danger" : "primary"}
            onClick={() => close(true)}
            data-autofocus
          >
            {options?.confirmLabel}
          </Button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
}
