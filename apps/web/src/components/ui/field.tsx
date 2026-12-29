import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";

interface BaseFieldProps {
  label: string;
  helper?: string;
  error?: string;
  maxLength?: number;
  currentLength?: number;
  trailingAction?: ReactNode;
}

export type TextFieldProps = BaseFieldProps & InputHTMLAttributes<HTMLInputElement>;

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, helper, error, maxLength, currentLength, trailingAction, className = "", id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = helper ? `${inputId}-helper` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-[15px] leading-5 font-semibold text-text">
          {label}
        </label>
        {typeof maxLength === "number" && typeof currentLength === "number" ? (
          <span className="text-[14px] leading-5 text-text-muted">
            {currentLength}/{maxLength}
          </span>
        ) : null}
      </div>
      <div className="relative flex items-center">
        <input
          ref={ref}
          id={inputId}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`min-h-11 w-full rounded-lg border bg-surface px-3 py-2 text-base text-text placeholder:text-text-muted disabled:opacity-60 ${
            error ? "border-danger" : "border-control-border"
          } ${trailingAction ? "pr-14" : ""} ${className}`}
          {...props}
        />
        {trailingAction ? <div className="absolute right-1.5">{trailingAction}</div> : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-[14px] leading-5 text-danger">
          {error}
        </p>
      ) : null}
      {helper ? (
        <p id={helperId} className="text-[14px] leading-5 text-text-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
});

export type TextAreaProps = BaseFieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>;

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, helper, error, maxLength, currentLength, className = "", id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = helper ? `${inputId}-helper` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-[15px] leading-5 font-semibold text-text">
          {label}
        </label>
        {typeof maxLength === "number" && typeof currentLength === "number" ? (
          <span className="text-[14px] leading-5 text-text-muted">
            {currentLength}/{maxLength}
          </span>
        ) : null}
      </div>
      <textarea
        ref={ref}
        id={inputId}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`w-full rounded-lg border bg-surface px-3 py-2 text-base text-text placeholder:text-text-muted disabled:opacity-60 ${
          error ? "border-danger" : "border-control-border"
        } ${className}`}
        {...props}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-[14px] leading-5 text-danger">
          {error}
        </p>
      ) : null}
      {helper ? (
        <p id={helperId} className="text-[14px] leading-5 text-text-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
});
