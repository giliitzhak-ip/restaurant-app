type Props = React.InputHTMLAttributes<HTMLInputElement> & { name: string; label: string; errors?: Record<string, string>; hint?: string };

export function Field({ name, label, errors, hint, className, ...rest }: Props) {
  const err = errors?.[name];
  const id = `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
        {rest.required && <span className="text-red-600" aria-hidden> *</span>}
      </label>
      <input id={id} name={name} className={`input ${err ? "border-red-500" : ""}`} aria-invalid={err ? true : undefined} aria-describedby={err ? `${id}-err` : hint ? `${id}-hint` : undefined} {...rest} />
      {hint && !err && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">{hint}</p>}
      {err && <p id={`${id}-err`} className="mt-1 text-sm text-red-700">{err}</p>}
    </div>
  );
}
