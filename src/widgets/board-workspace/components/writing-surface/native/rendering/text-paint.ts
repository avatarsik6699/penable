import { BoardConstants, BoardText, type TextItem } from "~/entities/board";
import { Messages } from "~/shared/lib/messages";
import { Theme, type ThemeTypes } from "~/shared/lib/theme";
import type { RenderingContext } from "./rendering-context.types";

const font = `${BoardText.fontSize}px "Segoe UI", system-ui, sans-serif`;
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function display(text: string) {
  return text.replace(/\n$/, "").replace(/\t/g, "    ");
}

function layout(
  context: Pick<RenderingContext, "font" | "measureText" | "save" | "restore">,
  value: string,
  width: number,
): Pick<TextItem, "text" | "width" | "lines"> {
  const text = value.replace(/\r\n?/g, "\n");

  if (text.length > BoardText.maxLength)
    throw Messages.error(Messages.create("boardTextTooLong"));

  if (!text.trim()) throw Messages.error(Messages.create("boardTextEmpty"));

  const lines: number[] = [];
  let offset = 0;

  const append = (position: number) => {
    if (lines.length === BoardText.maxLines)
      throw Messages.error(Messages.create("boardTextTooManyLines"));

    lines.push(position);
  };

  context.save();

  try {
    context.font = font;

    for (const paragraph of text.split("\n")) {
      append(offset);

      const parts = Array.from(segmenter.segment(paragraph));
      let start = 0;

      while (start < parts.length) {
        const startOffset = parts[start]!.index;

        const fits = (count: number) => {
          const end = parts[start + count]?.index ?? paragraph.length;

          return (
            context.measureText(display(paragraph.slice(startOffset, end)))
              .width <= width
          );
        };

        const remaining = parts.length - start;

        if (remaining <= 1 || fits(remaining)) break;

        let low = 1,
          high = remaining;

        while (low + 1 < high) {
          const mid = (low + high) >> 1;

          if (fits(mid)) low = mid;
          else high = mid;
        }

        let next = start + low;

        for (let i = next - 1; i > start; i--) {
          if (/\s/u.test(parts[i]!.segment)) {
            next = i + 1;
            break;
          }
        }

        append(offset + parts[next]!.index);
        start = next;
      }

      offset += paragraph.length + 1;
    }
  } finally {
    context.restore();
  }

  return { text, width, lines };
}

function paint(
  context: RenderingContext,
  item: TextItem,
  theme: ThemeTypes.Effective,
) {
  context.globalAlpha = 1;
  context.fillStyle = Theme.color(BoardConstants.INK, theme);
  context.font = font;
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.direction = "ltr";

  for (let row = 0; row < item.lines.length; row++) {
    const start = item.lines[row]!;
    const content = display(item.text.slice(start, item.lines[row + 1]));

    if (content)
      context.fillText(
        content,
        0,
        row * BoardText.lineHeight + BoardText.fontSize,
        item.width,
      );
  }
}

export const TextPaint = { layout, paint };
