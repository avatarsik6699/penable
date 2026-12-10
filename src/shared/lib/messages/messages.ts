import type { MessageTypes } from "./messages.types";

type MessageCatalog = Readonly<Record<MessageTypes.Code, string>>;

let knownCodes: MessageCatalog | null = null;
let plainCatalog: MessageCatalog | null = null;

function register(en: MessageCatalog, ru: MessageCatalog) {
  knownCodes = en;
  plainCatalog = ru;
}

function create(
  code: MessageTypes.Code,
  params?: MessageTypes.Params,
): MessageTypes.Descriptor {
  return params ? { code, params } : { code };
}

function is(value: unknown): value is MessageTypes.Descriptor {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const proto = Object.getPrototypeOf(value);

  if (proto !== Object.prototype && proto !== null) return false;

  const record = value as Record<string, unknown>;

  if (typeof record.code !== "string" || !record.code) return false;

  if (
    "params" in record &&
    record.params !== undefined &&
    (!record.params ||
      typeof record.params !== "object" ||
      Array.isArray(record.params))
  )
    return false;

  for (const key in record) {
    if (key !== "code" && key !== "params") return false;
  }

  if (knownCodes) return Object.hasOwn(knownCodes, record.code);

  return true;
}

function parameter(value: MessageTypes.Parameter): string {
  if (Array.isArray(value)) return value.map(parameter).join("");

  if (is(value)) return plain(value);

  return String(value ?? "");
}

// Canonical Russian diagnostic text preserves existing error matching on the
// main thread and in tests; workers omit translation catalogs and return pure
// descriptors that UI resolves using the active interface language.
function plain(value: MessageTypes.Value): string {
  if (typeof value === "string") return value;

  if (!plainCatalog || !Object.hasOwn(plainCatalog, value.code))
    return value.code;

  return plainCatalog[value.code].replace(/{{(\w+)}}/g, (_, key: string) =>
    parameter(value.params?.[key] ?? ""),
  );
}

class MessageError extends Error {
  readonly detail: MessageTypes.Value;

  constructor(value: MessageTypes.Value) {
    super(plain(value));
    this.detail = value;
  }
}

function from(
  value: unknown,
  fallback: MessageTypes.Value = create("unknownStorageError"),
): MessageTypes.Value {
  if (value instanceof MessageError)
    return typeof value.detail === "string" || is(value.detail)
      ? value.detail
      : value.message || fallback;

  if (
    value &&
    typeof value === "object" &&
    "detail" in value &&
    is(value.detail)
  )
    return value.detail;

  if (value instanceof Error) return value.message;

  if (is(value)) return value;

  if (typeof value === "string") return value;

  return fallback;
}

function error(value: MessageTypes.Value): Error {
  return new MessageError(value);
}

function concat(...parts: MessageTypes.Value[]): MessageTypes.Descriptor {
  return create("joinedMessage", { parts });
}

export const Messages = {
  register,
  create,
  is,
  from,
  error,
  concat,
  plain,
};
