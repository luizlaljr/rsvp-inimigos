import Image from "next/image";
import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";

export function Brand({ small = false }: { small?: boolean }) {
  const size = small ? 46 : 58;
  return <div className="brand">
    <Image src="/inimigos_da_bebida.jpg" width={size} height={size} alt="" />
    <div><strong>Inimigos da Bebida</strong><span>Ilha do Governador</span></div>
  </div>;
}

export function Counter({ id, label, help, value, max, onChange, disabled }: {
  id: string; label: string; help: string; value: number; max: number; onChange: (value: number) => void; disabled: boolean;
}) {
  return <fieldset className="counter" disabled={disabled}>
    <legend>{label}</legend>
    <div className="counter-row">
      <p className="muted text-sm">{help}</p>
      <div className="stepper">
        <button className="icon-button" type="button" aria-label={"Diminuir " + label} disabled={value <= 0} onClick={() => onChange(value - 1)}><Minus size={18} /></button>
        <output id={id} aria-live="polite" aria-label={label}>{value}</output>
        <button className="icon-button" type="button" aria-label={"Aumentar " + label} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={18} /></button>
      </div>
    </div>
  </fieldset>;
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={"notice " + (error ? "notice-error" : "")} role={error ? "alert" : "status"}>{children}</div>;
}
