import type React from "react";
import { I18n } from "~/shared/lib/i18n";
import { SettingsSelect } from "~/shared/ui/settings-select";
import type { LanguageSettingsTypes } from "./language-settings.types";

export const LanguageSettings: React.FC<LanguageSettingsTypes.Props> = (
  props,
) => (
  <SettingsSelect
    id="interface-language"
    hintId="language-hint"
    label={I18n.t("language")}
    value={props.snapshot.preference}
    options={[
      { value: "auto", label: I18n.t("languageAuto") },
      { value: "en", label: "English", lang: "en" },
      { value: "ru", label: "Русский", lang: "ru" },
    ]}
    hint={I18n.t("languageHint")}
    status={
      props.snapshot.persistenceUnavailable
        ? I18n.t("languageStorageUnavailable")
        : undefined
    }
    onChange={(value) => props.onChange(I18n.preference(value))}
  />
);
