## 工作台设置 · 生图

在 src/Dialogs.jsx 复用 Settings、ChoiceField、remember-key 和 footer。生图参数单独成页，避免 API 密钥表单变长。四项导航沿用 src/style.css 的等宽滑块和键盘焦点，移除图标以容纳多语言。模型设置独立保存，切换选项无需重新填写密钥。

保留思考、尺寸、格式、输入精度和代码工具五项。自动保存后无需额外保存按钮。仅非 2K 时提示尺寸差异。默认参数不显式发送思考、媒体精度和格式。恢复按钮在参数无改动时禁用。菜单沿用 Radix 的键盘与选中反馈，滑块复用现有 reduced-motion 规则。

验收资料位于 ../../work/daw-qa/banana-settings/。check.cjs v2 验证切换、刷新、模拟提交和恢复，v2default.png、v2open.png、v2custom.png、v2en.png、v2ja.png 覆盖浅色和深色。v1ja.png 的工程标签超宽 4px，调整后英日文均无溢出。Chrome CDP 验证中文标签使用 Noto Sans SC，英文标签使用 Manrope，日文实际字形未单独核验。

Gemini 3.5 Flash 评审见 v2layout.json 和 v2detail.json。保留简短标签以适应窄侧栏，日语沿用现有既定值用语。下拉选中项带对勾，菜单在触发框下方，两者分别承担当前值展示和键盘选择。恢复与提示文字沿用原有表单层级，省去额外装饰图标，未因风格偏好调整间距。未发现需进一步更改的布局或交互问题。

## 工作台设置 · API

沿用 src/Dialogs.jsx 的地址、模型、密钥和保存控件。仅展示 Gemini 配置，移除单选项的协议菜单，不增加替代标签。src/preferences.js 忽略旧版其他协议配置，避免沿用其密钥。

验收截图与 Gemini 3.5 Flash 评审在 ../../work/daw-qa/banana-settings/api{zh-CN,en,ja}.png 和 apilayout.json。三种语言均无协议下拉框，旧 OpenAI 配置回到官方地址和空密钥，Gemini 测试值保存后可重新加载。复核认为字段顺序清楚，无需增加额外说明。保留原控件字体、焦点与动效。

## 轨道快捷操作 · 一键分轨与一键删除

在 `src/TrackLane.jsx` 的 `.lane-actions` 中并排放置 5 个等宽图标按钮（静音、分轨、编辑、设置、删除），并将 `--label` 调整为 `clamp(188px, 15.5vw, 224px)`、按钮尺寸调整为 `27 × 27 px`，保证单行排布不换行不溢出；删除按钮默认中性色，仅悬停时显露红调，点击一次立即删除并复用既有撤销栏与 `Ctrl/⌘+Z`。

自动分轨逻辑独立置于 `src/separate.js`：一阶段向 Gemini 发送自主识别标色提示词并在返回缺省文本时自动裁剪右上角图例补读 JSON，随后立即在当前轨道正下方插入静音的「总分色图」轨，再按图例并行提取全部声部插入其下方；若父轨有原导入音频 `recording.pcm`，子轨继承 `phasePcm` 并通过 `src/dsp.worker.js` 的 `phaseMask` 保留原混音相位还原。`src/lib.js` 的 `apiBase()` 对 `/gemini` 路径自动补全 `/v1beta`。无头 Chrome 验证 5 键单行布局、一键删除与撤销、两阶段自动分轨与深浅色主题，截图在 `../../work/daw-qa/separate-{initial,after,dark}.png`。
