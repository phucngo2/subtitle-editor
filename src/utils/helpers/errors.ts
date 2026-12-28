/** The message of an Error, or the value converted to a string. */
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** True when the error comes from an aborted file picker or save dialog. */
export const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";
