import { Paper, Text } from "@mantine/core";
import type { AssStyle } from "../../utils/ass/types";
import { assColorToHex } from "../../utils/ass/styles";

export const StylePreview = ({ style }: { style: AssStyle }) => {
  const primaryMatch = /^&H[0-9a-f]{8}&?$/i.test(style.PrimaryColour);
  const previewColor = primaryMatch
    ? assColorToHex(style.PrimaryColour)
    : undefined;

  return (
    <Paper withBorder p="md" className="style-preview">
      <Text size="xs" c="dimmed" mb="xs">
        Font and text color preview (not an ASS renderer)
      </Text>
      <div
        style={{
          fontFamily: style.Fontname,
          // Capped so the sample fits the compact header preview.
          fontSize: Math.min(28, Math.max(1, Number(style.Fontsize) || 1)),
          fontWeight: Number(style.Bold) ? "bold" : "normal",
          fontStyle: Number(style.Italic) ? "italic" : "normal",
          textDecoration: [
            Number(style.Underline) ? "underline" : "",
            Number(style.StrikeOut) ? "line-through" : "",
          ].join(" "),
          color: previewColor,
        }}
      >
        The quick brown fox jumps over the lazy dog.
      </div>
    </Paper>
  );
};
