import { notifications } from "@mantine/notifications";
import { describe, expect, it, vi } from "vitest";
import { notify } from "../../utils/notify";

vi.mock("@mantine/notifications", () => ({
  notifications: { show: vi.fn() },
}));

describe("notify", () => {
  it("shows the message as a toast", () => {
    notify("Saved");
    expect(notifications.show).toHaveBeenCalledWith({ message: "Saved" });
  });
});
