"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2, X } from "lucide-react";
import { Dialog as D, DropdownMenu as M, Slider as Sl, Slot, Switch as Sw } from "radix-ui";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const buttonStyle = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition duration-150 ease-soft active:scale-[.98] disabled:opacity-55 disabled:active:scale-100 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-hot text-white hover:bg-hot-text",
        dark: "bg-ink text-white hover:bg-[#35303a]",
        outline: "border border-[#d6d2cb] bg-white text-ink hover:bg-sunken",
        ghost: "text-mute hover:bg-ink/5 hover:text-ink",
        white: "bg-white text-ink shadow-soft hover:bg-sunken",
        danger: "border border-danger/30 bg-white text-danger hover:bg-danger/5",
      },
      size: { sm: "min-h-10 px-4 text-sm", md: "min-h-11 px-5 text-[15px]", lg: "min-h-13 px-7 text-base", icon: "size-11 p-0" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyle> & { asChild?: boolean; loading?: boolean };
export function Button({ className, variant, size, asChild, loading, disabled, children, ...p }: ButtonProps) {
  const cls = cn(buttonStyle({ variant, size }), className);
  if (asChild) return <Slot.Root className={cls} {...p}>{children}</Slot.Root>;
  return <button type="button" className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...p}>{loading && <Loader2 className="size-4 animate-spin" aria-hidden />}{children}</button>;
}

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: ReactNode; className?: string; children: (p: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-mute">{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-note` : undefined })}
      {(error || hint) && <p id={`${id}-note`} role={error ? "alert" : undefined} className={cn("text-sm", error ? "font-medium text-danger" : "text-dim")}>{error ?? hint}</p>}
    </div>
  );
}

/** One choice out of a few, or several when `value` is a list. */
export function Chips<V extends string>({ options, value, onChange, label, className, size = "md" }: {
  options: readonly { value: V; label: ReactNode }[]; value: V | V[] | null; onChange: (v: V) => void; label: string; className?: string; size?: "sm" | "md";
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {options.map((o) => {
        const on = Array.isArray(value) ? value.includes(o.value) : value === o.value;
        return <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(o.value)}
          className={cn("inline-flex shrink-0 items-center gap-2 rounded-xl border font-medium whitespace-nowrap transition active:scale-[.98]", size === "sm" ? "min-h-10 px-3.5 text-sm" : "min-h-11 px-4 text-[15px]",
            on ? "border-ink bg-ink text-white" : "border-[#d6d2cb] bg-white text-ink hover:bg-sunken")}>{o.label}</button>;
      })}
    </div>
  );
}
export const toggleIn = <V,>(list: V[], v: V) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0"><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm text-dim">{hint}</span>}</label>
      <Sw.Root id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} className="relative h-8 w-13 shrink-0 rounded-full bg-[#8f8994] transition data-[state=checked]:bg-ink disabled:opacity-50">
        <Sw.Thumb className="block size-6.5 translate-x-0.75 rounded-full bg-white shadow transition data-[state=checked]:translate-x-5.75" />
      </Sw.Root>
    </div>
  );
}
export function Slider({ value, onChange, min, max, step = 1, label }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; label: string }) {
  return (
    <Sl.Root value={[value]} onValueChange={([v]) => onChange(v!)} min={min} max={max} step={step} className="relative flex h-11 w-full touch-none items-center">
      <Sl.Track className="relative h-1.5 grow rounded-full bg-line"><Sl.Range className="absolute h-full rounded-full bg-ink" /></Sl.Track>
      <Sl.Thumb aria-label={label} className="block size-6 rounded-full border-2 border-ink bg-white shadow-soft" />
    </Sl.Root>
  );
}

/** A dialog on desktop, a sheet from the bottom on phones. */
export function Sheet({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-ink/40 data-[state=open]:animate-[fade-in_.2s]" />
        <D.Content {...(description ? {} : { "aria-describedby": undefined })} className={cn("fixed z-50 max-h-[90svh] w-full overflow-y-auto bg-card p-6 shadow-lift outline-none max-sm:inset-x-0 max-sm:bottom-0 max-sm:animate-rise max-sm:rounded-t-hero max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:top-1/2 sm:left-1/2 sm:-translate-1/2 sm:rounded-hero", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
          <div className="mb-4 flex items-start justify-between gap-4">
            <div><D.Title className="text-2xl">{title}</D.Title>{description && <D.Description className="mt-2 text-mute">{description}</D.Description>}</div>
            <D.Close asChild><Button variant="outline" size="icon" className="-mt-1 -mr-1" aria-label="Close"><X className="size-5" /></Button></D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
export function Confirm({ open, onOpenChange, title, body, action, onConfirm, loading }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; body: string; action: string; onConfirm: () => void; loading?: boolean }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} description={body}>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => onOpenChange(false)}>Keep it</Button><Button variant="danger" onClick={onConfirm} loading={loading}>{action}</Button></div>
    </Sheet>
  );
}

export function Menu({ trigger, items }: { trigger: ReactNode; items: ({ label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean } | false | null | undefined)[] }) {
  return (
    <M.Root modal={false}>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align="end" sideOffset={8} className="z-50 min-w-52 animate-pop rounded-xl border border-line bg-card p-1.5 shadow-lift">
          {items.filter((i) => !!i).map((i) => <M.Item key={i.label} onSelect={i.onSelect} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 font-medium outline-none data-[highlighted]:bg-sunken [&_svg]:size-4.5", i.danger && "text-danger")}>{i.icon}{i.label}</M.Item>)}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-card bg-[#ece9e5]", className)} />;

export function Empty({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="panel grid justify-items-center gap-3 px-6 py-10 text-center">
      {icon && <span aria-hidden className="mb-1 grid size-12 place-items-center rounded-xl bg-sunken text-mute [&_svg]:size-5.5">{icon}</span>}
      <h3 className="text-xl">{title}</h3>
      {children && <div className="max-w-[44ch] text-mute">{children}</div>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <div className="mt-10 mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 first:mt-0"><h2 className="text-[clamp(1.375rem,2.2vw,1.625rem)]">{children}</h2>{aside && <div className="pb-1 text-sm text-dim">{aside}</div>}</div>;
}
