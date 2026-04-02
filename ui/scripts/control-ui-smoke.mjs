import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const CONTROL_UI_URL = process.env.CONTROL_UI_URL ?? "http://127.0.0.1:5173/chat";
const OUTPUT_DIR = process.env.CONTROL_UI_SMOKE_OUTPUT_DIR
  ? path.resolve(process.env.CONTROL_UI_SMOKE_OUTPUT_DIR)
  : path.resolve(process.cwd(), ".smoke");
const SEND_TIMEOUT_MS = Number(process.env.CONTROL_UI_SMOKE_SEND_TIMEOUT_MS ?? 120_000);
const MODEL_FILTER = (process.env.CONTROL_UI_SMOKE_MODEL_FILTER ?? "google/").trim().toLowerCase();
const HEADLESS = process.env.HEADLESS !== "0";
const SESSION_DIR = path.resolve(process.env.OPENCLAW_SESSION_DIR ?? "/home/noob/.openclaw-dev/agents/dev/sessions");
const PREFERRED_MODEL_REFS = (process.env.CONTROL_UI_SMOKE_PREFERRED_MODELS ??
  [
    "google/gemini-3.1-pro-preview",
    "google/gemini-3-pro-preview",
    "google/gemini-2.5-pro",
    "google/gemini-2.5-flash",
    "google/gemini-3-flash-preview",
  ].join(","))
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

const report = {
  startedAt: new Date().toISOString(),
  controlUiUrl: CONTROL_UI_URL,
  headless: HEADLESS,
  steps: [],
  tabs: {},
  consoleErrors: [],
  pageErrors: [],
  requestFailures: [],
  skippedControls: [],
};

function shortModel(ref) {
  const value = String(ref ?? "").trim();
  if (!value) {
    return value;
  }
  const parts = value.split("/");
  return parts[parts.length - 1] ?? value;
}

function normalizeText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

async function findTranscriptAssistantForMessage(message) {
  const entries = await fs.readdir(SESSION_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => path.join(SESSION_DIR, entry.name));
  const stats = await Promise.all(
    files.map(async (file) => ({
      file,
      stat: await fs.stat(file),
    })),
  );
  stats.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);

  for (const candidate of stats.slice(0, 10)) {
    const raw = await fs.readFile(candidate.file, "utf8");
    const lines = raw.split("\n").filter(Boolean);
    const parsed = lines.map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    });
    const userIndex = parsed.findIndex(
      (entry) =>
        entry?.type === "message" &&
        entry?.message?.role === "user" &&
        JSON.stringify(entry?.message?.content ?? "").includes(message),
    );
    if (userIndex === -1) {
      continue;
    }
    for (let i = userIndex + 1; i < parsed.length; i += 1) {
      const entry = parsed[i];
      if (entry?.type === "message" && entry?.message?.role === "assistant") {
        return {
          file: candidate.file,
          provider: normalizeText(entry.message.provider),
          model: normalizeText(entry.message.model),
          text: normalizeText(
            Array.isArray(entry.message.content)
              ? entry.message.content
                  .filter((block) => block?.type === "text")
                  .map((block) => block.text ?? "")
                  .join("\n")
              : "",
          ),
        };
      }
    }
  }

  return null;
}

function pushStep(name, status, detail, extra = {}) {
  report.steps.push({
    name,
    status,
    detail,
    at: new Date().toISOString(),
    ...extra,
  });
}

async function runStep(name, fn) {
  try {
    const detail = await fn();
    pushStep(name, "passed", detail ?? "");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    pushStep(name, "failed", detail);
    throw error;
  }
}

async function collectVisibleControls(page, tab) {
  const controls = await page.locator("button, a, summary, select, textarea, input").evaluateAll((nodes) =>
    nodes
      .map((node) => {
        const element = node;
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
        const title = element.getAttribute("title") ?? "";
        const aria = element.getAttribute("aria-label") ?? "";
        const testId = element.getAttribute("data-testid") ?? "";
        return {
          tag: element.tagName.toLowerCase(),
          text,
          title,
          aria,
          testId,
          visible:
            style.visibility !== "hidden" &&
            style.display !== "none" &&
            rect.width > 0 &&
            rect.height > 0,
          disabled:
            "disabled" in element
              ? Boolean(element.disabled)
              : element.getAttribute("aria-disabled") === "true",
        };
      })
      .filter((entry) => entry.visible),
  );
  report.tabs[tab] = { controls };
}

async function clickIfVisible(locator) {
  if ((await locator.count()) === 0) {
    return false;
  }
  const first = locator.first();
  if (!(await first.isVisible())) {
    return false;
  }
  if (await first.isDisabled().catch(() => false)) {
    return false;
  }
  await first.click();
  return true;
}

