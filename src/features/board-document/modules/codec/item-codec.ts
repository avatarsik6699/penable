import { Messages } from "~/shared/lib/messages";
import {
  BoardTransforms,
  BoardMasks,
  BoardBounds,
  BoardLimits,
  BoardText,
  type BoardItem,
  type ImageAsset,
} from "~/entities/board";
import { TemplateDecoder } from "./template-decoder";
import { ImageAssets } from "../image-assets";
import { CodecConfig } from "./document-codec.config";
import { CodecPrimitives } from "./document-codec.utils";
import { StrokeDecoder } from "./stroke-decoder";
import { MaskDecoder } from "./mask-decoder";

function decode(
  root: Record<string, unknown>,
  limits = CodecConfig.DOCUMENT_LIMITS,
  geometryOnly = false,
  schemaVersion: 4 | 5 | 6 = 4,
): BoardItem[] {
  const rawAssets = CodecPrimitives.own(root, "assets"),
    rawItems = CodecPrimitives.own(root, "items");

  if (
    !Array.isArray(rawAssets) ||
    rawAssets.length > ImageAssets.LIMITS.count ||
    !Array.isArray(rawItems) ||
    rawItems.length > limits.strokes
  )
    CodecPrimitives.invalid("items/assets");

  const assets = new Map<string, ImageAsset>();

  for (let index = 0; index < rawAssets.length; index++) {
    if (!Object.hasOwn(rawAssets, index)) CodecPrimitives.invalid("assets");

    const raw = CodecPrimitives.object(rawAssets[index], "asset");

    const asset = {
      id: raw.id,
      mime: raw.mime,
      width: raw.width,
      height: raw.height,
      base64: raw.base64,
    } as ImageAsset;

    if (
      typeof asset.id !== "string" ||
      typeof asset.base64 !== "string" ||
      assets.has(asset.id)
    )
      CodecPrimitives.invalid("asset.id/base64");

    if (!geometryOnly) ImageAssets.validateAsset(asset);
    else {
      ImageAssets.dimensions(asset.width, asset.height);

      if (asset.mime !== "image/png" && asset.mime !== "image/jpeg")
        CodecPrimitives.invalid("asset.mime");
    }

    assets.set(asset.id, Object.freeze(asset));
  }

  const ink: unknown[] = [];

  for (let index = 0; index < rawItems.length; index++) {
    if (!Object.hasOwn(rawItems, index)) CodecPrimitives.invalid("items");

    const raw = CodecPrimitives.object(rawItems[index], "item");

    if (raw.kind === "ink") ink.push(raw);
  }

  const decodedInk = StrokeDecoder.decodeStrokes(
    ink,
    2,
    limits,
    schemaVersion >= 5,
  );

  let inkIndex = 0,
    vertices = 0,
    textBytes = 0;

  const encoder = schemaVersion === 6 ? new TextEncoder() : null;

  const ids = new Set<number>(),
    sourceKinds = new Map<string, string>();

  const items: BoardItem[] = rawItems.map((value) => {
    const raw = CodecPrimitives.object(value, "item");

    const id = CodecPrimitives.number(
      CodecPrimitives.own(raw, "id"),
      1,
      BoardLimits.MAX_STROKE_ID,
      "item.id",
    );

    if (!Number.isSafeInteger(id) || ids.has(id))
      CodecPrimitives.invalid("item.id");

    ids.add(id);

    const matrix = CodecPrimitives.own(raw, "matrix");

    if (!Array.isArray(matrix) || !BoardTransforms.valid(matrix))
      CodecPrimitives.invalid("item.matrix");

    let result: BoardItem;

    if (raw.kind === "ink") {
      result = decodedInk[inkIndex++]!;

      if (Object.hasOwn(raw, "translation"))
        CodecPrimitives.invalid("item.translation");

      if (BoardTransforms.translationOnly(matrix)) {
        if (matrix[4] || matrix[5])
          result.translation = { x: matrix[4], y: matrix[5] };
      } else result.matrix = matrix;
    } else if (raw.kind === "image") {
      if (typeof raw.assetId !== "string" || !assets.has(raw.assetId))
        CodecPrimitives.invalid("item.assetId");

      result = { kind: "image", id, asset: assets.get(raw.assetId)!, matrix };

      if (Object.hasOwn(raw, "clip"))
        result.clip = MaskDecoder.decodeMask(raw.clip);

      if (Object.hasOwn(raw, "source")) {
        if (
          typeof raw.source !== "string" ||
          !/^[a-zA-Z0-9_-]{1,160}$/.test(raw.source)
        )
          CodecPrimitives.invalid("item.source");

        result.source = raw.source;
      }
    } else if (schemaVersion >= 5 && raw.kind === "template") {
      if (raw.generatorVersion !== 1 && raw.generatorVersion !== 2)
        CodecPrimitives.invalid("item.generatorVersion");

      result = {
        kind: "template",
        id,
        generatorVersion: raw.generatorVersion,
        template: TemplateDecoder.decode(raw.template, raw.generatorVersion),
        matrix,
      };

      if (Object.hasOwn(raw, "clip"))
        result.clip = MaskDecoder.decodeMask(raw.clip);

      if (Object.hasOwn(raw, "source")) {
        if (
          typeof raw.source !== "string" ||
          !/^[a-zA-Z0-9_-]{1,160}$/.test(raw.source)
        )
          CodecPrimitives.invalid("item.source");

        result.source = raw.source;
      }
    } else if (schemaVersion === 6 && raw.kind === "text") {
      const text = CodecPrimitives.own(raw, "text"),
        width = CodecPrimitives.own(raw, "width"),
        lines = CodecPrimitives.own(raw, "lines");

      if (
        Object.hasOwn(raw, "clip") ||
        Object.hasOwn(raw, "translation") ||
        typeof text !== "string" ||
        typeof width !== "number" ||
        !Array.isArray(lines) ||
        !BoardText.validLayout({ text, width, lines })
      )
        CodecPrimitives.invalid("item.text/width/lines");

      textBytes += encoder!.encode(text).byteLength;

      if (textBytes > BoardText.maxBytes)
        CodecPrimitives.invalid("items.text total");

      result = { kind: "text", id, text, width, lines: [...lines], matrix };

      if (Object.hasOwn(raw, "source")) {
        if (
          typeof raw.source !== "string" ||
          !/^[a-zA-Z0-9_-]{1,160}$/.test(raw.source)
        )
          CodecPrimitives.invalid("item.source");

        result.source = raw.source;
      }
    } else return CodecPrimitives.invalid("item.kind");

    vertices += result.clip ? BoardMasks.vertexCount(result.clip) : 0;

    if (vertices > BoardMasks.REGION_LIMITS.document)
      CodecPrimitives.invalid(Messages.create("clipTotalLimitExceeded"));

    if (result.source) {
      const signature =
        result.kind === "image"
          ? `image:${result.asset.id}`
          : result.kind === "template"
            ? `template:${result.generatorVersion}:${JSON.stringify(result.template)}`
            : (result.kind ?? "ink");

      if (
        sourceKinds.has(result.source) &&
        sourceKinds.get(result.source) !== signature
      )
        CodecPrimitives.invalid(Messages.create("itemSourceIncompatibleType"));

      sourceKinds.set(result.source, signature);
    }

    const bounds = BoardBounds.visibleBounds([result]);

    if (
      bounds &&
      !Object.values(bounds).every(
        (n) => Number.isFinite(n) && Math.abs(n) <= 1e9,
      )
    )
      CodecPrimitives.invalid(
        Messages.create("itemTransformExceedsBoardCoordinates"),
      );

    return result;
  });

  if (schemaVersion === 6 && !textBytes) CodecPrimitives.invalid("items.text");

  if (!geometryOnly) ImageAssets.validateBoard(items, false);
  else if (
    [...assets.values()].reduce(
      (sum, asset) => sum + asset.width * asset.height,
      0,
    ) > ImageAssets.LIMITS.boardPixels
  )
    CodecPrimitives.invalid(
      Messages.create("assetsLimitOf32MillionPixelsExceeded"),
    );

  if (
    assets.size !==
    new Set(items.filter((i) => i.kind === "image").map((i) => i.asset.id)).size
  )
    CodecPrimitives.invalid(Messages.create("assetsUnusedResource"));

  return items;
}

