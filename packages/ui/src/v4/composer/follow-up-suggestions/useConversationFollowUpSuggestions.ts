import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { INPUT_PREDICTION_FOLLOW_UP_CHIPS_PURPOSE } from "@zcode/shared/zcode-protocol-v4";
import { useWorkspaceServicesResolution } from "@/hooks/useWorkspaceServices.js";
import { resolveLatestCompletedAssistantPreviewTurn } from "@/v4/assistantPreviewPptxAutoOpen.js";
import type {
  ConversationFollowUpSuggestionsContract,
  ConversationFollowUpSuggestionsParams,
} from "./contract.js";

let requestSequence = 0;

/**
 * 成功回答终态驱动的一次性建议查询。
 * 建议只属于当前 Composer；requestId + 用户输入 + 回答行身份避免迟到结果复活。
 * revision 只参与 CLI 缓存：标题等辅助事件可以合法推进它，不能据此误杀同一轮建议。
 */
export function useConversationFollowUpSuggestions(
  params: ConversationFollowUpSuggestionsParams,
): ConversationFollowUpSuggestionsContract {
  const {
    enabled,
    draftEmpty,
    runtimeReady,
    workspacePath,
    workspaceIdentity,
    remoteSessionId,
    snapshot,
  } = params;
  const {
    services,
    remoteSessionId: resolvedRemoteSessionId,
    rpcReady,
  } = useWorkspaceServicesResolution(workspacePath, remoteSessionId, workspaceIdentity);
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  const sessionId = snapshot?.sessionId;
  const scopeKey = useMemo(
    () => JSON.stringify([workspaceKey, resolvedRemoteSessionId ?? "", sessionId ?? ""]),
    [resolvedRemoteSessionId, sessionId, workspaceKey],
  );
  const latestUser = snapshot?.rows.window.findLast(
    (row) => row.kind === "userInput" && row.origin === "realUser",
  );
  const completedTurn = snapshot
    ? resolveLatestCompletedAssistantPreviewTurn(snapshot.rows.window)
    : null;
  const turnKey =
    snapshot && latestUser
      ? JSON.stringify([scopeKey, snapshot.logEpoch, latestUser.rowId, latestUser.turnId])
      : null;
  const phase = snapshot?.control.phase;
  const completedTurnKey =
    phase === "completedSuccess" && completedTurn && completedTurn.turnId === latestUser?.turnId
      ? JSON.stringify([turnKey, completedTurn.rowId, completedTurn.entityId ?? ""])
      : null;
  const revision = snapshot?.revision ?? 0;
  const eligible = enabled && draftEmpty && runtimeReady && rpcReady;

  const [suggestions, setSuggestions] = useState<readonly string[]>([]);
  const generationRef = useRef(0);
  const scopeRef = useRef(scopeKey);
  const armedTurnKeyRef = useRef<string | null>(null);
  const requestedTurnKeyRef = useRef<string | null>(null);
  const latestRef = useRef({ eligible, completedTurnKey });
  latestRef.current = { eligible, completedTurnKey };

  const clearDisplay = useCallback(() => {
    setSuggestions((current) => (current.length === 0 ? current : []));
  }, []);
  const invalidate = useCallback(() => {
    generationRef.current += 1;
    clearDisplay();
  }, [clearDisplay]);
  const dismissSuggestions = useCallback(() => {
    // 用户主动关闭后，本轮不自动重新请求；新一轮仍由新的回答身份触发。
    invalidate();
  }, [invalidate]);

  useEffect(() => {
    if (scopeRef.current !== scopeKey) {
      scopeRef.current = scopeKey;
      armedTurnKeyRef.current = null;
      requestedTurnKeyRef.current = null;
      invalidate();
    }

    if (phase === "running" && turnKey) {
      if (armedTurnKeyRef.current !== turnKey) {
        armedTurnKeyRef.current = turnKey;
        // 新一轮一开始就清掉上一轮建议，不能等新一轮完成后才替换。
        invalidate();
      }
      return;
    }

    if (!eligible || !completedTurnKey || armedTurnKeyRef.current !== turnKey) {
      invalidate();
      return;
    }

    if (requestedTurnKeyRef.current === completedTurnKey) return;

    requestedTurnKeyRef.current = completedTurnKey;
    const requestId = `follow-up-chips-${Date.now()}-${++requestSequence}`;
    const generation = ++generationRef.current;
    clearDisplay();
    void services.zcodeAgentService
      .conversationInputPredictionV4({
        workspacePath,
        ...(workspaceIdentity ? { workspaceIdentity } : {}),
        ...(resolvedRemoteSessionId ? { remoteSessionId: resolvedRemoteSessionId } : {}),
        sessionId: sessionId!,
        revision,
        draft: "",
        purpose: INPUT_PREDICTION_FOLLOW_UP_CHIPS_PURPOSE,
        requestId,
      })
      .then((result) => {
        const latest = latestRef.current;
        if (generationRef.current !== generation || result.requestId !== requestId) return;
        if (
          !latest.eligible ||
          latest.completedTurnKey !== completedTurnKey ||
          requestedTurnKeyRef.current !== completedTurnKey
        ) {
          return;
        }
        if (result.decision !== "show") return;
        setSuggestions(result.candidates.map((candidate) => candidate.text));
      })
      .catch(() => {
        // 建议是可选增强：连接或模型失败不改变 Composer 可用性，也不自动重试。
      });
  }, [
    clearDisplay,
    completedTurnKey,
    eligible,
    invalidate,
    phase,
    resolvedRemoteSessionId,
    revision,
    scopeKey,
    services,
    sessionId,
    turnKey,
    workspaceIdentity,
    workspacePath,
  ]);

  useEffect(
    () => () => {
      generationRef.current += 1;
    },
    [],
  );

  return useMemo(() => ({ suggestions, dismissSuggestions }), [dismissSuggestions, suggestions]);
}