async function readLastAssistantSnapshot(page) {
  const assistantGroups = page.locator(".chat-group.assistant");
  const count = await assistantGroups.count();
  if (count === 0) {
    return { count: 0, text: "", model: "" };
  }
  const last = assistantGroups.last();
  return {
    count,
    text: normalizeText(await last.textContent()),
    model: normalizeText(await last.locator(".msg-meta__model").textContent().catch(() => "")),
  };
}

async function openTab(page, tab) {
  const tabLocator = page.getByTestId(`nav-tab-${tab}`);
  await tabLocator.waitFor({ state: "visible", timeout: 30_000 });
  await tabLocator.click();
  if (tab === "chat") {
    await page.getByTestId("chat-model-select").waitFor({ state: "visible", timeout: 30_000 });
  }
  if (tab === "usage") {
    await page.getByTestId("usage-refresh-button").waitFor({ state: "visible", timeout: 30_000 });
  }
  if (tab === "connect") {
    await page.getByText("Pending device approvals").waitFor({ state: "visible", timeout: 30_000 });
  }
  if (tab === "connector") {
    await page.getByText("Install reviewed packs").waitFor({ state: "visible", timeout: 30_000 });
  }
  await collectVisibleControls(page, tab);
}

async function switchModelAndSend(page, modelValue, runIndex) {
  const input = page.getByTestId("chat-composer-input");
  const sendButton = page.getByTestId("chat-send-button");
  const modelSelect = page.getByTestId("chat-model-select");
  const expectedShortModel = shortModel(modelValue);
  const beforeSnapshot = await readLastAssistantSnapshot(page);
  const message = `smoke-${Date.now()}-${runIndex} via ${expectedShortModel}`;

  await modelSelect.selectOption(modelValue);
  const selectedValue = await modelSelect.inputValue();
  if (selectedValue !== modelValue) {
    throw new Error(`model select did not keep requested value: wanted=${modelValue} actual=${selectedValue}`);
  }
  await input.fill(message);
  await sendButton.click();
  await page.getByText(message, { exact: false }).waitFor({ state: "visible", timeout: 15_000 });
  await page.getByTestId("chat-stop-button").waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
  await sendButton.waitFor({ state: "visible", timeout: SEND_TIMEOUT_MS });
  await page.waitForFunction(
    ({ beforeCount, beforeText, beforeModel }) => {
      const groups = Array.from(document.querySelectorAll(".chat-group.assistant"));
      const last = groups[groups.length - 1];
      const text = (last?.textContent ?? "").replace(/\s+/g, " ").trim();
      const model = (last?.querySelector(".msg-meta__model")?.textContent ?? "").replace(/\s+/g, " ").trim();
      return groups.length > beforeCount || text !== beforeText || model !== beforeModel;
    },
    {
      beforeCount: beforeSnapshot.count,
      beforeText: beforeSnapshot.text,
      beforeModel: beforeSnapshot.model,
    },
    { timeout: SEND_TIMEOUT_MS },
  );
  const afterSnapshot = await readLastAssistantSnapshot(page);
  const assistantText = afterSnapshot.text;
  if (/agent failed before reply/i.test(assistantText)) {
    throw new Error(assistantText);
  }
  if (assistantText.includes("<think>") || assistantText.includes("<final>")) {
    throw new Error("assistant visible text leaked think/final tags");
  }
  if (/default model/i.test(assistantText)) {
    throw new Error("assistant visible text leaked default-model prompt metadata");
  }
  const renderedModel = afterSnapshot.model;
  const transcriptMatch = await findTranscriptAssistantForMessage(message);
  const transcriptModel = normalizeText(transcriptMatch?.model ?? "");
  const verifiedModel = renderedModel || transcriptModel;
  if (!verifiedModel.toLowerCase().includes(expectedShortModel.toLowerCase())) {
    throw new Error(
      `assistant model mismatch: expected=${expectedShortModel} actual=${verifiedModel || "missing"}`,
    );
  }

  return {
    message,
    expectedShortModel,
    verifiedModel,
    verificationSource: renderedModel ? "ui-meta" : transcriptMatch ? "transcript" : "missing",
  };
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1440, height: 960 },
  });
  const page = await context.newPage();

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      report.consoleErrors.push(normalizeText(msg.text()));
    }
  });
  page.on("pageerror", (error) => {
    report.pageErrors.push(normalizeText(error.message));
  });
  page.on("requestfailed", (request) => {
    report.requestFailures.push({
      url: request.url(),
      method: request.method(),
      errorText: request.failure()?.errorText ?? "unknown",
    });
  });

  try {
    await runStep("open control-ui", async () => {
      await page.goto(CONTROL_UI_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.getByTestId("nav-tab-chat").waitFor({ state: "visible", timeout: 30_000 });
      return CONTROL_UI_URL;
    });

    await runStep("chat tab inventory", async () => {
      await openTab(page, "chat");
      const count = report.tabs.chat?.controls?.length ?? 0;
      return `chat controls: ${count}`;
    });

    await runStep("chat safe controls", async () => {
      await clickIfVisible(page.getByTestId("chat-refresh-button"));
      await clickIfVisible(page.getByTestId("chat-new-session-button"));
      return "clicked chat refresh and new session";
    });

    let testedModels = [];
    await runStep("model switch and send", async () => {
      const modelSelect = page.getByTestId("chat-model-select");
      const optionValues = await modelSelect.locator("option").evaluateAll((nodes) =>
        nodes
          .map((node) => ({
            value: node.getAttribute("value") ?? "",
            label: (node.textContent ?? "").replace(/\s+/g, " ").trim(),
          }))
          .filter((entry) => entry.value && entry.value !== "__openclaw_default_model__"),
      );
      const uniqueModels = [];
      for (const option of optionValues) {
        if (!uniqueModels.some((entry) => entry.value === option.value)) {
          uniqueModels.push(option);
        }
      }
      const filteredModels = MODEL_FILTER
        ? uniqueModels.filter((entry) => entry.value.toLowerCase().includes(MODEL_FILTER))
        : uniqueModels;
      const preferredOrdered = [];
      for (const preferred of PREFERRED_MODEL_REFS) {
        const match = filteredModels.find((entry) => entry.value === preferred) ??
          uniqueModels.find((entry) => entry.value === preferred);
        if (match && !preferredOrdered.some((entry) => entry.value === match.value)) {
          preferredOrdered.push(match);
        }
      }
      const candidatePool = preferredOrdered.length > 0
        ? preferredOrdered
        : filteredModels.length > 0
          ? filteredModels
          : uniqueModels;
      const candidates = candidatePool.slice(0, 2);
      if (candidates.length === 0) {
        throw new Error("no selectable chat models were exposed in control-ui");
      }
      for (let i = 0; i < candidates.length; i += 1) {
        const result = await switchModelAndSend(page, candidates[i].value, i + 1);
        testedModels.push({
          value: candidates[i].value,
          label: candidates[i].label,
          message: result.message,
          verifiedModel: result.verifiedModel,
          verificationSource: result.verificationSource,
        });
      }
      return `verified models: ${testedModels.map((entry) => `${entry.verifiedModel} via ${entry.verificationSource}`).join(", ")}`;
    });

    await runStep("usage tab smoke", async () => {
      await openTab(page, "usage");
      await clickIfVisible(page.getByTestId("usage-refresh-button"));
      await clickIfVisible(page.getByRole("button", { name: "Reload" }));
      return "clicked usage refresh controls";
    });

    await runStep("connect tab smoke", async () => {
      await openTab(page, "connect");
      await clickIfVisible(page.getByRole("button", { name: "Devices" }));
      await clickIfVisible(page.getByRole("button", { name: "Nodes" }));
      await clickIfVisible(page.getByRole("button", { name: "Channels" }));
      await clickIfVisible(page.getByRole("button", { name: "Refresh" }).nth(0));
      await clickIfVisible(page.getByRole("button", { name: "Refresh" }).nth(1));
      await clickIfVisible(page.getByRole("button", { name: "Refresh" }).nth(2));
      return "clicked connect safe controls";
    });

    await runStep("connector tab smoke", async () => {
      await openTab(page, "connector");
      await clickIfVisible(page.getByRole("button", { name: "Refresh catalog" }));
      await clickIfVisible(page.getByRole("button", { name: "Refresh" }));
      return "clicked connector refresh controls";
    });

    report.skippedControls.push(
      "chat export button was not auto-clicked because download assertions vary by browser/session",
      "connect approve/reject buttons were skipped because they mutate trust state",
      "connector install/save key buttons were skipped because they mutate runtime or credentials",
    );

    await page.screenshot({ path: path.join(OUTPUT_DIR, "control-ui-smoke-final.png"), fullPage: true });
    pushStep("summary", "passed", `tested models: ${testedModels.map((entry) => entry.verifiedModel).join(", ")}`);
  } finally {
    report.finishedAt = new Date().toISOString();
    await fs.writeFile(
      path.join(OUTPUT_DIR, "control-ui-smoke-report.json"),
      JSON.stringify(report, null, 2),
      "utf8",
    );
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
