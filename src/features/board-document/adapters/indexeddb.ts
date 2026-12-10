import type { MessageTypes } from "~/shared/lib/messages";
import { Messages } from "~/shared/lib/messages";
import { DocumentCodec, DocumentSchema } from "../modules/codec";
import type {
  BoardDocument,
  DocumentRepository,
  StoredRecord,
} from "../board-document.types";
import { IdbDriver } from "./idb-driver";

const DATABASE_NAME = IdbDriver.DATABASE_NAME;
const STORE_NAME = IdbDriver.STORE_NAME;

async function openRepository(
  onInvalidated: (message: MessageTypes.Value) => void,
  factory: IDBFactory | undefined = globalThis.indexedDB,
  boardId = "main",
): Promise<DocumentRepository> {
  const boardKey = boardId === "main" ? "main" : `board:${boardId}`;

  const backupKeyFor = (name: string) =>
    boardId === "main" ? name : `${boardKey}:${name}`;

  if (!/^[a-zA-Z0-9_-]{1,160}$/.test(boardId))
    throw Messages.error(Messages.create("invalidBoardIdentifier"));

  const connection = await IdbDriver.open(
    onInvalidated,
    {
      blocked: "anotherPageIsBlockingStorageAccessClose",
      openFailed: "couldNotOpenIndexeddb",
      missingStore: "unsupportedStorageStructure",
      badStructure: "unsupportedDocumentsStructureExistingDataIsUnchanged",
      versionChange: "anotherTabIsChangingTheStorageVersion",
      connectionClosedEvent: "storageConnectionClosedReconnectNotesInMemory",
      connectionClosedWrite: "storageConnectionClosed",
      cancelled: "transactionCancelled",
      failed: "indexeddbTransactionFailed",
    },
    factory,
  );

  const transaction = connection.transaction;
  let schema2Preserved = false;
  let schema3Preserved = false;

  function preserveSchema1(store: IDBObjectStore, candidate: BoardDocument) {
    if (candidate.schemaVersion !== 2 || schema2Preserved) return;

    const main = store.get(boardKey),
      backupKey = store.getKey(backupKeyFor("before-schema2"));

    let mainReady = false,
      backupReady = false;

    const preserve = () => {
      if (!mainReady || !backupReady) return;

      const raw: unknown = main.result;

      if (
        backupKey.result === undefined &&
        raw &&
        typeof raw === "object" &&
        "schemaVersion" in raw &&
        raw.schemaVersion === 1
      )
        store.put(raw, backupKeyFor("before-schema2"));
    };

    main.onsuccess = () => {
      mainReady = true;
      preserve();
    };

    backupKey.onsuccess = () => {
      backupReady = true;
      preserve();
    };
  }

  function preserveSchema3(store: IDBObjectStore, candidate: BoardDocument) {
    if (candidate.schemaVersion !== 3 || schema3Preserved) return;

    const main = store.get(boardKey),
      backup = store.getKey(backupKeyFor("before-schema3"));

    let mainReady = false,
      backupReady = false;

    const preserve = () => {
      if (!mainReady || !backupReady || backup.result !== undefined) return;

      const raw: unknown = main.result;

      if (
        raw &&
        typeof raw === "object" &&
        "schemaVersion" in raw &&
        (raw.schemaVersion === 1 || raw.schemaVersion === 2)
      )
        store.put(raw, backupKeyFor("before-schema3"));
    };

    main.onsuccess = () => {
      mainReady = true;
      preserve();
    };

    backup.onsuccess = () => {
      backupReady = true;
      preserve();
    };
  }

  function preserveItemSchemas(
    store: IDBObjectStore,
    candidate: BoardDocument,
    result: (copy: StoredRecord) => void,
  ) {
    if (!DocumentSchema.itemDocument(candidate.schemaVersion)) return;

    const target = DocumentSchema.current(candidate.strokes);

    const versions = target === 6 ? ([4, 5, 6] as const) : ([4, 5] as const);

    const backups = versions.map((version) => ({
      version,
      key: backupKeyFor(`before-schema${version}`),
      request: store.getKey(backupKeyFor(`before-schema${version}`)),
    }));

    const currentKey = target === 6 ? store.getKey(boardKey) : null;
    const current = store.get(boardKey);

    current.onsuccess = () => {
      const raw = {
        exists: currentKey ? currentKey.result !== undefined : true,
        value: current.result as unknown,
      };

      const eligible = DocumentSchema.upgradeBackups(target, raw);

      for (const backup of backups) {
        if (
          backup.request.result === undefined &&
          eligible[`beforeSchema${backup.version}`]
        ) {
          store.put(raw.value, backup.key);

          if (backup.version === 6) result(raw);
        }
      }
    };
  }

  function replaceDocument(
    previous: unknown,
    candidate: BoardDocument,
    fromStored = false,
  ): Promise<StoredRecord | void> {
    return transaction<StoredRecord | void>("readwrite", (store, result) => {
      preserveItemSchemas(store, candidate, result);
      preserveSchema1(store, candidate);
      preserveSchema3(store, candidate);

      const savePrevious = (value: unknown) =>
        store.put(value, backupKeyFor("before-import"));

      if (fromStored) {
        const current = store.get(boardKey);

        current.onsuccess = () => {
          try {
            savePrevious(current.result as unknown);
          } catch {
            store.transaction.abort();
          }
        };
      } else
        savePrevious(
          previous &&
            typeof previous === "object" &&
            "strokes" in previous &&
            "schemaVersion" in previous &&
            DocumentSchema.itemDocument(previous.schemaVersion)
            ? DocumentCodec.encodeDocument(previous as BoardDocument)
            : previous,
        );

      store.put(
        DocumentSchema.itemDocument(candidate.schemaVersion)
          ? DocumentCodec.encodeDocument(candidate)
          : candidate,
        boardKey,
      );

      result(undefined);
    }).then((copy) => {
      schema2Preserved = candidate.schemaVersion === 2;
      schema3Preserved = candidate.schemaVersion === 3;

      return copy;
    });
  }

  return {
    read: () =>
      transaction("readonly", (store, result) => {
        result({
          main: IdbDriver.readRecord(store, boardKey),
          beforeImport: IdbDriver.readRecord(
            store,
            backupKeyFor("before-import"),
          ),
          beforeSchema2: IdbDriver.readRecord(
            store,
            backupKeyFor("before-schema2"),
          ),
          beforeSchema3: IdbDriver.readRecord(
            store,
            backupKeyFor("before-schema3"),
          ),
          beforeSchema4: IdbDriver.readRecord(
            store,
            backupKeyFor("before-schema4"),
          ),
          beforeSchema5: IdbDriver.readRecord(
            store,
            backupKeyFor("before-schema5"),
          ),
          beforeSchema6: IdbDriver.readRecord(
            store,
            backupKeyFor("before-schema6"),
          ),
          beforeLibrary: IdbDriver.readRecord(
            store,
            backupKeyFor("before-library"),
          ),
        });
      }),

    write: (document: BoardDocument) => {
      return transaction<StoredRecord | void>("readwrite", (store, result) => {
        preserveItemSchemas(store, document, result);
        preserveSchema1(store, document);
        preserveSchema3(store, document);

        store.put(
          DocumentSchema.itemDocument(document.schemaVersion)
            ? DocumentCodec.encodeDocument(document)
            : document,
          boardKey,
        );

        result(undefined);
      }).then((copy) => {
        schema2Preserved = document.schemaVersion === 2;
        schema3Preserved = document.schemaVersion === 3;

        return copy;
      });
    },

    replace: (previous, candidate) => replaceDocument(previous, candidate),
    replaceStored: (candidate) => replaceDocument(undefined, candidate, true),
    close: connection.close,
  };
}

export const DocumentRepositoryAdapter = {
  DATABASE_NAME,
  STORE_NAME,
  openRepository,
};
