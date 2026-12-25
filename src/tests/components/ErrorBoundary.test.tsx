import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../../components/ErrorBoundary";

const Bomb = ({ message }: { message: string }) => {
  throw new Error(message);
};

describe("ErrorBoundary", () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it("renders children when nothing throws", () => {
    render(
      <ErrorBoundary>
        <p>Healthy content</p>
      </ErrorBoundary>,
    );

    expect(screen.getByText("Healthy content")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the fallback with the exact error message and logs the failure", () => {
    render(
      <ErrorBoundary>
        <Bomb message="Waveform decode failed" />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Something went wrong" }),
    ).toBeTruthy();
    expect(screen.getByText("Waveform decode failed")).toBeTruthy();
    expect(consoleError).toHaveBeenCalledWith(
      "Unhandled render error",
      expect.objectContaining({ message: "Waveform decode failed" }),
      expect.any(String),
    );
  });

  it("falls back to a generic message when the error has no message", () => {
    render(
      <ErrorBoundary>
        <Bomb message="" />
      </ErrorBoundary>,
    );

    expect(
      screen.getByText("The editor hit an unexpected error."),
    ).toBeTruthy();
  });

  it("reloads the window from the recovery button", () => {
    const reload = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, reload },
    });

    try {
      render(
        <ErrorBoundary>
          <Bomb message="boom" />
        </ErrorBoundary>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Reload app" }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: originalLocation,
      });
    }
  });
});
