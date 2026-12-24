import type { FormState } from "./actions";

type Props = React.InputHTMLAttributes<HTMLInputElement> & {
  name: string;
  label: string;
  state: FormState;
};

export function FormField({ name, label, state, ...input }: Props) {
  const error = state.fieldErrors?.[name]?.[0];
  return (
    <label className="block">
      <span className="mb-1 block text-sm">{label}</span>
      <input
        {...input}
        name={name}
        defaultValue={state.values?.[name] ?? input.defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className="w-full rounded border border-gray-400 px-3 py-2"
      />
      {error && (
        <span id={`${name}-error`} className="mt-1 block text-sm text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}
