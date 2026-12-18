import { test } from "node:test";
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";

test("local editor previews and saves to a disposable copy", { timeout: 30000 }, async t => {
    const cwd = mkdtempSync(resolve(tmpdir(), "website-editor-"));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    for (const path of ["editor", "src/content", "src/copy", "src/pages/about.md", "src/lib", "src/styles", "src/assets/fonts", "public/theme.js", "package.json"]) {
        cpSync(path, resolve(cwd, path), { recursive: true });
    }
    symlinkSync(resolve("node_modules"), resolve(cwd, "node_modules"));
    // Start with one page field absent and one blank, so saving has to add
    // the first and fill in the second rather than replace existing values.
    const homePath = resolve(cwd, "src/copy/home.md");
    writeFileSync(homePath, readFileSync(homePath, "utf8")
        .replace(/^availability:.*\n/m, "")
        .replace(/^replayLabel:.*$/m, "replayLabel:"));
    const child = spawn(process.execPath, ["editor/server.mjs"], {
        cwd, env: { ...process.env, EDITOR_PORT: "14322" }, stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(() => child.kill());
    await once(child.stdout, "data");
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.on("pageerror", console.error);
    await page.goto("http://127.0.0.1:14322/");
    const body = page.getByRole("textbox", { name: "Body" });
    await expect(body).toBeVisible();
    const picker = page.locator("#files");
    await expect(picker).toHaveValue("src/copy/home.md");
    await expect(page.locator("#filename")).toBeHidden();
    await expect(body).toHaveCSS("font-family", /Newsreader/);
    await page.locator("#toggle").click();
    await expect(page.locator("#tools")).toBeHidden();
    await page.locator("#toggle").click();
    await expect(page.locator("#tools")).toBeVisible();
    await expect(page.getByLabel("Availability")).toHaveValue("");
    await page.locator("summary").click();
    await page.getByLabel("Replay tooltip").fill("Replay");
    await page.getByLabel("Availability").fill("Open to new work.");
    await page.getByLabel("Contact heading").fill("Say hello");
    await expect(page.locator("#contact")).toContainText("Say hello");
    await page.locator("#save").click();
    await expect(page.locator("#status")).toHaveText("On disk");
    const home = readFileSync(resolve(cwd, "src/copy/home.md"), "utf8");
    assert.match(home, /availability: "Open to new work."/);
    assert.match(home, /contact: "Say hello"/);
    assert.match(home, /^replayLabel: "Replay"$/m);
    assert.equal(home.match(/^availability:/gm).length, 1);
    await picker.selectOption("src/pages/about.md");
    await expect(page.locator("#title")).toBeHidden();
    const heading = await body.locator("h1").innerText();
    await page.locator("summary").click();
    await page.getByLabel("Browser title").fill("Updated About");
    await body.locator("h1").click();
    await body.locator("h1").evaluate(node => window.getSelection().collapse(node, node.childNodes.length));
    await page.keyboard.type(" Updated");
    await expect(page.locator("#preview h1")).toHaveText(/ Updated$/);
    await page.locator("#save").click();
    await expect(page.locator("#status")).toHaveText("On disk");
    const about = readFileSync(resolve(cwd, "src/pages/about.md"), "utf8");
    assert.match(about, /title: "Updated About"/);
    assert.ok(about.includes("# " + heading + " Updated"));
    await page.reload();
    await expect(page.getByLabel("Availability")).toHaveValue("Open to new work.");
    await picker.selectOption("src/pages/about.md");
    await expect(body.locator("h1")).toHaveText(heading + " Updated");
    await picker.selectOption("src/content/blog/i-built-my-companys-institutional-ai-agent.md");
    if (process.env.EDITOR_SCREENSHOT) await page.screenshot({ path: "/tmp/editor-wide.png" });
    await expect(page.locator("#preview figcaption").first()).toBeVisible();
    await expect.poll(() => page.locator("#preview img").first().evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator("#preview")).toHaveCSS("font-family", /Newsreader/);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#theme").selectOption("dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    if (process.env.EDITOR_SCREENSHOT) await page.screenshot({ path: process.env.EDITOR_SCREENSHOT });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.locator("#new").click();
    await page.locator("#title").fill("Test post");
    await body.click();
    await page.keyboard.press("ControlOrMeta+b");
    await page.keyboard.type("Hello");
    await expect(page.locator("#preview strong")).toHaveText("Hello");
    await page.locator("#raw").click();
    await expect(page.locator("#source")).toHaveValue("**Hello**");
    await page.keyboard.press("Control+s");
    await expect(page.locator("#status")).toHaveText("Draft on disk");
    const file = resolve(cwd, "src/content/blog/test-post.md");
    const raw = readFileSync(file, "utf8");
    assert.match(raw, /draft: true/);
    assert.match(raw, /\*\*Hello\*\*/);
    await page.locator("#title").fill("Revised title");
    await page.locator("#save").click();
    await expect(page.locator("#status")).toHaveText("Draft on disk");
    assert.equal(readFileSync(file, "utf8"), raw.replace("Test post", '"Revised title"'));
    writeFileSync(file, raw);
    await page.locator("#source").fill("New edits");
    await page.locator("#save").click();
    await expect(page.locator("#status")).toContainText("changed on disk");
    assert.equal(readFileSync(file, "utf8"), raw);
});
