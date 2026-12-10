import { expect, type Page } from "@playwright/test";
import { BoardRecoveryPage } from "./pages/board-recovery-page";
import { testBoards } from "./data/boards";

export function monitor(
  page: Page,
  expectedWorkerFailure: () => boolean = () => false,
) {
  const unexpected: string[] = [];

  const consoleMessage = (message: {
    type: () => string;
    text: () => string;
    location: () => { url: string };
  }) => {
    if (!["error", "warning"].includes(message.type())) return;

    if (
      expectedWorkerFailure() &&
      /\/assets\/.*worker.*\.js/i.test(message.location().url) &&
      /Failed to load resource.*ERR_FAILED/.test(message.text())
    )
      return;

    unexpected.push(message.text());
  };

  const pageError = (error: Error) => {
    unexpected.push(error.message);
  };

  page.on("console", consoleMessage);
  page.on("pageerror", pageError);

  return () => {
    page.off("console", consoleMessage);
    page.off("pageerror", pageError);
    expect(unexpected, "Unexpected runtime errors/warnings").toEqual([]);
  };
}

// These scenarios deliberately fail network-loaded document workers. Disable the
// optional offline capability so its successful cache cannot replace that fault.
// Real SW/cache behavior is covered independently by offline/fixtures.ts.
export async function isolateWorkerFailure(page: Page) {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, "serviceWorker");
  });
}

export async function seedRecords(
  page: Page,
  records: Record<string, unknown>,
) {
  const url = "http://127.0.0.1:4185/__e2e_seed";

  await page.route(url, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Owned test seed</title>",
    }),
  );

  await page.goto(url);

  await page.evaluate(
    (values) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("penable", 1);

        request.onupgradeneeded = () => {
          request.result.createObjectStore("documents");
        };

        request.onerror = () => reject(request.error);

        request.onsuccess = () => {
          const db = request.result,
            tx = db.transaction("documents", "readwrite");

          for (const [key, value] of Object.entries(values))
            tx.objectStore("documents").put(value, key);

          tx.oncomplete = () => {
            db.close();
            resolve();
          };

          tx.onabort = () => {
            db.close();
            reject(tx.error);
          };
        };
      }),
    records,
  );

  await page.unroute(url);
}

export async function recoveryFixture(
  page: Page,
  provide: (recovery: BoardRecoveryPage) => Promise<void>,
  held: boolean,
) {
  const verify = monitor(page);
  const seed = await page.context().newPage();

  const boards = [
    { id: "main", title: "Damaged" },
    { id: "missing", title: "Unavailable" },
    { id: "geometry", title: "Geometry" },
    { id: "notes", title: "Notebook" },
  ];

  const records = {
    library: {
      format: "penable-library",
      schemaVersion: 1,
      activeId: "main",
      boards,
    },
    main: testBoards.corrupt(),
    "board:geometry": { ...testBoards.legacy(), background: "grid" },
    "board:notes": { ...testBoards.legacy(), background: "dots" },
  };

  try {
    await seedRecords(seed, records);

    await seed.evaluate(
      (locale) => localStorage.setItem("penable:language", locale),
      held ? "en" : "ru",
    );

    if (held) {
      await seed.evaluate(
        () =>
          new Promise<void>((resolve) => {
            void navigator.locks.request("penable:board:main", async () => {
              resolve();
              await new Promise<void>(() => {});
            });
          }),
      );
    }

    await page.goto("/penable/");
    await provide(new BoardRecoveryPage(page, records));
  } finally {
    await seed.close();
    verify();
  }
}

export async function seedLegacy(page: Page, secondVersion = false) {
  await seedRecords(page, {
    main: secondVersion ? testBoards.previousV2() : testBoards.legacy(),
    "before-import": testBoards.previous(),
    ...(secondVersion ? { "before-schema2": testBoards.legacy() } : {}),
  });
}

export async function appearanceWriteFault(page: Page, initial = false) {
  await page.addInitScript((enabled) => {
    let active = enabled,
      hits = 0;

    const original = IDBObjectStore.prototype.put;

    Object.defineProperty(window, "__appearanceWriteFault21", {
      value: (next: boolean) => {
        active = next;
      },
    });

    Object.defineProperty(window, "__appearanceWriteFaultHits21", {
      get: () => hits,
    });

    IDBObjectStore.prototype.put = function (value, key) {
      const request = original.call(this, value, key);

      if (active && this.name === "documents" && key === "library") {
        hits++;
        this.transaction.abort();
      }

      return request;
    };
  }, initial);

  const set = (active: boolean) =>
    page.evaluate((enabled) => {
      const setter = (
        window as unknown as {
          __appearanceWriteFault21: (active: boolean) => void;
        }
      ).__appearanceWriteFault21;

      setter(enabled);
    }, active);

  const hits = () =>
    page.evaluate(
      () =>
        (window as unknown as { __appearanceWriteFaultHits21: number })
          .__appearanceWriteFaultHits21,
    );

  return { set, hits };
}
