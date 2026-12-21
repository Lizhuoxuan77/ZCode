# 会话后续输入建议 Chip

## 目标

已有会话的每轮助手回答成功结束后，在主输入框上方显示最多 3 条建议 Chip。每条 Chip 是用户下一条可能发送的完整输入；点击后只把对应文本写入输入框并聚焦，用户可以修改或手动发送。

首轮回答结束后也生成。生成时以最新一条真实用户输入及本轮助手回答为主，近期对话只作为必要背景。

## Feature Summary

| Field            | Value                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| Developer intent | 在已有会话输入框上增加模型生成的后续输入建议，复用现有输入预测链路                                                 |
| Capability       | 会话后续输入建议 Chip                                                                                              |
| Change layer     | presentation、option-source、validation；点击仍使用原草稿提交路径，不改变发送命令                                  |
| Operating mode   | implementation-handoff                                                                                             |
| Primary seeds    | `ConversationComposer`、`conversationInputPredictionV4`、`v4/conversation/inputPrediction`、输入预测模型编排与缓存 |
| Out of scope     | 逐字补全、自动发送、独立模型选择器、新设置项、打开历史会话时批量补生成、新建任务静态推荐改版                       |

## UI Surface Matrix

| User scenario                | UI entry             | Shared implementation                     | Display/draft owner                                                 | Default/inherit source               | Validation/gating                            | Commit action                    | Authority/persistence                               | Mode boundary                                     | Must remain isolated from                          |
| ---------------------------- | -------------------- | ----------------------------------------- | ------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------- | -------------------------------- | --------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------- |
| 回答结束后继续追问           | 已有会话主输入框上方 | 共用 Composer、建议按钮、现有输入预测服务 | 建议展示由当前 Composer 的临时状态持有；正文仍由现有草稿 owner 持有 | 当前会话模型与最近对话；最新一轮优先 | 当前 pane 聚焦、运行时就绪、成功终态、空草稿 | 点击只写草稿；之后由用户手动发送 | CLI 只读预测缓存；草稿按原 session/workspace 持久化 | 桌面与手机 Web 共用 Host attachment，不另起运行时 | 新建任务静态推荐、手机灰字预测旧规则、其他会话草稿 |
| 手机灰字预测下一条输入或续写 | 现有 KMP 手机输入框  | 同一输入预测查询                          | 手机现有 hint 状态                                                  | 缺省用途保持原提示词和至少两轮门槛   | 原 hello 能力、草稿与空闲门禁                | 原手机采纳路径                   | 原 CLI 缓存与降级                                   | `web-remote-replayable` 不变                      | 新 Chip 的缓存与进行中请求不得互相覆盖或取消       |

## Shared And Divergent Behavior

| Concern              | Shared across surfaces                                                | Deliberately different                               | Why it matters for this change             |
| -------------------- | --------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------ |
| UI/component         | 复用建议按钮的横向滚动和低强调样式                                    | 新 Chip 不使用新建任务推荐的插件安装流程             | 避免把静态推荐与模型预测混成一套状态机     |
| Option source        | 复用 `conversationInputPredictionV4` 的非流式模型调用、候选解析和降级 | 新用途首轮即可生成，并强调最新一轮；缺省用途规则不变 | 满足首轮可见，同时保持旧客户端兼容         |
| Default/inheritance  | 沿用当前会话模型和 Host 总开关                                        | 不增加 UI 模型选择或设置项                           | 控制改动面和调用成本                       |
| Validation           | 都按 session/revision/requestId 防旧结果                              | 新 Chip 还要求成功回答终态、当前 pane 聚焦和空草稿   | 防止流式重复调用、跨会话显示和覆盖用户输入 |
| Commit effect        | 点击后仍走原草稿写入和手动发送链路                                    | Chip 自身不提交任何会话命令                          | 不绕过 CommandInbox 或产生第二条发送路径   |
| Persistence/recovery | 复用 CLI 的 16 条终态缓存与草稿持久化                                 | 建议展示不持久化；历史会话打开不主动补请求           | 避免无操作模型费用，过期建议不回潮         |

