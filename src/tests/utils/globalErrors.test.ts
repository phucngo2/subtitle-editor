import { notifications } from "@mantine/notifications";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { installGlobalErrorHandlers } from "../../utils/globalErrors";

vi.mock("@mantine/notifications", () => ({
  notifications: { show: vi.fn() },
}));

const show = vi.mocked(notifications.show);

const dispatchError = (init: ErrorEventInit) =>
  window.dispatchEvent(new ErrorEvent("error", init));

const dispatchRejection = (reason: unknown) => {
  const event = new Event("unhandledrejection") as Event & {
    reason: unknown;
  };
  Object.assign(event, { reason });
  window.dispatchEvent(event);
};

beforeAll(() => {
  installGlobalErrorHandlers();
});

beforeEach(() => {
  show.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("installGlobalErrorHandlers", () => {
  it("shows an uncaught Error's message as a red toast and logs details", () => {
    const error = new Error("boom");
    dispatchError({ message: "Uncaught Error: boom", error });

    expect(show).toHaveBeenCalledWith({
      message: "boom",
      color: "red",
      autoClose: 6000,
    });
    expect(console.error).toHaveBeenCalledWith(
      "[global error]",
      expect.objectContaining({ error, stack: error.stack }),
    );
  });

  it("uses the event message when the error object is missing", () => {
    dispatchError({ message: "Script error." });
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Script error." }),
    );
  });

  it("falls back to a generic title when the message is blank", () => {
    dispatchError({ message: "   ", error: "   " });
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Something went wrong" }),
    );
  });

  it("ignores the harmless ResizeObserver loop notice", () => {
    dispatchError({
      message: "ResizeObserver loop completed with undelivered notifications.",
    });
    dispatchError({ message: "ResizeObserver loop limit exceeded" });
    expect(show).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it("describes unhandled rejections with strings, objects, and unserializable values", () => {
    dispatchRejection("network down");
    expect(show).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: "network down" }),
    );

    dispatchRejection({ code: 42 });
    expect(show).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: '{"code":42}' }),
    );

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    dispatchRejection(circular);
    expect(show).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: "[object Object]" }),
    );
  });
});
