// Usage: node shot.js <name> [width height]  -> tests/screenshots/<name>.png of the menu
const { chromium } = require('playwright');
const { startServer, openApp } = require('./helpers');
(async () => {
    const [name = 'menu', w = '390', h = '844'] = process.argv.slice(2);
    const server = await startServer();
    const browser = await chromium.launch();
    const { page } = await openApp(browser, { viewport: { width: +w, height: +h } });
    await page.goto(server.url + '/');
    await page.waitForSelector('#start-btn');
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `screenshots/${name}.png` });
    await browser.close(); await server.close();
})();