## Feature Relationships

| Rank           | From                   | Semantic edge         | To                       | Condition               | Why inspect it                             | Evidence                                                                           |
| -------------- | ---------------------- | --------------------- | ------------------------ | ----------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------- |
| must-inspect   | 主输入框               | queries-through       | 现有输入预测服务         | 每轮成功结束且空草稿    | 复用模型、鉴权、超时与降级，不新增调用体系 | `packages/services/src/zcode-agent/zcodeAgentService.ts`                           |
| must-inspect   | 新用途与缺省用途       | isolated-by           | 缓存键和进行中请求键     | 同 session 两种用途并存 | 防止错用缓存与互相取消                     | `apps/zcode-cli/packages/bootstrap/src/zcode-protocol/input-prediction-handler.ts` |
| must-inspect   | Chip 点击              | writes-through        | 现有 Composer 草稿 owner | 点击时草稿仍为空        | 保证预填可持久化、可聚焦且不自动发送       | `packages/ui/src/v4/ConversationComposer.tsx`                                      |
| should-inspect | 新 Chip 与新建任务推荐 | remains-distinct-from | 静态推荐与插件解析       | 两种入口同时存在        | 避免复用错误的异步和提交语义               | `docs/ui/conversation-draft-suggested-prompts.md`                                  |
| conditional    | 手机 Web 主输入框      | reuses                | 当前 Host attachment     | 远程 workspace          | 不另起 Agent、Host 或远控会话              | `packages/ui/src/hooks/useWorkspaceServices.tsx`                                   |
| invariant-only | 缺省手机预测           | preserves             | 原两轮门槛和灰字行为     | 请求不带新用途          | 旧客户端行为不变                           | `docs/web-remote-control/mobile-input-prediction.md`                               |

## State Owners And Commit Sinks

| State/fact   | Draft/display owner                     | Authoritative owner                    | Commit command/service          | Persistence/cache                                                        | Evidence                   |
| ------------ | --------------------------------------- | -------------------------------------- | ------------------------------- | ------------------------------------------------------------------------ | -------------------------- |
| 当前建议列表 | 当前 Composer 的建议 hook               | 仅是最新请求的可丢弃投影，不是会话事实 | `conversationInputPredictionV4` | CLI 按用途、session、revision、draft 缓存；UI 按用户输入与完成助手行核对 | 本规格过期规则             |
| 输入正文     | 现有 Composer 与 SessionPane 草稿 owner | 未提交正文不是 CLI 会话状态            | 原草稿写入函数                  | 原 session/workspace 草稿存储                                            | `ConversationComposer.tsx` |
| 已发送输入   | 不在建议功能中持有                      | CLI/runtime CommandInbox               | 用户手动发送后的原命令          | 原会话转录                                                               | 不新增发送入口             |

## 产品规则

### 触发与生成

1. 只处理已有会话的主输入框；新建任务、只读观察视图、选择侧聊和浮动单行输入框不显示。
2. 当前 pane 必须聚焦，目标 Host 的服务连接和运行时均已就绪。
3. 仅在 `control.phase === "completedSuccess"`，且最新轮次头为成功终态、对应助手正文为完成态时触发。停止、失败和流式过程中不生成。
4. 每轮身份由工作区、session、日志代际、最新真实用户输入的 rowId/turnId 与本轮完成助手行 rowId 组成。同一身份只自动请求一次；snapshot revision 只用于 CLI 缓存，不作为触发身份或单独的失效条件。标题等辅助事件可以合法推进 revision，不能因此误杀同一轮建议。
5. 只在当前窗口观察到新一轮完成后自动请求。打开历史会话、重新挂载或切回旧会话不批量补生成。
6. 新 Chip 用途允许首轮生成；模型输入以最新一轮为主、近期上下文为辅。缺省手机预测仍要求至少两轮。
7. 返回 `show` 时展示全部有效候选，最多 3 条。其他决定、请求异常、超时或旧 CLI 不支持都静默无建议，不重试、不阻塞输入。

