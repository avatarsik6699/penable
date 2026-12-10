import type { MessageTypes } from "~/shared/lib/messages";
import { DocumentCodec, DocumentSchema } from "../modules/codec";
import type { LibraryRepository } from "../board-document.types";
import { IdbDriver } from "./idb-driver";

async function open(
  invalidated: (message: MessageTypes.Value) => void,
  factory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<LibraryRepository> {
  const connection = await IdbDriver.open(
    invalidated,
    {
      blocked: "anotherPageIsBlockingStorageAccess",
      openFailed: "couldNotOpenTheBoardCatalog",
      missingStore: "unsupportedBoardStorage",
      badStructure: "unsupportedDocumentsStructure",
      versionChange: "storageVersionChangedReconnectToContinue",
      connectionClosedEvent: "boardStorageClosedChangesInMemoryCan",
      connectionClosedWrite: "boardCatalogClosed",
      cancelled: "catalogUpdateCancelled",
      failed: "indexeddbTransactionFailed",
    },
    factory,
  );

  const transaction = connection.transaction;

  const key = (id: string) => (id === "main" ? "main" : `board:${id}`);

  return {
    readCatalog: () =>
      transaction("readonly", (store, result) =>
        result(IdbDriver.readRecord(store, "library")),
      ),

    read: () =>
      transaction("readonly", (store, result) =>
        result({
          catalog: IdbDriver.readRecord(store, "library"),
          main: IdbDriver.readRecord(store, "main"),
        }),
      ),

    board: (id) =>
      transaction("readonly", (store, result) =>
        result(IdbDriver.readRecord(store, key(id))),
      ),

    bootstrap: (catalog, document, raw) =>
      transaction<void>("readwrite", (store, result) => {
        if (raw.exists) {
          const backups = DocumentSchema.upgradeBackups(
            DocumentSchema.current(document.strokes),
            raw,
          );

          for (const name of [
            "before-library",
            ...(backups.beforeSchema4 ? ["before-schema4"] : []),
            ...(backups.beforeSchema5 ? ["before-schema5"] : []),
            ...(backups.beforeSchema6 ? ["before-schema6"] : []),
          ]) {
            const existing = store.getKey(name);

            existing.onsuccess = () => {
              if (existing.result === undefined) store.put(raw.value, name);
            };
          }
        }

        store.put(DocumentCodec.encodeDocument(document), "main");
        store.put(catalog, "library");
        result(undefined);
      }),

    migrate: (catalog, raw) =>
      transaction<void>("readwrite", (store, result) => {
        const existing = store.getKey("before-library-v2");

        existing.onsuccess = () => {
          if (existing.result === undefined)
            store.put(raw.value, "before-library-v2");
        };

        store.put(catalog, "library");
        result(undefined);
      }),

    update: (catalog, change) =>
      transaction<void>("readwrite", (store, result) => {
        if (change?.create)
          store.add(
            DocumentCodec.encodeDocument(change.create.document),
            key(change.create.id),
          );

        if (change?.remove) {
          const scope = key(change.remove);

          store.delete(scope);

          for (const name of [
            "before-import",
            "before-schema2",
            "before-schema3",
            "before-schema4",
            "before-schema5",
            "before-schema6",
            "before-library",
          ])
            store.delete(change.remove === "main" ? name : `${scope}:${name}`);
        }

        store.put(catalog, "library");
        result(undefined);
      }),

    close: connection.close,
  };
}

export const LibraryRepositoryAdapter = { open };
