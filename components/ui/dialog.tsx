"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

// Composição local do Dialog shadcn/ui com primitives Radix.
export function Dialog({ title, description, onClose, children }: {
  title: string; description: string; onClose: () => void; children: ReactNode;
}) {
  return <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay" />
      <DialogPrimitive.Content className="dialog-content" onCloseAutoFocus={(event) => {
        event.preventDefault();
        const origin = document.querySelector<HTMLElement>("[data-dialog-origin]");
        (origin ?? document.querySelector<HTMLElement>("#admin-heading"))?.focus();
      }}>
        <div className="flex items-start justify-between gap-3">
          <div><DialogPrimitive.Title>{title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="muted text-sm">{description}</DialogPrimitive.Description></div>
          <DialogPrimitive.Close className="icon-button" aria-label="Fechar"><X size={21} /></DialogPrimitive.Close>
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
