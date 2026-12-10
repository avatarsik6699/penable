import { Messages } from "~/shared/lib/messages";
import type {
  BoardItem,
  SelectionClipboard,
  ImageAsset,
  Stroke,
} from "~/entities/board";
import { FragmentCodec } from "../modules/fragments";
import type { FragmentReaderTypes } from "./fragment-reader.types";

export const FragmentReader = {
  read(blob: Blob, signal: AbortSignal): Promise<SelectionClipboard> {
    if (blob.size > FragmentCodec.LIMIT)
      return Promise.reject(
        Messages.error(Messages.create("fragmentExceeds64Mib")),
      );

    if (signal.aborted)
      return Promise.reject(Messages.error(Messages.create("pasteCancelled")));

    return new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL("./fragment-reader-worker.ts", import.meta.url),
        { type: "module" },
      );

      let settled = false;

      const strokes: BoardItem[] = [],
        assets = new Map<string, ImageAsset>(),
        chunks = new Map<string, string[]>();

      const finish = () => {
        if (settled) return false;

        settled = true;
        signal.removeEventListener("abort", abort);
        worker.terminate();

        return true;
      };

      const abort = () => {
        if (finish()) reject(Messages.error(Messages.create("pasteCancelled")));
      };

      signal.addEventListener("abort", abort, { once: true });

      worker.onerror = (event) => {
        event.preventDefault();

        if (finish())
          reject(
            Messages.error(Messages.create("couldNotReadThePenableFragment")),
          );
      };

      worker.onmessageerror = () => {
        if (finish())
          reject(
            Messages.error(Messages.create("couldNotReadThePenableFragment")),
          );
      };

      worker.onmessage = ({
        data,
      }: MessageEvent<FragmentReaderTypes.Response>) => {
        if (settled || signal.aborted) return;

        if (data.type === "error") {
          if (finish()) reject(Messages.error(data.message));

          return;
        }

        if (data.type === "asset") {
          const parts = chunks.get(data.asset.id) ?? [];

          parts.push(data.value);
          chunks.set(data.asset.id, parts);

          if (data.offset + data.value.length === data.length) {
            assets.set(data.asset.id, {
              ...data.asset,
              base64: parts.join(""),
            });

            chunks.delete(data.asset.id);
          }

          worker.postMessage({ type: "ack", seq: data.seq });

          return;
        }

        if (data.type === "item") {
          if (data.item.kind === "image")
            strokes.push({
              ...data.item,
              asset: assets.get(data.item.assetId)!,
            });
          else if (data.item.kind === "template" || data.item.kind === "text")
            strokes.push(data.item);
          else strokes.push({ ...data.item, points: [] } as Stroke);

          return;
        }

        if (data.type === "points") {
          const stroke = strokes.at(-1);

          if (
            stroke &&
            stroke.kind !== "image" &&
            stroke.kind !== "template" &&
            stroke.kind !== "text"
          ) {
            for (let i = 0; i < data.values.length; i += 4)
              stroke.points.push({
                x: data.values[i]!,
                y: data.values[i + 1]!,
                pressure: data.values[i + 2]!,
                time: data.values[i + 3]!,
              });
          }

          worker.postMessage({ type: "ack", seq: data.seq });

          return;
        }

        if (data.type === "done" && finish())
          resolve({ strokes, region: data.region });
      };

      try {
        worker.postMessage(blob);
      } catch (error) {
        if (finish()) reject(error);
      }
    });
  },
};
