<div align="center">

# Spectral Press

### 把声音变成图像：仅用通用生图模型完成乐器分轨、直标音高和弦与亚像素测频

<p>
  <a href="README.md">English</a> ·
  <a href="README_zh.md"><strong>简体中文</strong></a>
</p>

<p>
  <a href="https://anionex.github.io/spectral-press/"><img src="https://img.shields.io/badge/在线工作台-立即体验-16a34a?style=for-the-badge" alt="在线工作台" /></a>
  <img src="https://img.shields.io/badge/音频神经网络-零接入-111827?style=for-the-badge" alt="Zero Audio NNs" />
  <img src="https://img.shields.io/badge/前端工作台-React_19_+_Vite-0f766e?style=for-the-badge" alt="React 19 + Vite" />
  <img src="https://img.shields.io/badge/正弦波盲测误差-%C2%B12--3_Hz_(%3C0.7px)-ca8a04?style=for-the-badge" alt="Sine Control Accuracy" />
  <img src="https://img.shields.io/badge/License-MIT-2563eb?style=for-the-badge" alt="MIT License" />
</p>

<p>
  <a href="#研究初心">研究初心</a> •
  <a href="#方案">方案</a> •
  <a href="#3-防作弊盲测137--423--1738-hz-非标准纯正弦波">正弦波盲测</a> •
  <a href="#spectral-press-浏览器频谱工作台">前端工作台</a> •
  <a href="#核心实验规律">实验规律</a> •
  <a href="#快速复现">快速复现</a> •
  <a href="#坦诚的实验边界与局限">实验边界</a>
</p>

<br />

<img src="assets/demo-stem-separation.gif" alt="纯生图模型两阶段频谱语义上色与独立分轨" width="960" />

<p><sub><em>全程零音频神经网络。将单张 0–5502 Hz 线性灰度频谱送入通用图像生成模型（Nano Banana 3），一阶段按乐器语义上色，二阶段并发独立提取各轨灰度图，最后借用原混音 STFT 相位与传统程序化 DSP 还原出清晰音轨。</em></sub></p>

</div>

---

## 研究初心

今天的音频 AI 生态高度割裂：分轨用 Demucs，音高追踪用 CREPE / Basic Pitch，降噪用专用语音增强模型，插入音效又要换另一套音频扩散模型。

这个项目起源于一个很纯粹、有点反直觉的好奇心：

> **如果把声音转成一张标准的线性频率灰度频谱图（横轴 = 时间，纵轴 = 频率，亮度 = 分贝），通用图像生成模型内部，究竟已经“隐式学会”了多少音频理解与编辑能力？**

声音在频谱图上其实具有极强的视觉几何规律：
- **人声** 是带有颤音和共振峰起伏的连续波浪状谐波带；
- **钢琴与定音高乐器** 是清晰垂直起音后紧跟的水平平行谐波梯；
- **鼓组与打击乐** 是贯穿全频的宽带垂直立柱与低频锥形衰减尾音；
- **音高与和弦** 本质上就是纵轴上的精确像素坐标与谐波间距。

---

## 方案

### 1. 两阶段音乐分轨（`语义上色 → 并发独立提取`）

直接让生图模型从混音图里抽一条音轨，经常会漏掉弱泛音或串入邻近声部。拆成两步纯图像编辑后，结构一致性大幅提升：

1. **阶段一 · 频谱语义上色**：用半透明颜色描出所有可见声源（蓝 = 钢琴、金 = 人声、青 = 鼓组），并在右上角自动生成图例。
2. **阶段二 · 并发独立分轨**：以彩色标色图为引导（进阶**双图引导模式**同时输入原始无损灰度图），并发生成每条乐器在纯黑背景上的独立灰度频谱。
3. **零神经网络音频还原**：借用原混音复数 STFT 相位，配合纯程序化 DSP（广义维纳掩码 $M_i(t,f) = \frac{S_i(t,f)^p}{\sum_j S_j(t,f)^p + \epsilon}$ 或跨轨抑制）反演为可听音轨。

