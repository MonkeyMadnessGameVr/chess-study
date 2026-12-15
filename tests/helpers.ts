import { type Page } from "@playwright/test";
export async function square(p: Page, key: string, scroll = true) {
  const board = p.locator("cg-board");
  if (scroll) await board.scrollIntoViewIfNeeded();
  const b = (await board.boundingBox())!;
  const black = (await p.locator(".orientation-black").count()) > 0;
  const file = "abcdefgh".indexOf(key[0]),
    rank = Number(key[1]);
  return {
    x: b.x + (((black ? 7 - file : file) + 0.5) * b.width) / 8,
    y: b.y + (((black ? rank - 1 : 8 - rank) + 0.5) * b.height) / 8,
  };
}
export async function tap(p: Page, key: string) {
  const { x, y } = await square(p, key);
  await p.mouse.click(x, y);
}
export async function open(p: Page, label: string) {
  const d = p
    .locator("details")
    .filter({ has: p.locator("summary", { hasText: label }) });
  if (!(await d.evaluate((e) => (e as HTMLDetailsElement).open)))
    await d.locator("summary").click();
}