function encode(items: readonly BoardItem[], geometryOnly = false) {
  const assets = geometryOnly
      ? [
          ...new Map(
            items.flatMap((item) =>
              item.kind === "image"
                ? [[item.asset.id, item.asset] as const]
                : [],
            ),
          ).values(),
        ]
      : ImageAssets.unique(items),
    canonical = new Map(geometryOnly ? [] : assets.map((a) => [a.base64, a]));

  return {
    items: items.map((item) => {
      const matrix = BoardTransforms.matrix(item);

      if (item.kind === "image")
        return {
          kind: "image",
          id: item.id,
          assetId: geometryOnly
            ? item.asset.id
            : canonical.get(item.asset.base64)!.id,
          matrix,
          ...(item.source ? { source: item.source } : {}),
          ...(item.clip ? { clip: item.clip } : {}),
        };

      if (item.kind === "template")
        return {
          kind: "template",
          id: item.id,
          generatorVersion: item.generatorVersion,
          template: item.template,
          matrix,
          ...(item.source ? { source: item.source } : {}),
          ...(item.clip ? { clip: item.clip } : {}),
        };

      if (item.kind === "text")
        return {
          kind: "text",
          id: item.id,
          text: item.text,
          width: item.width,
          lines: [...item.lines],
          matrix,
          ...(item.source ? { source: item.source } : {}),
          ...(item.clip ? { clip: item.clip } : {}),
        };

      return {
        kind: "ink",
        id: item.id,
        color: item.color,
        width: item.width,
        points: item.points,
        matrix,
        ...(item.style !== undefined ? { style: item.style } : {}),
        ...(item.stabilization !== undefined
          ? { stabilization: item.stabilization }
          : {}),
        ...(item.source !== undefined ? { source: item.source } : {}),
        ...(item.clip !== undefined ? { clip: item.clip } : {}),
      };
    }),
    assets,
  };
}

export const ItemCodec = { decode, encode };
