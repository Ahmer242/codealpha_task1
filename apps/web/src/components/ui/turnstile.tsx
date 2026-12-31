"use client";

import Script from "next/script";
import { useEffect, useRef, useSyncExternalStore } from "react";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action?: string;
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const turnstileReadyListeners = new Set<() => void>();

function subscribeTurnstileReady(callback: () => void): () => void {
  turnstileReadyListeners.add(callback);
  return () => {
    turnstileReadyListeners.delete(callback);
  };
}

function notifyTurnstileReady(): void {
  for (const listener of turnstileReadyListeners) {
    listener();
  }
}

function getTurnstileReadySnapshot(): boolean {
  return typeof window !== "undefined" && Boolean(window.turnstile);
}

function getServerTurnstileReadySnapshot(): boolean {
  return false;
}

export interface TurnstileFieldProps {
  action?: string;
  onTokenChange: (token: string | undefined) => void;
  resetCounter?: number;
}

export function TurnstileField({ action, onTokenChange, resetCounter = 0 }: TurnstileFieldProps) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const scriptLoaded = useSyncExternalStore(
    subscribeTurnstileReady,
    getTurnstileReadySnapshot,
    getServerTurnstileReadySnapshot,
  );

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    if (!siteKey || !scriptLoaded || !containerRef.current || !window.turnstile) {
      return;
    }

    if (widgetIdRef.current) {
      window.turnstile.remove(widgetIdRef.current);
      widgetIdRef.current = null;
    }

    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      ...(action ? { action } : {}),
      callback: (token) => {
        onTokenChangeRef.current(token);
      },
      "expired-callback": () => {
        onTokenChangeRef.current(undefined);
      },
      "error-callback": () => {
        onTokenChangeRef.current(undefined);
      },
    });

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, action, scriptLoaded]);

  useEffect(() => {
    if (resetCounter > 0 && widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
      onTokenChangeRef.current(undefined);
    }
  }, [resetCounter]);

  if (!siteKey) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onLoad={notifyTurnstileReady}
      />
      <div ref={containerRef} />
    </div>
  );
}