### 展示与点击

1. 建议区位于实际输入编辑器上方，使用低强调按钮；窄屏横向滚动，不造成页面横向溢出。
2. 仅空草稿显示。用户开始输入、粘贴或接受其他预填时立即隐藏。
3. 点击时再次检查草稿仍为空；若已有正文则丢弃本次点击，不覆盖用户输入。
4. 点击通过现有草稿写入路径替换为空草稿的正文、调度持久化并聚焦，然后隐藏建议。不得自动发送、新建任务或修改会话运行态。
5. 用户之后手动发送，继续走原有发送、排队和失败恢复规则。

### 过期与隔离

出现以下任一情况时，在途响应和已显示建议都失效：

- 新请求已经替代当前请求；
- 最新真实用户输入、完成助手行或轮次改变，新一轮开始；
- session、workspaceIdentity、workspacePath、remoteSessionId 或日志代际改变；
- 用户开始编辑草稿、pane 失焦、会话重新运行或组件卸载。

回包必须同时匹配 requestId、请求时用户输入与完成助手行身份、session/workspace。CLI 缓存键与进行中请求键都包含用途，新 Chip 与手机灰字预测不得互相取消或复用彼此的候选。revision 变化本身不作废旧建议；只有上述对话身份变化才作废。

### 时序

```text
成功回答终态
  → Composer 记录本轮身份并发起一次新用途预测
  → Host 只读转发，CLI 调当前会话模型
  → UI 核对 requestId + 用户输入 + 完成助手行 + workspace
  → 空草稿时展示 Chip
  → 点击时再次核对空草稿
  → 原草稿 owner 写入、持久化、聚焦
  → 用户手动发送，进入原命令准入
```

## Must-Preserve Invariants

| Invariant                                    | Surfaces/modes                     | Proof needed                     | Evidence                        |
| -------------------------------------------- | ---------------------------------- | -------------------------------- | ------------------------------- |
| 点击不自动发送，不覆盖非空草稿               | 桌面与手机 Web                     | DOM 正文、网络请求、手动发送正文 | 桌面 E2E                        |
| 首轮生成，手机缺省预测仍至少两轮             | 新 Chip / KMP                      | 协议和 CLI 定向回归              | core/bootstrap/shared tests     |
| 两种用途缓存与取消隔离                       | 同 session 两种调用方              | 并发与缓存定向回归               | bootstrap tests                 |
| 流式 revision 不造成重复请求，迟到结果不复活 | 成功终态、切轮次、切会话、开始输入 | 网络次数和 DOM                   | 桌面 E2E                        |
| 不创建额外 Agent、Host、会话或权威队列       | 本地与远程 workspace               | 服务路由及会话身份               | 现有服务链路和 E2E session 断言 |

## Codegraph Evidence

| Seed                                 | Query                       | Direct callers / key path                                            | Depth | Interpretation               |
| ------------------------------------ | --------------------------- | -------------------------------------------------------------------- | ----- | ---------------------------- |
| `ConversationComposer`               | 只读源码调用链探索          | `SessionPane → ConversationComposer → ChatPromptEditor → 原草稿写入` | 2     | 确认建议挂载点和唯一草稿路径 |
| `conversationInputPredictionV4`      | 只读源码调用链探索          | `UI service → Host → CLI handler → sidecar → generateWorkspaceText`  | 2     | 确认可复用的辅助模型能力     |
| `ConversationInputPredictionHandler` | 直接缓存/取消路径           | `handle → cache/inFlight → predict → decideInputPrediction`          | 2     | 确认用途必须进入两个键       |
| 当前工具限制                         | 本环境未提供 codegraph 工具 | 使用仓库只读搜索与关键文件复核，不把静态可达当产品语义               | 2     | 图谱新增只记录已确认语义     |

