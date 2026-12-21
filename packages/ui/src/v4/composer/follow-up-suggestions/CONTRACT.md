# conversation-follow-up-suggestions

已有会话主输入框的后续建议 Chip。模块只负责按成功终态请求现有输入预测服务、持有可丢弃的展示结果，以及渲染候选；完整规格见 `docs/ui/conversation-follow-up-suggestion-chips.md`。

不变量：

- 首轮和后续轮都在成功回答结束后生成，但只在当前窗口观察到 running → completedSuccess 后触发；不为历史会话批量补请求。
- 每轮只请求一次，revision 仅用于 CLI 缓存；UI 以用户输入与本轮完成助手行身份核对回包，避免标题等辅助事件误杀建议。
- 空草稿、聚焦主 pane、运行时就绪才可显示；开始输入、切轮次/会话/工作区、失焦或卸载后旧响应失效。
- 建议列表是当前 Composer 的临时投影，不是会话事实，不持久化；输入正文仍由原草稿 owner 独占。
- 点击只通过原草稿路径预填并聚焦，不自动发送、不覆盖非空草稿。

交集：宿主 `ConversationComposer` 提供快照、草稿是否为空和运行时门禁，并在点击时调用原草稿写入路径；模型调用、缓存和失败降级仍由现有 `conversationInputPredictionV4` 服务链负责。
