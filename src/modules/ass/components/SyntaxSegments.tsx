import { useAtomValue } from "jotai";
import type { CSSProperties } from "react";
import type { SyntaxColor } from "@/modules/ass/config/syntax";
import {
  syntaxColorsAtom,
  syntaxUnderlineEndpointsAtom,
} from "@/modules/settings/state/preferences";

type Segment = {
  text: string;
  category: string;
  underline: boolean;
  match: boolean;
};

/** Mantine palette color as a scheme-aware CSS value; "default" keeps the theme color. */
const textColor = (color: SyntaxColor | undefined) =>
  color && color !== "default"
    ? `var(--mantine-color-${color}-text)`
    : undefined;

/** Light Mantine tint for background categories. */
const backgroundColor = (color: SyntaxColor | undefined) =>
  color && color !== "default"
    ? `var(--mantine-color-${color}-light)`
    : undefined;

/** Editor background, used behind the highlighted text. */
export const useSyntaxBackground = () =>
  backgroundColor(useAtomValue(syntaxColorsAtom).background);

/** Renders tokenised ASS text with the colors chosen in settings. Find matches keep their highlight. */
export const SyntaxSegments = ({ segments }: { segments: Segment[] }) => {
  const colors = useAtomValue(syntaxColorsAtom);
  const underlineEnabled = useAtomValue(syntaxUnderlineEndpointsAtom);

  return segments.map((segment, index) => {
    const style: CSSProperties = {
      color: textColor(colors[segment.category as keyof typeof colors]),
      backgroundColor:
        segment.category === "error"
          ? backgroundColor(colors.errorBackground)
          : undefined,
      textDecoration:
        underlineEnabled && segment.underline ? "underline" : undefined,
    };
    const content = (
      <span
        className={
          segment.category === "text" ? undefined : `ass-${segment.category}`
        }
        style={style}
      >
        {segment.text}
      </span>
    );
    return segment.match ? (
      <mark key={index} className="find-match">
        {content}
      </mark>
    ) : (
      <span key={index}>{content}</span>
    );
  });
};
