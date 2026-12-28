import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  forwardRef,
  Fragment,
  useImperativeHandle,
  type ReactNode,
} from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubtitleList } from "@/modules/subtitles/components/SubtitleList";
import { theme } from "@/config/theme";
import { getDefaultStore } from "jotai";
import {
  EMPTY_LIST_FILTER,
  listFilterAtom,
  showListFilterAtom,
} from "@/modules/subtitles/state/subtitleList";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { tagHighlightAtom } from "@/modules/settings/state/preferences";
import { RESET } from "jotai/utils";

const virtuoso = vi.hoisted(() => ({ scrollIntoView: vi.fn() }));

// Virtuoso needs a measured scroller, which jsdom does not provide. The stand-in renders every row.
vi.mock("react-virtuoso", () => {
  type MockProps = {
    data: SubtitleItem[];
    context: unknown;
    itemContent: (index: number, item: SubtitleItem, ctx: unknown) => ReactNode;
    scrollerRef: (element: HTMLElement | null) => void;
  };
  const Virtuoso = forwardRef<
    { scrollIntoView: typeof virtuoso.scrollIntoView },
    MockProps
  >(({ data, context, itemContent, scrollerRef }, ref) => {
    useImperativeHandle(ref, () => ({
      scrollIntoView: virtuoso.scrollIntoView,
    }));
    return (
      <div ref={scrollerRef}>
        {data.map((item, index) => (
          <Fragment key={item.id}>{itemContent(index, item, context)}</Fragment>
        ))}
      </div>
    );
  });
  return { Virtuoso };
});

const makeEvents = (): SubtitleItem[] => [
  createSubtitleItem({ id: "a", start: 0, end: 2000, text: "Hello" }),
  createSubtitleItem({ id: "b", start: 2000, end: 3000, text: "" }),
  createSubtitleItem({
    id: "c",
    start: 3000,
    end: 3500,
    text: "Fast {\\b1}text{\\b0}",
  }),
];

const row = (id: string) =>
  document.querySelector<HTMLElement>(`[data-subtitle-id="${id}"]`)!;

const renderList = (
  overrides: Partial<Parameters<typeof SubtitleList>[0]> = {},
) => {
  const props = {
    events: makeEvents(),
    selectedIds: new Set<string>(),
    onSelectionChange: vi.fn(),
    onMove: vi.fn(),
    onInsertBefore: vi.fn(),
    onInsertAfter: vi.fn(),
    onDuplicate: vi.fn(),
    onToggleComment: vi.fn(),
    onSortByTime: vi.fn(),
    onSwap: vi.fn(),
    revealRequest: null,
    ...overrides,
  };
  const ui = (next: typeof props) => (
    <MantineProvider theme={theme}>
      <SubtitleList {...next} />
    </MantineProvider>
  );
  const utils = render(ui(props));
  return {
    props,
    ...utils,
    rerenderWith: (next: Partial<typeof props>) =>
      utils.rerender(ui({ ...props, ...next })),
  };
};

