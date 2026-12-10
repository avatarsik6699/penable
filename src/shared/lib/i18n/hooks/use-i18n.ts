import { useSyncExternalStore } from "react";
import { I18n } from "../i18n";

export function useI18n() {
  useSyncExternalStore(I18n.bind, I18n.language);

  return I18n;
}