## Graph Drift Candidates

| Candidate                          | Live-code evidence                                | Missing/stale graph relation               | Proposed follow-up |
| ---------------------------------- | ------------------------------------------------- | ------------------------------------------ | ------------------ |
| 现有手机输入预测没有独立功能图节点 | Host/CLI 已存在完整实现，原图只含新建任务静态推荐 | 缺少预测服务、两种用途隔离和主输入框新入口 | 本次确认后补齐     |
| React 主输入框尚无预测消费者       | `ConversationComposer` 未调用预测服务             | 新 surface 需要登记                        | 本次确认后补齐     |

## Graph Delta

| Status    | Node/edge                                                           | Semantic reason                  | Evidence         | Action     |
| --------- | ------------------------------------------------------------------- | -------------------------------- | ---------------- | ---------- |
| confirmed | 后续建议 capability、主输入框 surface、预测 service、临时展示 owner | 用户确认每轮回答后生成并点击预填 | 用户决策与本规格 | 更新功能图 |
| confirmed | surface→service、surface→草稿 owner、service→两种交付边界、用途隔离 | 明确复用与隔离关系               | 当前源码         | 更新功能图 |

## Clarification Log

| Round | Question           | User answer                                             | Boundary fixed           | Follow-up needed |
| ----- | ------------------ | ------------------------------------------------------- | ------------------------ | ---------------- |
| 1     | 建议 Chip 何时生成 | 每轮回答后，包括首轮；以最新 query 为主并参考必要上下文 | 不做逐字补全；点击只预填 | no               |

## Boundary Decisions

| Boundary | Decision                       | Includes               | Excludes / prunes                    | Source      |
| -------- | ------------------------------ | ---------------------- | ------------------------------------ | ----------- |
| 触发     | 成功回答结束后，每轮一次       | 首轮和后续轮           | 流式、停止、失败、历史批量补生成     | 用户/本规格 |
| 展示     | 已有会话主输入框、聚焦、空草稿 | 桌面和手机 Web         | 新建任务、只读、选择侧聊、浮动单行框 | 本规格      |
| 点击     | 写入并聚焦，随后隐藏           | 可继续编辑、手动发送   | 自动发送、覆盖非空草稿               | 用户/本规格 |
| 模型     | 当前会话模型和现有 Host 总开关 | 首轮新用途、近期上下文 | 新模型选择器、新设置项、额外重试     | 本规格      |
| 兼容     | 可选用途；缺省行为不变         | 缓存和取消键含用途     | 改变手机旧两轮门槛                   | 本规格      |

## Dimensions

| Dimension | Values / equivalence classes                     | Include?       | Reason                             |
| --------- | ------------------------------------------------ | -------------- | ---------------------------------- |
| 轮次      | 首轮 / 后续轮 / 新一轮替代旧轮                   | yes            | 决定生成与过期                     |
| 会话阶段  | running / completedSuccess / interrupted / error | yes            | 只有成功终态允许生成               |
| 草稿      | 空 / 请求期间变为非空 / 点击前变为非空           | yes            | 保护用户正文                       |
| 入口      | 主输入框 / 新建任务 / 选择侧聊 / 浮动框 / 只读   | yes            | 仅主输入框开启                     |
| 客户端    | 桌面 / 手机 Web，本地 / 远程 workspace           | representative | 共用服务与草稿规则，不做全平台排列 |
| 模型结果  | show / suppress / unavailable / cancelled / 迟到 | yes            | 静默降级和 latest-wins             |
| 视觉      | 390px / 1200px、深浅主题、中英文长文本           | representative | 防止布局与可访问性回归             |

## Pruning Decisions

