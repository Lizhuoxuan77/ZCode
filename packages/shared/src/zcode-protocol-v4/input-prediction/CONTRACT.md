# remote-input-prediction

手机远控输入预测（ghost hint）与会话后续输入建议 Chip 共用 `v4/conversation/inputPrediction` 只读查询：调用方按草稿和用途向桌面发起请求，桌面 Host 转发给 CLI 旁路调用模型，返回最多 3 个候选。手机规格见 `docs/web-remote-control/mobile-input-prediction.md`，主输入框 Chip 规格见 `docs/ui/conversation-follow-up-suggestion-chips.md`。

本模块由四处组成：本目录 `contract.ts`（线格式 schema 与纯函数）、`packages/services/src/zcode-agent/inputPredictionSwitch.ts`（Host 侧开关）、CLI 的 `input-prediction-handler.ts`（协议处理）与 `input-prediction-sidecar.ts`（模型调用）。

不变量：

- 只读：预测不写会话、不进历史、不产生任务事件。
- 失败静默：开关关闭、无模型、超时或报错一律回 `unavailable`，不向调用方报错。
- hello 里的 `capabilities.inputPrediction` 和请求是否真的转发由同一个开关决定，二者必须一致。
- 请求用途缺省时保持手机原行为；新 Chip 用途允许首轮生成，两种用途的缓存键与进行中请求键必须包含用途，不能互相复用候选或取消。
- 同会话、同用途的新请求会取消旧请求；`requestId` 原样回显，调用方据此并配合 revision 丢弃过期响应。
