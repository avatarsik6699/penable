import type { MessageTypes } from "~/shared/lib/messages";
import { Messages } from "~/shared/lib/messages";
import type { StoredRecord } from "../board-document.types";

const DATABASE_NAME = "penable";
const STORE_NAME = "documents";

export type IdbMessages = {
  blocked: MessageTypes.Code;
  openFailed: MessageTypes.Code;
  missingStore: MessageTypes.Code;
  badStructure: MessageTypes.Code;
  versionChange: MessageTypes.Code;
  connectionClosedEvent: MessageTypes.Code;
  connectionClosedWrite: MessageTypes.Code;
  cancelled: MessageTypes.Code;
  failed: MessageTypes.Code;
};

export type IdbConnection = {
  transaction: <T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore, result: (value: T) => void) => void,
  ) => Promise<T>;
  close: () => Promise<void>;
};

function open(
  onInvalidated: (message: MessageTypes.Value) => void,
  messages: IdbMessages,
  factory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<IdbConnection> {
  if (!factory)
    return Promise.reject(
      Messages.error(Messages.create("indexeddbIsUnavailableInThisBrowser")),
    );

  return new Promise((resolve, reject) => {
    let settled = false;
    const opening = factory.open(DATABASE_NAME, 1);

    opening.onblocked = () => {
      settled = true;
      reject(Messages.error(Messages.create(messages.blocked)));
    };

    opening.onerror = () => {
      settled = true;

      reject(
        opening.error ?? Messages.error(Messages.create(messages.openFailed)),
      );
    };

    opening.onupgradeneeded = () => {
      if (settled) {
        opening.transaction?.abort();

        return;
      }

      if (!opening.result.objectStoreNames.contains(STORE_NAME))
        opening.result.createObjectStore(STORE_NAME);
    };

    opening.onsuccess = () => {
      const db = opening.result;

      if (settled) {
        db.close();

        return;
      }

      settled = true;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.close();
        reject(Messages.error(Messages.create(messages.missingStore)));

        return;
      }

      try {
        const store = db
          .transaction(STORE_NAME, "readonly")
          .objectStore(STORE_NAME);

        if (store.keyPath !== null || store.autoIncrement)
          throw Messages.error(Messages.create(messages.badStructure));
      } catch (error) {
        db.close();
        reject(error);

        return;
      }

      let closed = false;
      const pending = new Set<Promise<unknown>>();

      const invalidate = (message: MessageTypes.Value) => {
        if (closed) return;

        closed = true;
        db.close();
        onInvalidated(message);
      };

      db.onversionchange = () =>
        invalidate(Messages.create(messages.versionChange));

      db.onclose = () =>
        invalidate(Messages.create(messages.connectionClosedEvent));

      function transaction<T>(
        mode: IDBTransactionMode,
        run: (store: IDBObjectStore, result: (value: T) => void) => void,
      ): Promise<T> {
        if (closed)
          return Promise.reject(
            Messages.error(Messages.create(messages.connectionClosedWrite)),
          );

        let tx: IDBTransaction;

        try {
          tx = db.transaction(STORE_NAME, mode);
        } catch (error) {
          return Promise.reject(error);
        }

        const task = new Promise<T>((done, fail) => {
          let result: T;
          let failure: unknown;

          tx.oncomplete = () => {
            if (failure) fail(failure);
            else done(result);
          };

          tx.onabort = () =>
            fail(
              failure ??
                tx.error ??
                Messages.error(Messages.create(messages.cancelled)),
            );

          tx.onerror = () => {
            failure =
              tx.error ?? Messages.error(Messages.create(messages.failed));
          };

          try {
            run(tx.objectStore(STORE_NAME), (value) => {
              result = value;
            });
          } catch (error) {
            failure = error;

            try {
              tx.abort();
            } catch {
              fail(error);
            }
          }
        });

        pending.add(task);

        void task.then(
          () => pending.delete(task),
          () => pending.delete(task),
        );

        return task;
      }

      resolve({
        transaction,

        close: async () => {
          closed = true;
          await Promise.allSettled([...pending]);
          db.close();
        },
      });
    };
  });
}

function readRecord(store: IDBObjectStore, key: string): StoredRecord {
  const record: StoredRecord = { exists: false, value: undefined },
    value = store.get(key),
    exists = store.getKey(key);

  value.onsuccess = () => {
    record.value = value.result as unknown;
  };

  exists.onsuccess = () => {
    record.exists = exists.result !== undefined;
  };

  return record;
}

export const IdbDriver = {
  DATABASE_NAME,
  STORE_NAME,
  open,
  readRecord,
};
