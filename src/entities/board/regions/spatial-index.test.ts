import { describe, expect, it } from "vitest";
import { BoardConstants, type BoardItem, type Stroke } from "../board.types";
import { BoardTransforms } from "../transforms";
import { BoardRegions } from "./regions";
import { BoardSpatialIndex } from "./spatial-index";

function stroke(
  id: number,
  x: number,
  y: number,
  dx = 40,
  dy = 10,
  extra: Partial<Stroke> = {},
): Stroke {
  return {
    id,
    color: BoardConstants.INK,
    width: 4,
    points: [
      { x, y, pressure: 0.5, time: 0 },
      { x: x + dx, y: y + dy, pressure: 0.5, time: 16 },
    ],
    ...extra,
  };
}

describe("spatial grid index", () => {
  it("returns null below the indexing threshold", () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      stroke(i + 1, i * 20, 0),
    );

    expect(BoardSpatialIndex.create(items)).toBeNull();
  });

  it("matches linear conservative bounds filtering and preserves exact Z-order across mixed items", () => {
    const items: BoardItem[] = [];

    for (let i = 0; i < 400; i++) {
      const col = (i % 20) - 10;
      const row = Math.floor(i / 20) - 10;
      const baseX = col * 300;
      const baseY = row * 300;

      if (i % 17 === 0) {
        items.push(
          stroke(i + 1, 0, 0, 50, 20, {
            matrix: BoardTransforms.around(
              { x: baseX, y: baseY },
              1.5,
              0.8,
              35,
            ),
          }),
        );
      } else if (i % 19 === 0) {
        items.push(
          stroke(i + 1, baseX, baseY, 120, 60, {
            clip: BoardRegions.rectangle(
              { x: baseX + 10, y: baseY + 5 },
              { x: baseX + 60, y: baseY + 40 },
            ),
            translation: { x: 25, y: -15 },
          }),
        );
      } else if (i === 250) {
        // Oversized diagonal spanning many grid cells.
        items.push(stroke(i + 1, -6000, -6000, 12000, 12000));
      } else {
        items.push(stroke(i + 1, baseX, baseY));
      }
    }

    const index = BoardSpatialIndex.create(items)!;

    expect(index).not.toBeNull();

    const queries = [
      { left: -400, right: 400, top: -400, bottom: 400 },
      { left: -3200, right: -2500, top: -3200, bottom: -2500 },
      { left: 1000, right: 1600, top: 800, bottom: 1400 },
      { left: 50000, right: 51000, top: 50000, bottom: 51000 },
    ];

    for (const query of queries) {
      const indexed = index.query(query);

      const linear = items.filter((item) => {
        const b = BoardSpatialIndex.itemWorldBounds(item);

        return (
          b !== null &&
          b.left <= query.right &&
          b.right >= query.left &&
          b.top <= query.bottom &&
          b.bottom >= query.top
        );
      });

      // Every item whose conservative bounds overlap the query MUST be returned.
      for (const expected of linear) expect(indexed).toContain(expected);

      // Exact Z-order must be strictly ascending by original index.
      const positions = indexed.map((item) => items.indexOf(item));

      for (let i = 1; i < positions.length; i++)
        expect(positions[i]!).toBeGreaterThan(positions[i - 1]!);

      // Distant query must cull nearly everything except the oversized diagonal (if any) or none.
      if (query.left === 50000) expect(indexed.length).toBeLessThanOrEqual(1);
    }

    // Inverted query box returns empty without falling back to full scan.
    expect(index.query({ left: 100, right: 0, top: 100, bottom: 0 })).toEqual(
      [],
    );
  });

  it("includes items placed directly on exact 512-unit cell boundaries", () => {
    const items: BoardItem[] = Array.from({ length: 260 }, (_, i) =>
      stroke(i + 1, i === 0 ? 512 : i === 1 ? -512 : 10000 + i * 20, 0, 0, 0),
    );

    const index = BoardSpatialIndex.create(items)!;

    expect(
      index.query({ left: 511, right: 513, top: -5, bottom: 5 }),
    ).toContain(items[0]);

    expect(
      index.query({ left: -513, right: -511, top: -5, bottom: 5 }),
    ).toContain(items[1]);
  });
});
