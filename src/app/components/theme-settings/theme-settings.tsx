import type React from "react";
import { I18n } from "~/shared/lib/i18n";
import { Theme } from "~/shared/lib/theme";
import { SettingsSelect } from "~/shared/ui/settings-select";
import type { ThemeSettingsTypes } from "./theme-settings.types";

export const ThemeSettings: React.FC<ThemeSettingsTypes.Props> = (props) => (
  <SettingsSelect
    id="interface-theme"
    hintId="theme-hint"
    label={I18n.t("theme")}
    value={props.snapshot.preference}
    options={[
      { value: "light", label: I18n.t("themeLight") },
      { value: "dark", label: I18n.t("themeDark") },
      { value: "system", label: I18n.t("themeSystem") },
    ]}
    hint={I18n.t("themeHint")}
    status={
      props.snapshot.persistenceUnavailable
        ? I18n.t("themeStorageUnavailable")
        : undefined
    }
    onChange={(value) => props.onChange(Theme.preference(value))}
  />
);
