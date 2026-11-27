import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { SeededDog, DrawDog } from '@/lib/draw';

type Variant = 'primary' | 'outline' | 'quiet';

const VARIANT_CLASS: Record<Variant, string> = {
  primary: 'bg-show-red text-white hover:bg-show-red-deep',
  outline: 'border border-show-ink text-show-ink hover:bg-show-ink hover:text-white',
  quiet: 'border border-show-rule bg-white text-show-charcoal hover:text-show-ink',
};

export function Button({
  variant = 'outline',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'inline-flex min-h-10 items-center justify-center gap-2 px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        VARIANT_CLASS[variant],
        className,
      )}
    />
  );
}

/**
 * A button that asks once more before it acts. Used for anything that throws
 * work away: re-draws, locking, resets.
 */
export function ConfirmButton({
  label,
  message,
  confirmLabel = 'Yes, go ahead',
  onConfirm,
  variant = 'outline',
  disabled,
}: {
  label: string;
  message: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  variant?: Variant;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <Button variant={variant} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }

  return (
    <div role="alertdialog" className="w-full border border-show-red bg-white p-4">
      <p className="text-sm text-show-ink">{message}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button
          variant="primary"
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
        <Button variant="quiet" onClick={() => setAsking(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warn' | 'ok';
  children: ReactNode;
}) {
  return (
    <div
      role={tone === 'warn' ? 'alert' : undefined}
      className={cn(
        'border p-4 text-sm',
        tone === 'warn' && 'border-show-red bg-white text-show-red',
        tone === 'info' && 'border-show-rule bg-white text-show-charcoal',
        tone === 'ok' && 'border-show-rule bg-white text-show-ink',
      )}
    >
      {children}
    </div>
  );
}

export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="border border-show-rule bg-white p-5">
      {title && <p className="label mb-3">{title}</p>}
      {children}
    </section>
  );
}

/** Pedigree name with breed underneath, and the seed number when there is one. */
export function DogName({ dog, className }: { dog: DrawDog | SeededDog; className?: string }) {
  const seed = 'seed' in dog ? dog.seed : null;
  return (
    <span className={cn('block min-w-0', className)}>
      <span className="pedigree block text-sm text-show-ink">
        {dog.catalogueNumber !== undefined && (
          <span className="code mr-2 not-italic font-semibold normal-case">{dog.catalogueNumber}</span>
        )}
        {dog.pedigreeName}
      </span>
      <span className="block text-xs text-show-charcoal">
        {dog.breed}
        {seed !== null && <span className="code"> · seed {seed}</span>}
      </span>
    </span>
  );
}