| Decision ID | Pruned combinations                  | Guard/invariant          | Product reason             | Representative coverage    |
| ----------- | ------------------------------------ | ------------------------ | -------------------------- | -------------------------- |
| FSC-P1      | 每个流式 revision 都请求             | 每轮身份只请求一次       | 控制费用并避免持续取消     | FSC01 网络次数             |
| FSC-P2      | 运行中、失败或停止后显示             | 仅成功终态               | 避免建议基于未完成回答     | FSC01 前置与 FSC02 过期    |
| FSC-P3      | 逐字输入触发、自动发送、覆盖已有草稿 | 空草稿与点击预填规则     | 用户始终掌握发送权         | FSC02                      |
| FSC-P4      | 所有入口与所有远程组合全排列         | 共用同一服务与草稿 owner | 避免重复矩阵；远程身份保留 | FSC01/FSC03 + 现有远控回归 |
| FSC-P5      | 修改手机旧门槛或两种用途相互取消     | 用途隔离                 | 向后兼容                   | CLI 定向测试               |

## Accepted Cases

| Case ID | Setup                                   | Action                                                            | Assertions                                                                                                           | Evidence layers        | E2E status                    |
| ------- | --------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------- |
| FSC01   | 新会话，主输入框为空，首轮模型成功回答  | 等待建议，再点击其中一条并手动发送                                | 首轮出现 3 条；点击精确预填且不发送；手动发送正文一致；同一 session 进入第二轮并重新生成；预测请求带正确辅助调用身份 | UI、网络、session      | manual-review                 |
| FSC02   | 成功回答后预测在途，或建议已显示        | 用户输入正文、开始新一轮，随后释放旧响应；在已有正文时尝试旧 Chip | 旧建议不显示、不覆盖正文、不自动发送；新请求次数受控                                                                 | UI、网络               | manual-review                 |
| FSC03   | 两个会话/工作区目标， pane 焦点变化     | 切会话、切 pane、改变远程身份后释放旧响应                         | 旧建议不串目标；非聚焦 pane 不发起；草稿隔离                                                                         | UI、服务参数           | planned，复用现有切换用例代表 |
| FSC04   | 390px 与 1200px，深浅主题，中英文长候选 | 键盘导航并激活 Chip                                               | 横向滚动可用、页面无横向溢出、焦点可见、名称可读                                                                     | 浏览器 DOM、截图、键盘 | planned/manual                |

## E2E Handoff Notes

- Provider fixture：case-local 主请求与预测请求分开匹配；预测使用其系统提示词识别，并断言 `x-zcode-query-source=input_prediction`。候选返回确定 JSON。
- File-system fixture：无额外业务文件。
- Timing strategy：主路径 `fast-text`；迟到响应用受控释放，不用固定等待猜测。
- Docker preset：候选先保持 `manual-review/pending`，未经人工 review、转正和隔离回放不加入。
- Review risks：旧 fixture 的主请求 matcher 必须排除预测提示词；点击预填与真正发送要用网络证据区分；未实跑的矩阵行不得标为 covered。

## Unresolved Questions

| Question | Candidate answers          | Scope difference | Owner     |
| -------- | -------------------------- | ---------------- | --------- |
| none     | 生成时机与点击行为均已确认 | 无               | 用户/产品 |

## Planning Handoff

| Item             | Destination                                                 | Status                            |
| ---------------- | ----------------------------------------------------------- | --------------------------------- |
| Spec update      | 本文与 `docs/web-remote-control/mobile-input-prediction.md` | complete                          |
| Case catalog     | `docs/conversation-session-case-catalog.md`                 | complete                          |
| Coverage matrix  | `docs/testing/conversation-session-e2e-coverage-matrix.md`  | planned/manual-review，待实跑更新 |
| Decision backlog | 无 undefined 项                                             | complete                          |
| E2E handoff      | `conversation-session/composer/manual-review/pending/`      | ready                             |
