import type { MessageTypes } from "~/shared/lib/messages";
import { Messages } from "~/shared/lib/messages";
import { CodecConfig } from "./document-codec.config";

function invalid(field: MessageTypes.Value): never {
  throw Messages.error(Messages.create("invalidDataValue", { p0: field }));
}

function object(
  value: unknown,
  field: MessageTypes.Value,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return invalid(field);

  const prototype = Object.getPrototypeOf(value);

  if (prototype !== Object.prototype && prototype !== null)
    return invalid(field);

  for (const key of ["__proto__", "constructor", "prototype"]) {
    if (Object.hasOwn(value, key)) return invalid(`${field}.${key}`);
  }

  return value as Record<string, unknown>;
}

function own(value: Record<string, unknown>, key: string): unknown {
  if (!Object.hasOwn(value, key)) return invalid(key);

  return value[key];
}

function number(
  value: unknown,
  min: number,
  max: number,
  field: MessageTypes.Value,
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  )
    return invalid(field);

  return value;
}

function coordinate(value: unknown, field: MessageTypes.Value) {
  return number(
    value,
    -CodecConfig.COORDINATE_LIMIT,
    CodecConfig.COORDINATE_LIMIT,
    field,
  );
}

function utf8ByteLength(text: string): number {
  let bytes = 0;

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);

    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);

      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i++;
      } else bytes += 3;
    } else bytes += 3;
  }

  return bytes;
}

export const CodecPrimitives: {
  invalid: typeof invalid;
  object: typeof object;
  number: typeof number;
  own: typeof own;
  coordinate: typeof coordinate;
  utf8ByteLength: typeof utf8ByteLength;
} = { invalid, object, number, own, coordinate, utf8ByteLength };
