import { test } from "./fixtures";

test("light toolbar and import dialog pass accessibility checks", async ({
  themes,
}) => {
  await themes.expectAccessibleEditor("light");
});

test("dark toolbar and import dialog pass accessibility checks", async ({
  themes,
}) => {
  await themes.expectAccessibleEditor("dark");
});
