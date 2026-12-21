import { memo } from "react";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { TID_V4_FOLLOW_UP_SUGGESTION, TID_V4_FOLLOW_UP_SUGGESTIONS } from "@zcode/shared/test-ids";
import type { ConversationFollowUpSuggestionChipsProps } from "./contract.js";

/** 纯展示：候选是否可用、点击后写草稿与失效处理均由 Composer 决定。 */
export const ConversationFollowUpSuggestionChips = memo(
  function ConversationFollowUpSuggestionChips({
    suggestions,
    onSelect,
  }: ConversationFollowUpSuggestionChipsProps) {
    const { intl } = useZCodeIntl();
    if (suggestions.length === 0) return null;
    return (
      <div className="relative z-10 mb-2 w-full min-w-0 px-1">
        <Suggestions
          data-testid={TID_V4_FOLLOW_UP_SUGGESTIONS}
          aria-label={intl.formatMessage({ id: "chat.followUpSuggestions.label" })}
        >
          {suggestions.map((suggestion) => (
            <Suggestion
              key={suggestion}
              data-testid={TID_V4_FOLLOW_UP_SUGGESTION}
              data-suggestion-text={suggestion}
              suggestion={suggestion}
              onClick={onSelect}
              size="lg"
              className="shrink-0 text-ui-base"
            />
          ))}
        </Suggestions>
      </div>
    );
  },
);