| 案例 | 测试片段 | 分离声部 | 实际流程 | 核心实测结果 |
| :--- | :--- | :--- | :--- | :--- |
| **[Case 01](cases/01-stem-separation-love-me-back/)** | *Love Me Back*（20.02 s） | 钢琴 · 人声 · 鼓组 | 一阶段上色 → 二阶段三轨提取 + 1 次参照人声去钢琴残余 | `0–5502 Hz` 线性轴完整保留 `0–150 Hz` 底鼓尾音（较 11k/22k 高出 4–23 dB） |
| **[Case 02](cases/02-stem-separation-million-day/)** | *Million Days*（12.31 s） | 人声 · 钢琴 | 双图参考引导提取 + 1 次参照人声去钢琴残余 | 跨轨 `人声–钢琴` 相关度由 `0.564` 骤降至 `0.080`，合成还原原混音相关达 `0.982` |

> 完整模板化提示词见 [`prompts/stage1_semantic_coloring.md`](prompts/stage1_semantic_coloring.md) 与 [`prompts/stage2_stem_isolation.md`](prompts/stage2_stem_isolation.md)。

---

### 2. 分轨成品直标音高（`Hz`）与和弦进行

把分出来的干净灰度频谱直接喂给同一个生图模型——**不给纵轴刻度线、不给音频输入、不给歌名**——它能直接在对应音符和和弦旁边标出音高与和声吗？

<div align="center">
  <img src="assets/demo-pitch-chord.gif" alt="Million Days 干净人声与钢琴频谱直标音高与和弦" width="960" />
</div>

我们对 3 首真实名曲的 4 条分轨成品做了**“官方公开乐谱 × 0.25 s 精细 HPS/FFT 实测 × 模型图面标注”**三方核对（[`cases/03-direct-pitch-chord/`](cases/03-direct-pitch-chord/)）：

| 分轨样本 | 原曲与官方调性 | 模型纯视觉图面标注 | 0.25 s FFT 与官方谱面核对结论 |
| :--- | :--- | :--- | :--- |
| **人声**（*Million Days*，12.31 s） | Sabai & Hoang · **C 大调 / A 小调** | 15 个音名 + Hz（`C4 263`、`D4 296`、`E4 330`、`B3 249`、`A3 220`） | **误差 ≤ 5 Hz**；连 11.0 s 仅持续 0.25 s 的经过音 `A3 (223.4 Hz)` 都被精准读出，全段仅漏 1 个短过渡音 `E4` |
| **钢琴**（*Million Days*，12.31 s） | 官方进行：**`Am → F → C → G`** | `0.09s Am7 → 3.53s Fmaj7 → 6.98s Cmaj7 → 10.39s G7` | **4/4 主干级数与换和弦时刻全中**；仅首和弦确为 `Am7`，后三个和弦多标了七音后缀 |
| **人声**（*Love Me Back*，20.02 s） | RITUAL & Tove Styrke · **C# 大调** | `D#4 → C#4`、`B3 → G#3`、`C#4 → F4 → D#4 → C#4` | **旋律音高约 95% 准确**（`C#4 +0c`、`F4 -3c`、`B3 -14c`、`G#3 +8c` 全数实测命中）；仅第 4 遍高音装饰漏半音 `F#4` |
| **伴奏**（*Holy 不插电版*，12.00 s） | Justin Bieber · **F# 大调**（`F# → C#/F → D#m7 → B` ×2） | 第一遍 `F# / F#maj9 → C#/F → D#m9 → B`；第二遍多标 6 框 | **第一遍一字不差读出原曲标志性低音转位 `C#/F`（`F2 = 87.5 Hz, +3c`）**；后段因残留人声滑音幻觉出 `G#7/C`、`D#7/G` |

---

### 3. 防作弊盲测：`137 / 423 / 1738 Hz` 非标准纯正弦波

上面几首都是流行名曲——**模型会不会是靠记住名曲和弦，或者按十二平均律音名凑数猜出来的？**

