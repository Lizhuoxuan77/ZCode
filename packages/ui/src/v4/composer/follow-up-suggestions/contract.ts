import type { ConversationSnapshot } from "@zcode/shared/zcode-protocol-v4";

export interface ConversationFollowUpSuggestionsParams {
  /** 仅主输入框、当前聚焦 pane 开启；草稿态和只读视图由宿主排除。 */
  enabled: boolean;
  /** 草稿为空才允许显示或保留建议。 */
  draftEmpty: boolean;
  /** 运行时初始化与生命周期均已就绪。 */
  runtimeReady: boolean;
  workspacePath: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
  snapshot: ConversationSnapshot | null;
}

export interface ConversationFollowUpSuggestionsContract {
  /** 当前请求返回的完整后续输入；没有有效建议时为空。 */
  readonly suggestions: readonly string[];
  /** 主动清空展示并使之后在途响应失效，不重复请求当前轮。 */
  dismissSuggestions: () => void;
}

export interface ConversationFollowUpSuggestionChipsProps {
  suggestions: readonly string[];
  onSelect: (suggestion: string) => void;
}
