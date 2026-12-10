import { Messages, type MessageTypes } from "~/shared/lib/messages";
import { I18n } from "~/shared/lib/i18n";
import type React from "react";
import type {
  BackupSlot,
  StorageState,
} from "../../../../board-document.types";
import type { StorageDetailsTypes } from "./storage-details.types";
import styles from "./storage-details.module.css";
import { Button } from "~/shared/ui/button";
import { EditorIcon } from "~/shared/ui/editor-icon";
import { StorageStatus } from "../storage-status";
import { RecoveryBrowser } from "../recovery-browser";
import { useExportCopy } from "./hooks/use-export-copy";

type BackupDescriptor = {
  slot: BackupSlot;
  available: (state: StorageState) => boolean;
  label: (state: StorageState) => MessageTypes.Descriptor;
  icon: boolean;
};

const RECOVERY_SLOTS: readonly BackupDescriptor[] = [
  {
    slot: "raw",
    available: (state) => Boolean(state.hasRawCopy),
    label: () => Messages.create("originalRecord"),
    icon: true,
  },
  {
    slot: "schema6",
    available: (state) => Boolean(state.hasSchema6Copy),
    label: () => Messages.create("downloadCopyBeforeDocument6"),
    icon: true,
  },
  {
    slot: "schema5",
    available: (state) => Boolean(state.hasSchema5Copy),
    label: () => Messages.create("beforeTheToolsUpdate"),
    icon: false,
  },
  {
    slot: "schema4",
    available: (state) => Boolean(state.hasSchema4Copy),
    label: () => Messages.create("copyBeforeV4Update"),
    icon: true,
  },
  {
    slot: "library",
    available: (state) => Boolean(state.hasLibraryCopy),
    label: () => Messages.create("copyBeforeBoardLibrary"),
    icon: true,
  },
  {
    slot: "previous",
    available: (state) => state.hasPrevious,
    label: () => Messages.create("copyBeforeReplacement"),
    icon: true,
  },
  {
    slot: "schema3",
    available: (state) => Boolean(state.hasSchema3Copy),
    label: () => Messages.create("copyBeforeUpdate"),
    icon: true,
  },
  {
    slot: "upgrade",
    available: (state) => Boolean(state.hasUpgradeCopy),
    label: (state) =>
      state.hasSchema3Copy
        ? Messages.create("earlierCopyBeforeUpdate")
        : Messages.create("copyBeforeUpdate"),
    icon: true,
  },
];

export const StorageDetails: React.FC<StorageDetailsTypes.Props> = (props) => {
  const exported = useExportCopy(props);

  const backups = RECOVERY_SLOTS.filter((entry) =>
    entry.available(props.state),
  );

  return (
    <div className={styles.content}>
      <div className={styles.state}>
        <StorageStatus
          state={props.state}
          recovering={Boolean(props.recovery.library.recovery)}
        />
      </div>
      {props.state.message && (
        <p className={props.state.phase === "error" ? styles.error : undefined}>
          {I18n.text(props.state.message)}
        </p>
      )}
      {props.notice && <p role="status">{I18n.text(props.notice)}</p>}
      {props.state.phase === "error" && props.state.writable ? (
        <Button className={styles.primary} onClick={props.onRetry}>
          <EditorIcon name="retry" />
          {I18n.t("retrySave")}
        </Button>
      ) : (
        props.state.canReconnect && (
          <Button className={styles.secondary} onClick={props.onRetry}>
            <EditorIcon name="retry" />
            {I18n.t("reconnect")}
          </Button>
        )
      )}
      <div className={styles.actions}>
        <Button
          disabled={!props.hasDocument || exported.busy}
          aria-label={I18n.t("downloadCopy")}
          onClick={() => void exported.download()}
        >
          <EditorIcon name="download" />
          {I18n.t("downloadJsonCopy")}
        </Button>
        <Button
          disabled={
            !props.state.canImport || props.busy || props.state.importing
          }
          aria-label={I18n.t("import")}
          onClick={props.onImport}
        >
          <EditorIcon name="upload" />
          {I18n.t("importBackup")}
        </Button>
      </div>
      <RecoveryBrowser {...props.recovery} />
      <div className={styles.recovery}>
        <h3>{I18n.t("recoveryCopies")}</h3>
        {backups.map((entry) => (
          <Button
            key={entry.slot}
            onClick={() =>
              void exported.download(() => props.onExportBackup(entry.slot))
            }
          >
            {entry.icon && <EditorIcon name="history" />}
            {I18n.text(entry.label(props.state))}
          </Button>
        ))}
        {!backups.length && <p>{I18n.t("noRecoveryCopiesYet")}</p>}
      </div>
      <p className={styles.help}>{I18n.t("notesStayInThisBrowserProfileA")}</p>
    </div>
  );
};