为了彻底证伪这个怀疑，我们用代码合成了 3 段**完全脱离十二平均律、没有任何谐波**的纯正弦波（`137.0 Hz`、`423.0 Hz`、`1738.0 Hz`），渲染成**无纵轴刻度、无网格**的 `3456 × 1152` 线性 `0–5502 Hz` 灰度图，并在**彻底关闭 `codeExecution` 代码工具（`nocode`）**与开启工具（`withcode`）两种条件下实测：

<div align="center">
  <img src="assets/demo-sine-control.gif" alt="137 / 423 / 1738 Hz 非标准纯正弦波盲测结果" width="960" />
</div>

| 片段 | 合成真值 | 最近标准音名（偏离音分） | PNG 实际像素质心折算 Hz (`5502*(1-y/1151)`) | **纯视觉无代码工具（18.6 s）** | 开启代码工具（47.2 s） |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `0.3–2.7 s` | **`137.0 Hz`** | C#3（`-20c`） | `y = 1121.22` → `142.36 Hz` | **`139 Hz`**（`+2 Hz`，`0.7 px`） | **`140 Hz`**（`+3 Hz`） |
| `3.3–5.7 s` | **`423.0 Hz`** | G#4（`+32c`） | `y = 1061.74` → `426.65 Hz` | **`426 Hz`**（`+3 Hz`，`0.1 px`） | **`426 Hz`**（`+3 Hz`） |
| `6.3–8.7 s` | **`1738.0 Hz`** | A6（`-22c`） | `y = 786.35` → `1743.03 Hz` | **`1740 Hz`**（`+2 Hz`，`0.6 px`） | **`1740 Hz`**（`+2 Hz`） |

> **铁证细节**：把 512 个 STFT 频点插值放大到 1152 像素高时，亮线像素质心相对于 `5502*(1-y/1151)` 系统性地偏高了 `+3.6 ~ +5.4 Hz`。而模型在 3 个频率上全都系统性地报高 `+2 ~ +3 Hz`（例如把实际位于 `426.65 Hz` 的像素线精准读成 **`426 Hz`**）——垂直像素定位精度高达 **0.1–0.7 像素**（全量程误差 `< 0.06%`），证明它是真的在按图像像素几何位置测量频率。可用 [`scripts/sine_control_test.py`](scripts/sine_control_test.py) 一键复现。

---

### 4. 语音去噪与生成式声音插入

这套“声音即图像”的编辑流程同样适用于语音降噪与声音插入（[`cases/05-denoise-and-sound-insertion/`](cases/05-denoise-and-sound-insertion/)）：

| 任务 | 模型 | 客观测量指标 | 实测表现 |
| :--- | :--- | :--- | :--- |
| **语音去白噪音** | Nano Banana 3 | 停顿区噪底从 `-12.3 dB` 降至 `-44.0 dB`；**STOI 可懂度 `0.9188`**；有声段幅度余弦 `0.9446` | 完整保留语音共振峰的同时抹平宽带底噪 |
| **串行绘制五声鸟鸣** | Nano Banana 3 | 在 `5.9–7.4 kHz` 画出 5 段自然鸟鸣；`80–4000 Hz` 人声余弦 `0.9996` | 直接在高频空白区“画”出新声音而不破坏原人声 |

---

## Spectral Press 浏览器频谱工作台

