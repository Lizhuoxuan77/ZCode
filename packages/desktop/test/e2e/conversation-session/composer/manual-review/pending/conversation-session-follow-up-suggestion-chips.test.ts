import { readFile } from "node:fs/promises";
import { TID_V4_FOLLOW_UP_SUGGESTION, TID_V4_FOLLOW_UP_SUGGESTIONS } from "@zcode/shared/test-ids";
import { clearAppData } from "#e2e/helpers/desktop-app";
import { waitForUpstreamNetworkCapture } from "#e2e/helpers/upstream-capture";
import {
  clickV4Send,
  getV4ConversationState,
  prepareV4ConversationE2E,
  sendV4Prompt,
  setV4ComposerText,
  waitForV4ComposerText,
  waitForV4ConversationState,
} from "#e2e/helpers/v4-conversation";

const PREDICTION_PROMPT = "你是后续输入建议生成器";
const FIRST_PROMPT = "E2E_FSC_FIRST 请给出首轮回答";
const FIRST_SUGGESTION = "E2E_FSC_SELECTED_1 继续检查测试覆盖";
const SECOND_SUGGESTIONS = ["汇总第二轮结果", "再次运行测试", "检查剩余风险"];
const STALE_PROMPT = "E2E_FSC_STALE 请给出首轮回答";
const USER_TAKEOVER = "保留用户草稿，不自动发送";

async function readSuggestionTexts() {
  return browser.execute((testId) => {
    return Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)).map(
      (element) => element.getAttribute("data-suggestion-text") ?? element.textContent ?? "",
    );
  }, TID_V4_FOLLOW_UP_SUGGESTION);
}

async function waitForSuggestionTexts(expected: readonly string[]) {
  await browser.waitUntil(
    async () => JSON.stringify(await readSuggestionTexts()) === JSON.stringify(expected),
    {
      timeout: 45000,
      timeoutMsg: `后续建议不符合预期: ${JSON.stringify(await readSuggestionTexts())}`,
    },
  );
}

async function countMainRequestsContaining(marker: string) {
  const capturePath = process.env.E2E_PROVIDER_CAPTURE_PATH;
  if (!capturePath) throw new Error("缺少上游抓包路径");
  const artifact = JSON.parse(await readFile(capturePath, "utf8")) as {
    records?: Array<{ requestJson?: unknown }>;
  };
  return (artifact.records ?? []).filter((record) => {
    const body = JSON.stringify(record.requestJson ?? null);
    return (
      body.includes(marker) &&
      !body.includes(PREDICTION_PROMPT) &&
      !body.includes("Generate a concise title")
    );
  }).length;
}

async function countPredictionRequests() {
  const capturePath = process.env.E2E_PROVIDER_CAPTURE_PATH;
  if (!capturePath) throw new Error("缺少上游抓包路径");
  const artifact = JSON.parse(await readFile(capturePath, "utf8")) as {
    records?: Array<{ requestJson?: unknown }>;
  };
  return (artifact.records ?? []).filter((record) =>
    JSON.stringify(record.requestJson ?? null).includes(PREDICTION_PROMPT),
  ).length;
}

async function waitForPredictionResponse(marker: string) {
  const capturePath = process.env.E2E_PROVIDER_CAPTURE_PATH;
  if (!capturePath) throw new Error("缺少上游抓包路径");
  await browser.waitUntil(
    async () => {
      const artifact = JSON.parse(await readFile(capturePath, "utf8")) as {
        records?: Array<{ requestJson?: unknown; status?: string }>;
      };
      return (artifact.records ?? []).some((record) => {
        const body = JSON.stringify(record.requestJson ?? null);
        return (
          body.includes(PREDICTION_PROMPT) && body.includes(marker) && record.status === "complete"
        );
      });
    },
    { timeout: 45000, timeoutMsg: `没有等到本轮预测完成: ${marker}` },
  );
}

describe("会话后续输入建议 Chip", () => {
  beforeEach(async () => {
    await prepareV4ConversationE2E();
  });

  after(async () => {
    await browser.electron.restoreAllMocks();
    await clearAppData();
  });

  it("首轮回答后显示建议，点击只预填，手动发送后进入下一轮并重新生成", async function () {
    this.timeout(180000);

    await sendV4Prompt(FIRST_PROMPT);
    const firstState = await waitForV4ConversationState(
      (snapshot) => snapshot.state === "idle" && Boolean(snapshot.sessionId),
      "首轮回答后没有回到空闲态",
      90000,
    );
    const expectedFirstSuggestions = [FIRST_SUGGESTION, "继续查看当前改动", "补充边界说明"];
    await waitForSuggestionTexts(expectedFirstSuggestions);

    const predictionRecord = await waitForUpstreamNetworkCapture(PREDICTION_PROMPT);
    expect(predictionRecord.requestHeaders["x-zcode-query-source"]).toBe("input_prediction");
    expect(await countMainRequestsContaining(FIRST_PROMPT)).toBe(1);

    await browser.execute(
      (testId: string, text: string) => {
        const target = Array.from(
          document.querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`),
        ).find((element) => element.getAttribute("data-suggestion-text") === text);
        if (!target) throw new Error(`找不到建议: ${text}`);
        target.click();
      },
      TID_V4_FOLLOW_UP_SUGGESTION,
      FIRST_SUGGESTION,
    );
    await waitForV4ComposerText(FIRST_SUGGESTION, "点击建议后没有精确预填");
    expect(await readSuggestionTexts()).toEqual([]);
    expect(await countMainRequestsContaining(FIRST_SUGGESTION)).toBe(0);
    expect((await getV4ConversationState()).sessionId).toBe(firstState.sessionId);

    await clickV4Send();
    await waitForV4ComposerText("", "手动发送建议后输入框没有清空");
    await waitForUpstreamNetworkCapture(FIRST_SUGGESTION);
    const secondState = await waitForV4ConversationState(
      (snapshot) => snapshot.state === "idle" && Boolean(snapshot.sessionId),
      "第二轮回答后没有回到空闲态",
      90000,
    );
    expect(secondState.sessionId).toBe(firstState.sessionId);
    expect(await countMainRequestsContaining(FIRST_SUGGESTION)).toBe(1);
    await waitForSuggestionTexts(SECOND_SUGGESTIONS);
    expect(await countPredictionRequests()).toBe(2);
  });

  it("预测在途时用户开始输入，迟到响应不得覆盖草稿或复活建议", async function () {
    this.timeout(180000);

    const predictionsBefore = await countPredictionRequests();
    await sendV4Prompt(STALE_PROMPT);
    await waitForV4ConversationState(
      (snapshot) => snapshot.state === "idle" && Boolean(snapshot.sessionId),
      "过期场景首轮回答后没有回到空闲态",
      90000,
    );
    await browser.waitUntil(async () => (await countPredictionRequests()) > predictionsBefore, {
      timeout: 45000,
      timeoutMsg: "本轮预测没有开始",
    });
    await setV4ComposerText(USER_TAKEOVER);
    await waitForPredictionResponse(STALE_PROMPT);

    await waitForV4ComposerText(USER_TAKEOVER, "迟到预测覆盖了用户草稿");
    expect(await readSuggestionTexts()).toEqual([]);
    expect(await countMainRequestsContaining(USER_TAKEOVER)).toBe(0);
    expect(
      await browser.execute((testId) => {
        return document.querySelector(`[data-testid="${testId}"]`) === null;
      }, TID_V4_FOLLOW_UP_SUGGESTIONS),
    ).toBe(true);
  });
});
