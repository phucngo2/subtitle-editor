import { describe, expect, it } from "vitest";
import { commit, createHistory, undo } from "@/modules/subtitles/utils/history";

describe("configurable history limit", () => {
  it("trims old history when a lower limit is applied, including coalesced edits", () => {
    let history = createHistory(0);
    history = commit(history, 1, null, 3);
    history = commit(history, 2, null, 3);
    history = commit(history, 3, "typing", 3);
    history = commit(history, 4, "typing", 1);
    expect(history.past).toEqual([2]);
    expect(undo(history).present).toBe(2);
  });
});