仓库同时包含本地优先的浏览器频谱工作台 **Spectral Press**（[`app/`](app/) · **[在线体验 →](https://anionex.github.io/spectral-press/)**，React 19 + Vite + Web Worker），用于交互式频谱编辑、局域重绘与一键两阶段分轨。

<div align="center">
  <img src="assets/hero-workbench.png" alt="Spectral Press 多轨频谱工作台界面" width="960" />
</div>

工作台完整功能与使用方式请查看子文档 [`app/README.md`](app/README.md)，本地启动：

```bash
git clone https://github.com/Anionex/spectral-press.git
cd spectral-press/app
npm ci && npm run dev
```

---

## 核心实验规律

经过 50 余组受控对照实验，我们总结出 5 条最关键的工程经验：

1. **频率上限决定成败（`0–5502 Hz` 线性最佳）**：把线性纵轴拉高到 `11025 Hz` 或 `22050 Hz` 后，核心音乐频段被压缩到画面底部 25%–50%，鼓组会退化成细竖条（`0–150 Hz` 底鼓能量暴跌 `4–23 dB`）。
2. **鼓组稳定性上线性轴优于对数/Mel 轴**：对数轴虽在 OpenMIC 闭集分类上 Micro-F1 略高（`18.87%` vs `12.77%`），但在连续分轨复测中多次出现结尾鼓组归零误分（`-72 dBFS` vs 线性 `-18 dBFS`）。
3. **双图参考引导显著优于单图直出**：阶段二同时喂入 `[原无损灰度图, 阶段一彩色标色图]`，弱谐波与尾音大幅回升（`+9–10 dB`），三次复测相关度达 `0.987–0.997`，合成还原原混音相关高达 `0.954–0.982`。
4. **零 API 成本的广义维纳掩码（`p = 2`）**：二阶段独立出图容易把同一音头重复分配给多个轨道，在还原端叠加 $M_i(t,f) = \frac{S_i(t,f)^p}{\sum_j S_j(t,f)^p + \epsilon}$ 与原混音相位，可零成本大幅降低跨轨串音并守恒还原原曲。
5. **默认 2K JPEG 瞬态优于强行 PNG + High Thinking**：盲听与瞬态测量显示，原生 `3456 × 1152` JPEG 默认推理对响指与底鼓瞬态保持更完整。

---

## 快速复现

[`scripts/`](scripts/) 提供了独立的 Python 复现脚本（依赖 `numpy`、`scipy`、`pillow`、`requests`）：

```bash
# 1. 将任意 WAV 渲染为标准 3456 x 1152 线性 0-5502 Hz 灰度频谱图
python scripts/render_spectrogram.py input.wav mix_spec.png

# 2. 用原混音相位 + 广义维纳掩码 (p=2) 将模型输出的分轨图还原为 WAV
python scripts/reconstruct_wiener.py \
  --mix input.wav \
  --stems piano.png vocals.png drums.png \
  --out ./reconstructed \
  --mode wiener2

# 3. 复现 137 / 423 / 1738 Hz 纯正弦波防作弊对照实验
python scripts/sine_control_test.py --out ./sine_test
# 配置 GEMINI_API_KEY 后加 --call-api 可直接复测纯视觉直读频率
```

---

## 坦诚的实验边界与局限

- **并非全部 1-shot**：多数音轨可单次完成，但重叠最严重的钢琴轨最多做过 **1 次基于同轮人声频谱的二次去残留编辑**；Case 03 音高/和弦直标与 Case 04 正弦波测频均为严格 **1-shot** 直出。
- **分轨相位借用原混音**：幅度谱图像不含相位，分轨还原借用了原混音 STFT 相位并配合轻量传统 DSP（未引入任何外部音频神经网络）；纯生成声音（如鸟鸣）使用 Griffin–Lim。
- **完全盲猜乐器编制尚不稳定**：不告知编制对双轨 *Million Days* 连跑 5 次，仅 1/5 准确拆成双轨，其余 4/5 会把钢琴音头过拆为鼓、左手低音过拆为贝斯。
- **伴奏残留人声会触发和弦幻觉**：当伴奏分轨残留波浪状人声滑音时（*Holy* 后半段），直标和弦会把残留泛音过度切分并幻觉出离调和弦（`G#7/C`、`D#7/G`）。
- **高频上限**：`0–5502 Hz` 聚焦核心乐音与中频泛音，不覆盖 `5.5 kHz` 以上的极高频空气感。

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。案例中展示的商业曲目仅保留短片段分析频谱图像与测量数据，不分发完整商业录音。

---

<div align="center">

<br />

### ~~*Are Image Generators Generalist Audio Learners?*~~

<br />

</div>
