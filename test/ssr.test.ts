/**
 * @vitest-environment node
 */
import { expect, test } from "vitest";

test("importing the package does not touch window or document", async () => {
  expect(typeof document).toBe("undefined");
  expect(typeof window).toBe("undefined");
  const mod = await import("../src/index");
  expect(mod.Button).toBeTruthy();
  expect(mod.Glass).toBeTruthy();
  expect(mod.SidebarProvider).toBeTruthy();
  expect(mod.useSidebar).toBeTypeOf("function");
});
