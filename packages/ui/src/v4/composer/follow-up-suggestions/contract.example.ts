import type { ConversationFollowUpSuggestionsContract } from "./contract.js";

/** 点击一条当前建议后的标准处理：关闭建议区，正文写入由 Composer 原草稿路径负责。 */
export function exampleConversationFollowUpSuggestions(
  contract: ConversationFollowUpSuggestionsContract,
  selectedText: string,
): void {
  if (contract.suggestions.includes(selectedText)) contract.dismissSuggestions();
}
