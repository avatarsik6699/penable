export namespace SettingsSelectTypes {
  export type Option = {
    value: string;
    label: string;
    lang?: string;
  };

  export type Props = {
    id: string;
    hintId: string;
    label: string;
    value: string;
    options: readonly Option[];
    hint: string;
    status?: string;
    onChange: (value: string) => void;
  };
}
