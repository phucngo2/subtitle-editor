import { notifications } from "@mantine/notifications";

const FALLBACK_TITLE = "Something went wrong";

const toMessage = (value: unknown): string => {
  if (value instanceof Error) return value.message;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

const showErrorToast = (message: string) => {
  notifications.show({
    message: message.trim() || FALLBACK_TITLE,
    color: "red",
    autoClose: 6000,
  });
};

/**
 * Listens for uncaught errors and unhandled promise rejections anywhere in the app.
 * Logs full details to the console and shows a brief toast.
 * Errors caught by ErrorBoundary are not routed here.
 */
export const installGlobalErrorHandlers = () => {
  window.addEventListener("error", (event: ErrorEvent) => {
    console.error("[global error]", {
      message: event.message,
      source: event.filename,
      line: event.lineno,
      column: event.colno,
      error: event.error,
      stack: event.error instanceof Error ? event.error.stack : undefined,
    });
    showErrorToast(toMessage(event.error ?? event.message));
  });

  window.addEventListener(
    "unhandledrejection",
    (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      console.error("[unhandled rejection]", {
        reason,
        stack: reason instanceof Error ? reason.stack : undefined,
      });
      showErrorToast(toMessage(reason));
    },
  );
};
