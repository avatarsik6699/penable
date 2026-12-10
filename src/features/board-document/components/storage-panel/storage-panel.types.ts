import type { MessageTypes } from "~/shared/lib/messages";
import type { ImportCandidate } from "../../modules/import-candidates";
import type { BackupSlot, StorageState } from "../../board-document.types";
import type { RecoveryBrowserTypes } from "./components/recovery-browser";

export namespace StoragePanelTypes {
  export type Props = {
    languageSettings?: import("react").ReactNode;
    themeSettings?: import("react").ReactNode;
    openPanel: "board" | "save" | null;
    onPanelChange: (panel: "board" | "save" | null) => void;
    backgroundControl: import("react").ReactNode;
    state: StorageState;
    hasDocument: boolean;
    recovery: RecoveryBrowserTypes.Props;
    busy: boolean;
    onExport: () => Promise<MessageTypes.Value>;
    onExportBackup: (
      slot: BackupSlot,
    ) => MessageTypes.Value | Promise<MessageTypes.Value>;
    onRetry: () => void;
    onBeginImport: () => MessageTypes.Value;
    onEndImport: () => void;
    onConfirm: (document: ImportCandidate) => Promise<void>;
    onOverlayChange: () => void;
  };
}
