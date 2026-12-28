import { Textarea, type TextareaProps } from "@mantine/core";
import { useAtomValue } from "jotai";
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
  type UIEvent,
} from "react";
import { findHighlightAtom } from "@/modules/subtitles/state/findHighlight";
import { tagHighlightSegments } from "@/modules/ass/utils/tagHighlight";
import {
  SyntaxSegments,
  useSyntaxBackground,
} from "@/modules/ass/components/SyntaxSegments";

type HighlightedTextareaProps = Omit<TextareaProps, "ref" | "styles"> & {
  /** Text shown in the textarea. Matches of the active Find query are highlighted behind it. */
  value: string;
  textareaRef?: Ref<HTMLTextAreaElement>;
  highlightAss?: boolean;
  /** Lines whose effect is a karaoke template also highlight `!expr!` and `$variable` tokens. */
  karaokeTemplate?: boolean;
};

/** Copies the textarea's text metrics so the mirror lines up with the glyphs. */
const readMetrics = (el: HTMLTextAreaElement): CSSProperties => {
  const cs = getComputedStyle(el);
  return {
    fontFamily: cs.fontFamily,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    fontStyle: cs.fontStyle,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    paddingTop: cs.paddingTop,
    paddingRight: cs.paddingRight,
    paddingBottom: cs.paddingBottom,
    paddingLeft: cs.paddingLeft,
    borderTopWidth: cs.borderTopWidth,
    borderRightWidth: cs.borderRightWidth,
    borderBottomWidth: cs.borderBottomWidth,
    borderLeftWidth: cs.borderLeftWidth,
  };
};

/**
 * Textarea that highlights Find matches. The text is drawn in a mirror layer behind a transparent textarea, so the
 * caret and editing keep working.
 */
export const HighlightedTextarea = ({
  value,
  textareaRef,
  highlightAss = false,
  karaokeTemplate = false,
  onScroll,
  ...props
}: HighlightedTextareaProps) => {
  const highlight = useAtomValue(findHighlightAtom);
  const syntaxBackground = useSyntaxBackground();
  const innerRef = useRef<HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<CSSProperties>({});

  const setRefs = (el: HTMLTextAreaElement | null) => {
    innerRef.current = el;
    if (typeof textareaRef === "function") textareaRef(el);
    else if (textareaRef) {
      (textareaRef as { current: HTMLTextAreaElement | null }).current = el;
    }
  };

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const measure = () => setMetrics(readMetrics(el));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const active = (!!highlight?.query || highlightAss) && value.length > 0;
  const segments = active
    ? tagHighlightSegments(
        value,
        highlight?.query ?? "",
        highlight?.matchCase ?? false,
        highlightAss,
        karaokeTemplate,
        highlight?.useRegex ?? false,
      )
    : [];

  useLayoutEffect(() => {
    if (!active || !innerRef.current || !mirrorRef.current) return;
    mirrorRef.current.scrollTop = innerRef.current.scrollTop;
    mirrorRef.current.scrollLeft = innerRef.current.scrollLeft;
  }, [active]);

  return (
    <div style={{ position: "relative" }}>
      {active && (
        <div
          ref={mirrorRef}
          aria-hidden="true"
          className="highlight-mirror"
          style={{
            ...metrics,
            position: "absolute",
            inset: 0,
            overflow: "hidden",
            whiteSpace: "pre-wrap",
            overflowWrap: "break-word",
            color: "var(--mantine-color-text)",
            background: syntaxBackground,
            pointerEvents: "none",
            borderStyle: "solid",
            borderColor: "transparent",
            boxSizing: "border-box",
          }}
        >
          <SyntaxSegments segments={segments} />
          {/* A trailing zero-width space keeps the last empty line the textarea shows. */}
          {"\u200b"}
        </div>
      )}
      <Textarea
        {...props}
        ref={setRefs}
        value={value}
        onScroll={(e: UIEvent<HTMLTextAreaElement>) => {
          if (mirrorRef.current) {
            mirrorRef.current.scrollTop = e.currentTarget.scrollTop;
            mirrorRef.current.scrollLeft = e.currentTarget.scrollLeft;
          }
          onScroll?.(e);
        }}
        styles={{
          input: active
            ? {
                position: "relative",
                background: "transparent",
                color: "transparent",
                caretColor: "var(--mantine-color-text)",
              }
            : syntaxBackground
              ? { background: syntaxBackground }
              : {},
        }}
      />
    </div>
  );
};
