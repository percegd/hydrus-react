import { expect, test, type Page } from "@playwright/test";

const WIDTHS = [1280, 1440, 390, 360];

type Measure = {
  scrollGap: number;
  barPast: number;
  barLeft: number;
  barScrollGap: number;
  barChildPast: number;
  barBottomGap: number;
  beforePast: number;
};

async function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const client = document.documentElement.clientWidth;
    const scroll = document.documentElement.scrollWidth;
    const bar = document.querySelector(".wizard-nav-row");
    if (!bar) throw new Error("barra ausente");
    const rect = bar.getBoundingClientRect();
    const before = parseFloat(getComputedStyle(document.body, "::before").width);
    return {
      scrollGap: scroll - client,
      barPast: rect.right - client,
      barLeft: rect.left,
      barScrollGap: bar.scrollWidth - bar.clientWidth,
      barChildPast: Math.max(0, ...[...bar.children].map((el) => el.getBoundingClientRect().right - rect.right)),
      barBottomGap: Math.abs(rect.bottom - window.innerHeight),
      beforePast: before - client,
    };
  });
}

function expectFits(info: Measure, where: string) {
  expect(info.scrollGap, `${where} scroll`).toBeLessThanOrEqual(0);
  expect(info.barPast, `${where} barra`).toBeLessThanOrEqual(0.5);
  expect(info.barLeft, `${where} barra esquerda`).toBeGreaterThanOrEqual(-1);
  expect(info.barScrollGap, `${where} scroll interno`).toBeLessThanOrEqual(0);
  expect(info.barChildPast, `${where} filhos da barra`).toBeLessThanOrEqual(1);
  expect(info.beforePast, `${where} brilho`).toBeLessThanOrEqual(1);
}

async function advance(page: Page) {
  const button = page.getByRole("button", { name: "Avançar" });
  await expect(button).toBeEnabled();
  await button.click();
}

test("nenhuma etapa abre rolagem horizontal", async ({ page }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    expectFits(await measure(page), `${width} introdução`);

    await page.getByRole("button", { name: "Iniciar simulação" }).click();
    await expect(page.getByRole("heading", { name: /Passo 1/ })).toBeVisible();
    expectFits(await measure(page), `${width} solo`);

    await advance(page);
    await expect(page.getByRole("heading", { name: /Passo 2/ })).toBeVisible();
    expectFits(await measure(page), `${width} nutrientes`);

    await advance(page);
    await expect(page.getByRole("heading", { name: /Passo 3/ })).toBeVisible();
    expectFits(await measure(page), `${width} água`);

    await page.evaluate(() => window.scrollTo(0, 400));
    const stuck = await measure(page);
    expect(stuck.barBottomGap, `${width} barra fixa`).toBeLessThan(2);
    expectFits(stuck, `${width} água rolada`);
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect(page.getByRole("heading", { name: /Passo 2/ })).toBeVisible();
  await page.getByText("Somente água", { exact: true }).click();
  await advance(page);
  await expect(page.getByRole("heading", { name: /Passo 3/ })).toBeVisible();
  await page.getByText("Lâmina de chuva/irrigação", { exact: true }).click();
  await page.getByRole("button", { name: "Calcular Resultados" }).click();
  await expect(page.getByRole("heading", { name: /Resultados/ })).toBeVisible({ timeout: 90_000 });

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 720 });
    expectFits(await measure(page), `${width} resultados`);
  }
});
