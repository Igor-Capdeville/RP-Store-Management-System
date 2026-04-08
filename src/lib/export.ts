import puppeteer from "puppeteer";

/**
 * Generate an order export as PDF or PNG using Puppeteer.
 * The export page at /export/order/[id] is rendered headlessly.
 * Browser instance is closed after every request — not cached.
 */
export async function generateOrderExport(
  orderId: string,
  format: "pdf" | "png"
): Promise<Buffer> {
  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;

  const browser = await puppeteer.launch({
    executablePath: executablePath || undefined,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  });

  try {
    const page = await browser.newPage();
    const url = `http://localhost:3000/export/order/${orderId}`;

    await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });

    let buffer: Buffer;

    if (format === "pdf") {
      const pdfBuffer = await page.pdf({
        format: "A4",
        printBackground: true,
      });
      buffer = Buffer.from(pdfBuffer);
    } else {
      const screenshotBuffer = await page.screenshot({ fullPage: true });
      buffer = Buffer.from(screenshotBuffer);
    }

    return buffer;
  } finally {
    await browser.close();
  }
}
