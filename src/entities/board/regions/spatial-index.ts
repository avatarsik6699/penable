import type { BoardItem } from "../board.types";
import { BoardTransforms } from "../transforms";
import { InkBoundsQueries } from "./modules/ink";
import { RegionMask } from "./modules/mask";
import type { InkBounds } from "./regions.types";

const CELL_SIZE = 512;
const MIN_INDEX_ITEMS = 256;
const MAX_ITEM_CELLS = 64;
const MAX_QUERY_CELLS = 4096;
const CELL_BIAS = 0x400000;
const CELL_STRIDE = 0x800000;

function cellKey(cx: number, cy: number): number | null {
  if (cx < -CELL_BIAS || cx >= CELL_BIAS || cy < -CELL_BIAS || cy >= CELL_BIAS)
    return null;

  return (cx + CELL_BIAS) * CELL_STRIDE + (cy + CELL_BIAS);
}

function itemWorldBounds(item: BoardItem): InkBounds | null {
  const source = InkBoundsQueries.sourceBounds(item);

  if (!source) return null;

  const clip = item.clip ? RegionMask.maskBounds(item.clip) : null;

  const local = clip
    ? {
        left: Math.max(source.left, clip.left),
        right: Math.min(source.right, clip.right),
        top: Math.max(source.top, clip.top),
        bottom: Math.min(source.bottom, clip.bottom),
      }
    : source;

  if (local.left > local.right || local.top > local.bottom) return null;

  if (item.matrix) return BoardTransforms.bounds(local, item.matrix);

  if (!item.translation) return local;

  return {
    left: local.left + item.translation.x,
    right: local.right + item.translation.x,
    top: local.top + item.translation.y,
    bottom: local.bottom + item.translation.y,
  };
}

export class SpatialIndex {
  private readonly cells = new Map<number, number[]>();
  private readonly oversized: number[] = [];
  private stamps: Int32Array;
  private stamp = 0;

  constructor(private readonly items: readonly BoardItem[]) {
    this.stamps = new Int32Array(items.length);

    for (let index = 0; index < items.length; index++) {
      this.insert(index, items[index]!);
    }
  }

  private insert(index: number, item: BoardItem) {
    const bounds = itemWorldBounds(item);

    if (!bounds) return;

    const minX = Math.floor(bounds.left / CELL_SIZE),
      maxX = Math.floor(bounds.right / CELL_SIZE),
      minY = Math.floor(bounds.top / CELL_SIZE),
      maxY = Math.floor(bounds.bottom / CELL_SIZE);

    const span = (maxX - minX + 1) * (maxY - minY + 1);

    if (
      !Number.isFinite(span) ||
      span > MAX_ITEM_CELLS ||
      cellKey(minX, minY) === null ||
      cellKey(maxX, maxY) === null
    ) {
      this.oversized.push(index);

      return;
    }

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const key = cellKey(cx, cy)!;
        let bucket = this.cells.get(key);

        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }

        bucket.push(index);
      }
    }
  }

  query(bounds: InkBounds): readonly BoardItem[] {
    if (bounds.left > bounds.right || bounds.top > bounds.bottom) return [];

    const minX = Math.floor(bounds.left / CELL_SIZE),
      maxX = Math.floor(bounds.right / CELL_SIZE),
      minY = Math.floor(bounds.top / CELL_SIZE),
      maxY = Math.floor(bounds.bottom / CELL_SIZE);

    if (maxX < minX || maxY < minY) return [];

    const span = (maxX - minX + 1) * (maxY - minY + 1);

    if (
      !Number.isFinite(span) ||
      span <= 0 ||
      span > MAX_QUERY_CELLS ||
      cellKey(minX, minY) === null ||
      cellKey(maxX, maxY) === null
    )
      return this.items;

    this.stamp++;

    if (this.stamp >= 0x7fffffff) {
      this.stamps.fill(0);
      this.stamp = 1;
    }

    const mark = this.stamp;
    const indices: number[] = [];

    for (let i = 0; i < this.oversized.length; i++) {
      const idx = this.oversized[i]!;

      if (this.stamps[idx] !== mark) {
        this.stamps[idx] = mark;
        indices.push(idx);
      }
    }

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const bucket = this.cells.get(cellKey(cx, cy)!);

        if (!bucket) continue;

        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i]!;

          if (this.stamps[idx] !== mark) {
            this.stamps[idx] = mark;
            indices.push(idx);
          }
        }
      }
    }

    if (indices.length > 1) indices.sort((a, b) => a - b);

    const result: BoardItem[] = new Array(indices.length);

    for (let i = 0; i < indices.length; i++)
      result[i] = this.items[indices[i]!]!;

    return result;
  }
}

function create(items: readonly BoardItem[]): SpatialIndex | null {
  if (items.length < MIN_INDEX_ITEMS) return null;

  return new SpatialIndex(items);
}

export const BoardSpatialIndex = {
  MIN_INDEX_ITEMS,
  create,
  itemWorldBounds,
};
