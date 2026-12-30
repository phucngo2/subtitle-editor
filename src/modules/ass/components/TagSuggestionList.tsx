import { useEffect, useRef, type CSSProperties } from "react";
import type { TagSuggestion } from "@/modules/ass/utils/tagHelp";

export const TAG_SUGGESTIONS_WIDTH = 300;

type TagSuggestionListProps = {
  items: TagSuggestion[];
  activeIndex: number;
  onHover: (index: number) => void;
  onPick: (index: number) => void;
  style: CSSProperties;
};

/** Floating list of ASS tags offered while typing a backslash, styled like the app's frosted surfaces. */
export const TagSuggestionList = ({
  items,
  activeIndex,
  onHover,
  onPick,
  style,
}: TagSuggestionListProps) => {
  const activeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex]);

  return (
    <div
      role="listbox"
      aria-label="ASS tag suggestions"
      className="tag-suggestions glass-bar"
      style={{ width: TAG_SUGGESTIONS_WIDTH, ...style }}
    >
      {items.map((item, index) => (
        <div
          key={item.label}
          ref={index === activeIndex ? activeRef : undefined}
          role="option"
          aria-selected={index === activeIndex}
          className="tag-suggestion"
          // Keeps focus in the textarea while the item is clicked.
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => onHover(index)}
          onClick={() => onPick(index)}
        >
          <div className="tag-suggestion-name">{item.label}</div>
          <div className="tag-suggestion-description">{item.description}</div>
        </div>
      ))}
    </div>
  );
};
