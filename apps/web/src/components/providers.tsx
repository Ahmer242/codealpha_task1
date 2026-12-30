"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { setAuthRedirectHandler } from "@/lib/api-client";
import { Button } from "./ui/button";

export type ThemePreference = "system" | "light" | "dark";

interface ThemeContextValue {
  theme: ThemePreference;
  setTheme: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ToastItem {
  id: string;
  message: string;
  variant: "info" | "success" | "danger";
  onRetry?: () => void;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const THEME_STORAGE_KEY = "circle-theme";
const THEME_EVENT = "circle-theme-change";

function applyThemeClass(theme: ThemePreference): void {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  if (theme === "light") {
    root.classList.add("light");
    root.setAttribute("data-theme", "light");
  } else if (theme === "dark") {
    root.classList.add("dark");
    root.setAttribute("data-theme", "dark");
  } else {
    root.removeAttribute("data-theme");
  }
}

function subscribeTheme(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getThemeSnapshot(): ThemePreference {
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
}

function getServerThemeSnapshot(): ThemePreference {
  return "system";
}

export function AppProviders({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  useEffect(() => {
    setAuthRedirectHandler((path) => {
      router.replace(path);
    });
    return () => {
      setAuthRedirectHandler(null);
    };
  }, [router]);

  const setTheme = useCallback((next: ThemePreference) => {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 6000);
    },
    [dismissToast],
  );

  const themeValue = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  const toastValue = useMemo(() => ({ showToast }), [showToast]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={themeValue}>
        <ToastContext.Provider value={toastValue}>
          {children}
          <div
            aria-live="polite"
            aria-atomic="true"
            className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-lg ${
                  toast.variant === "danger"
                    ? "border-danger bg-surface text-danger"
                    : toast.variant === "success"
                      ? "border-success bg-surface text-success"
                      : "border-border bg-surface text-text"
                }`}
              >
                <span className="text-[15px] leading-5 font-semibold">{toast.message}</span>
                <div className="flex items-center gap-2">
                  {toast.onRetry ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        dismissToast(toast.id);
                        toast.onRetry?.();
                      }}
                    >
                      Retry
                    </Button>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => {
                      dismissToast(toast.id);
                    }}
                    className="min-h-11 min-w-11 rounded-full text-sm text-text-muted hover:text-text"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </ToastContext.Provider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside AppProviders");
  }
  return ctx;
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside AppProviders");
  }
  return ctx;
}