describe("SubtitleList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom lacks these DOM APIs, which the list uses for hit testing and pointer capture.
    document.elementFromPoint = vi.fn(() => null);
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    Element.prototype.hasPointerCapture = vi.fn(() => true);
  });

  afterEach(() => {
    Reflect.deleteProperty(document, "elementFromPoint");
    getDefaultStore().set(tagHighlightAtom, RESET);
  });

  it("shows an empty-state hint when there are no subtitles", () => {
    renderList({ events: [] });

    expect(
      screen.getByText("No subtitles yet. Click Add to create one."),
    ).toBeTruthy();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("renders index, timing, characters, CPS and plain text for each row", () => {
    renderList({
      events: [
        createSubtitleItem({
          id: "fast",
          start: 0,
          end: 1000,
          text: "This line is far too quick to read",
        }),
      ],
    });

    const item = row("fast");
    expect(item.getAttribute("aria-selected")).toBe("false");
    expect(item.querySelector(".subtitle-row-index")!.textContent).toBe("1");
    expect(item.querySelector(".subtitle-row-cps")!.classList).toContain(
      "danger",
    );
    expect(item.querySelector(".subtitle-row-text")!.textContent).toBe(
      "This line is far too quick to read",
    );
  });

  it("colours override tags in the text when tag highlighting is on", () => {
    const store = getDefaultStore();
    store.set(tagHighlightAtom, true);
    renderList({
      events: [
        createSubtitleItem({
          id: "tagged",
          start: 0,
          end: 1000,
          text: "{\\b1}a{\\b0}",
        }),
      ],
    });

    const text = row("tagged").querySelector(".subtitle-row-text")!;
    expect(text.textContent).toBe("{\\b1}a{\\b0}");
    const tags = [...text.querySelectorAll(".ass-override-tag")].map(
      (el) => el.textContent,
    );
    expect(tags).toEqual(["\\b", "\\b"]);
  });

  it("marks an empty subtitle and styles a warning-level reading speed", () => {
    renderList();

    expect(row("b").querySelector(".subtitle-row-text")!.textContent).toBe(
      "(empty)",
    );
    expect(row("c").querySelector(".subtitle-row-text")!.textContent).toBe(
      "Fast {\\b1}text{\\b0}",
    );
    // 9 visible characters over 0.5s is 18 characters per second.
    expect(row("c").querySelector(".subtitle-row-cps")!.textContent).toBe("18");
    expect(row("c").querySelector(".subtitle-row-cps")!.classList).toContain(
      "warning",
    );
  });

  it("selects one row on click and extends from the anchor with shift-click", () => {
    const { props } = renderList();

    fireEvent.pointerDown(row("a"), { button: 0, pointerId: 1 });
    expect(props.onSelectionChange).toHaveBeenLastCalledWith(["a"]);
    fireEvent.pointerUp(window, { pointerId: 1 });

    fireEvent.pointerDown(row("c"), {
      button: 0,
      pointerId: 2,
      shiftKey: true,
    });
    expect(props.onSelectionChange).toHaveBeenLastCalledWith(["a", "b", "c"]);
    fireEvent.pointerUp(window, { pointerId: 2 });
  });

  it("highlights unselected rows that overlap the selection in time", () => {
    const events = [
      createSubtitleItem({ id: "a", start: 0, end: 2000, text: "A" }),
      createSubtitleItem({ id: "b", start: 1500, end: 2500, text: "B" }),
      createSubtitleItem({ id: "c", start: 3000, end: 3500, text: "C" }),
    ];
    renderList({ events, selectedIds: new Set(["a"]) });
    expect(row("a").classList.contains("selected")).toBe(true);
    expect(row("a").classList.contains("overlap")).toBe(false);
    expect(row("b").classList.contains("overlap")).toBe(true);
    expect(row("c").classList.contains("overlap")).toBe(false);
  });

  it("toggles a row in the selection with ctrl-click", () => {
    const { props } = renderList({ selectedIds: new Set(["a"]) });

    fireEvent.pointerDown(row("c"), { button: 0, pointerId: 1, ctrlKey: true });
    expect(props.onSelectionChange).toHaveBeenLastCalledWith(["a", "c"]);
    fireEvent.pointerUp(window, { pointerId: 1 });
  });

  it("drag-selects the rows the pointer passes over", () => {
    const { props } = renderList();
    const hitRows = [row("b"), row("c")];
    document.elementFromPoint = vi.fn(() => hitRows.shift() ?? null);

    fireEvent.pointerDown(row("a"), { button: 0, pointerId: 1 });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
    });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
    });
    fireEvent.pointerUp(window, { pointerId: 1 });

    expect(props.onSelectionChange).toHaveBeenLastCalledWith(["a", "b", "c"]);
  });

  it("reorders a row by dragging its grip onto another row", () => {
    const { props } = renderList();
    const grip = screen.getByRole("button", { name: "Reorder subtitle 1" });
    document.elementFromPoint = vi.fn(() => row("c"));

    fireEvent.pointerDown(grip, { button: 0, pointerId: 3 });
    fireEvent.pointerMove(grip, { pointerId: 3, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(grip, { pointerId: 3 });

    expect(props.onMove).toHaveBeenCalledWith(0, 2);
    expect(props.onSelectionChange).not.toHaveBeenCalled();
  });

  it("does not reorder when the grip is released over its own row", () => {
    const { props } = renderList();
    const grip = screen.getByRole("button", { name: "Reorder subtitle 2" });
    document.elementFromPoint = vi.fn(() => row("b"));

    fireEvent.pointerDown(grip, { button: 0, pointerId: 4 });
    fireEvent.pointerMove(grip, { pointerId: 4, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(grip, { pointerId: 4 });

    expect(props.onMove).not.toHaveBeenCalled();
  });

  it("scrolls to a revealed row only when a new reveal request arrives", () => {
    const { rerenderWith } = renderList();
    expect(virtuoso.scrollIntoView).not.toHaveBeenCalled();

    rerenderWith({ revealRequest: { id: "c" } });
    expect(virtuoso.scrollIntoView).toHaveBeenCalledWith({
      index: 2,
      behavior: "auto",
    });
  });

  it("lists every line while the filter bar is hidden, and filters again when shown", () => {
    const store = getDefaultStore();
    store.set(listFilterAtom, { ...EMPTY_LIST_FILTER, query: "hello" });
    const rows = () =>
      [...document.querySelectorAll("[data-subtitle-id]")].map(
        (row) => (row as HTMLElement).dataset.subtitleId,
      );
    try {
      const { rerenderWith } = renderList();
      expect(rows()).toEqual(["a"]);

      store.set(showListFilterAtom, false);
      rerenderWith({});
      expect(rows()).toEqual(["a", "b", "c"]);
    } finally {
      store.set(showListFilterAtom, true);
      store.set(listFilterAtom, EMPTY_LIST_FILTER);
    }
  });
});
