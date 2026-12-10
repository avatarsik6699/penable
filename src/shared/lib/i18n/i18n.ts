import { Messages } from "~/shared/lib/messages";
import { MessageCatalogs } from "~/shared/lib/messages/catalogs";
import type { MessageTypes } from "~/shared/lib/messages";
import type { I18nTypes } from "./i18n.types";

let current: I18nTypes.Language = "en";
let initialized = false;
const listeners = new Set<() => void>();

Messages.register(MessageCatalogs.en, MessageCatalogs.ru);

function language(): I18nTypes.Language {
  return current;
}

async function changeLanguage(next: I18nTypes.Language): Promise<void> {
  if (current === next) return;

  current = next;

  for (const listener of listeners) listener();
}

async function initialize(next: I18nTypes.Language): Promise<void> {
  if (!initialized) {
    initialized = true;
    await changeLanguage(next);
  }
}

function parameter(value: MessageTypes.Parameter): string {
  if (Array.isArray(value)) return value.map(parameter).join("");

  if (Messages.is(value)) return translate(value);

  return String(value ?? "");
}

function translate(value: MessageTypes.Descriptor): string {
  const catalog = MessageCatalogs[current] ?? MessageCatalogs.en;

  const template = Object.hasOwn(catalog, value.code)
    ? catalog[value.code]
    : Object.hasOwn(MessageCatalogs.en, value.code)
      ? MessageCatalogs.en[value.code]
      : value.code;

  return template.replace(/{{(\w+)}}/g, (_, key: string) =>
    parameter(value.params?.[key] ?? ""),
  );
}

function text<T>(value: T): T extends MessageTypes.Descriptor ? string : T {
  return (
    Messages.is(value) ? translate(value) : value
  ) as T extends MessageTypes.Descriptor ? string : T;
}

function t(code: MessageTypes.Code, params?: MessageTypes.Params): string {
  return translate(Messages.create(code, params));
}

function resolve(
  preference: I18nTypes.Preference,
  languages: readonly string[],
): I18nTypes.Language {
  if (preference !== "auto") return preference;

  for (const candidate of languages) {
    const base = candidate.toLowerCase().split(/[-_]/)[0];

    if (base === "en" || base === "ru") return base;
  }

  return "en";
}

function preference(value: unknown): I18nTypes.Preference {
  return value === "en" || value === "ru" ? value : "auto";
}

function bind(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export const I18n = {
  language,
  changeLanguage,
  initialize,
  text,
  t,
  resolve,
  preference,
  bind,
};
