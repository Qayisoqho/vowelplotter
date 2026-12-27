# Vowel Plotter

用 Praat 等工具提取频率数据后，在浏览器里绘制**元音图、复合元音动程图和单字调曲线**。程序在本地离线运行，表格和录音无需上传。

**源码版本 1.3.0** · [已发布的便携版](https://github.com/Qayisoqho/vowelplotter/releases) · [使用说明](GUIDE.txt) · [示例工作簿](assets/) · [从源码构建](#构建便携版)

| 单元音 · 散点与分布椭圆 | 双元音 · 目标点与动程 |
| :---: | :---: |
| [![五组单元音的均值、散点和分布椭圆](docs/monophthongs.svg)](docs/monophthongs.svg) | [![ai、au、ei、ou 的起点、终点及动程方向](docs/diphthongs.svg)](docs/diphthongs.svg) |
| **三元音 · 个体与平均轨迹** | **单字调 · 五度格局** |
| [![iau 和 uai 在七个相对时点上的个体轨迹与平均轨迹](docs/triphthongs.svg)](docs/triphthongs.svg) | [![四个调类在十一个相对时点上的平均调型](docs/tones.svg)](docs/tones.svg) |

以上各图均使用内置模拟数据。点击图片可查看大图。

## 第一次使用

1. 从 [Releases](https://github.com/Qayisoqho/vowelplotter/releases) 的 **Assets** 下载所需版本的便携 ZIP。解压全部文件，双击 **Vowel Plotter.html**，建议使用新版 Edge 或 Chrome。GitHub 自动生成的 `Source code` 压缩包需要先[构建](#构建便携版)。
2. 在首页点 **使用示例数据**，选择单元音、双元音、三元音或单字调。复合元音可以切换“手动目标点”和“相对时间取样”。
3. 在 **绘图** 页选择发音人和图层，拖动标签可避开重叠的点。在 **统计** 页复核测量值和分组结果，在 **导出** 页设置尺寸，下载 SVG、PDF 或 PNG。用于 Typst 排版时可直接插入 SVG。

## 单字调

**1.3.0 新增自定义区域导入。** 同一位发音人的多次发音分块记录在一张表里时，可以直接在原表上选取原始 F0。程序按每次发音保留曲线，支持 XLSX、CSV、TSV、TXT 和粘贴表格。

### 试一次分块导入

打开 [单字调分块示例.xlsx](assets/单字调分块示例.xlsx)，或在首页选择 **单字调 → 自定义区域 → 下载分块示例**。这份表有三个数据块，每块四个调类，每条曲线取 11 个点。

1. 导入文件，确认数据方向为 **每列一个声调**。若时间沿行从左向右排列，改选“每行一个声调”。
2. 检查调类名称 `B1:E1`、相对时间 `A2:A12` 和第一块 F0 数值 `B2:E12`。点对应输入框后可以在原表上拖选，也可以直接输入地址。只框选原始频率，避开时长、对数值和汇总行。
3. 点 **查找相似区域**。示例中还会找到 `B16:E26` 和 `B30:E40`。逐块核对，取消勾选可跳过某次发音，漏选的块可用“添加发音区域”手动补上。
4. 核对预览下方的 **3 次 × 4 个调类** 和 **132 个有效点**。这 12 条曲线中，每个调类有 33 个点。点 **生成声调图**，在“个体曲线”和“平均调型”之间切换，比较各次发音。

[![分块示例的选区预览，右侧列出三次发音的地址，左下角按调类汇总有效点数](docs/area-selection.png)](docs/area-selection.png)

同一批选区共用一套调类和时间，大小须一致，区域不能重叠。时间留空时按 0% 至 100% 等距取样。若换一位发音人仍沿用相同表格布局，点 **保存选区**，再在新表中 **加载选区**，重新填写发音人即可。

### 也可以使用宽表或长表

使用以 Hz 为单位的原始 F0，采样点数可自定。下面是一份可直接粘贴的五点宽表。完整的多发音人示例见 [单字调示例.xlsx](assets/单字调示例.xlsx)。

```csv
Speaker,Tone,Token,0%,25%,50%,75%,100%
S01,阴平,T001,185,186,185,187,186
S01,阴平,T002,181,182,182,183,181
S01,去声,T003,206,193,166,135,108
S01,去声,T004,201,190,161,133,105
```

- **宽表**每次发音一行。连续的基频列可以用百分数、0–1 的比例，或按列等距分配时间。
- **长表**每个时点一行。例如使用 `Speaker,Tone,Token,Time_pct,F0_Hz`，同一次发音的各行共用一个 `Token`。有总时长时可另填 `Duration_ms`。

### 读图与复核

- 可查看个体曲线、平均调型、离散范围和五度格局。纵轴支持 Hz、log₁₀ Hz、半音、对数 Z 分数（LZ）和 T 值。离散范围可选标准差或逐时点 95% 置信区间。
- 程序按发音人分别计算参考调域，默认先换算各点再求平均。多人数据可按发音人等权或按发音次数加权，也可叠加或分面比较。
- 默认保留所有有效点，包括降调的末点。点击图上的点可回看原始测量。在 **首末点与缺测** 中可以按调类或单次发音批量处理，也可逐点选择“保留不定界”或“标为缺失”。缺测点保留原时间位置。

调域、五度换算和统计方法见[使用说明第七节](GUIDE.txt)。

## 元音与动程

可从文件导入，也可以从 Excel 复制表格后粘贴。建议保留列名，F1 和 F2 使用同一单位的原始频率（Hz 或 kHz）。导入后核对工作表、列名和单位，再点击 **生成元音图**。可下载[双元音示例](assets/双元音示例.xlsx)和[三元音示例](assets/三元音示例.xlsx)试用。

| 绘图方式 | 每行代表什么 | 至少需要的列 |
| --- | --- | --- |
| 单元音 | 一次发音的测量结果 | `Vowel`、`F1_Hz`、`F2_Hz` |
| 手动目标点 | 一次发音中的一个目标点 | 上述三列加 `Token`、`Target` |
| 相对时间取样 | 一次发音中的一个取样时点 | 上述单元音三列加 `Token`、`Time_pct` |

例如，在首页选择 **手动目标点**，复制下面的 CSV 并粘贴，即可画出一次 *iau* 和一次 *ai* 的动程。

```csv
Speaker,Token,Vowel,Target,F1_Hz,F2_Hz
S01,T001,iau,1,318,2420
S01,T001,iau,2,806,1340
S01,T001,iau,3,390,845
S01,T002,ai,1,710,1540
S01,T002,ai,2,342,2330
```

- 同一次发音的各行共用一个 `Token`，每行都写完整的元音标签。再读一次同一个元音时换一个编号。多人数据请同时填写并匹配 `Speaker`。
- `Target` 只表示先后顺序。按相对时间取样时，将这一列换成 `Time_pct`，例如 `20%`、`50%`、`80%`。需要计算平均速率时，另加 `Duration_ms`，填写整个元音的时长（毫秒）。
- 程序按相同的取样序列分别计算平均轨迹，不自动插值。图上的空心点表示起点，箭头指向最后一个取样点。

### 读图与统计

横轴 F2 从左向右递减，纵轴 F1 从上向下递增。可以使用 Hz、对数 Hz、Bark（Praat 或 Traunmüller）及 Lobanov 归一化。程序先换算每个测量值，再计算所选尺度上的均值和协方差。

**实线分布椭圆** 描述各次发音的离散程度。**虚线均值置信椭圆** 用 Hotelling T² 表示均值估计的不确定性。每组至少要有三个不共线的有效点才能画出椭圆。上面的 CSV 每个元音只有一次发音，想看椭圆可选用内置示例。

复合元音的椭圆按位置分别计算，每个椭圆只对应一个目标点或时点。计算公式、统计假设和参考资料见[使用说明第五节](GUIDE.txt)。

## 保存和分享

**刷新或关闭前按 Ctrl+S 保存项目。** 程序不会自动保存原始语料。

| 文件 | 用途 | 保存的内容 |
| --- | --- | --- |
| `.vplot` | 继续分析 | 包含原始测量和分析设置。普通导入含当前表未选中和已排除的行。分块导入只保存已勾选数据整理成的宽表，原表布局请另留存。 |
| `.vpstyle` | 复用图形样式 | 不含样本数据。元音和单字调分别使用各自的样式模板。 |
| `.vparea` | 在同版式的新表中复用选区 | 仅保存数据方向、单元格地址和勾选状态，不含发音人和测量值。 |

## 构建便携版

已用 Node.js 24 和 pnpm 11 验证。首次安装依赖通常需要联网。已下载并解压源码的用户可以在项目根目录从第三条命令开始。

```sh
git clone https://github.com/Qayisoqho/vowelplotter.git
cd vowelplotter
pnpm install --frozen-lockfile --ignore-scripts
pnpm run check
pnpm test
pnpm run build
```

双击 `dist/Vowel Plotter.html` 即可离线使用，无需启动服务器。制作便携包时，请将整个 `dist/` 目录打包，保留使用说明、示例与模板和[第三方许可](第三方许可.txt)。

## 源码与测试

| 位置 | 内容 |
| --- | --- |
| [src/math.ts](src/math.ts) · [src/trajectories.ts](src/trajectories.ts) | 频率换算、归一化、椭圆、逐点统计和动程计算 |
| [src/tone.ts](src/tone.ts) · [src/toneplot.ts](src/toneplot.ts) | 单字调读入、调域、归一化、统计和绘图 |
| [src/areas.ts](src/areas.ts) · [src/area-grid.ts](src/area-grid.ts) | 工作表框选、相似区域查找、校验与选区配置 |
| [src/io.ts](src/io.ts) · [src/prefs.ts](src/prefs.ts) | 表格读写、列映射和设置校验 |
| [src/plot.ts](src/plot.ts) · [src/placement.ts](src/placement.ts) · [src/output.ts](src/output.ts) | 图形坐标、音标避让和图像导出 |
| [src/app.ts](src/app.ts) · [src/view.html](src/view.html) · [src/style.css](src/style.css) | Vue 状态、页面布局和交互 |
| [build.mjs](build.mjs) · [samples.mjs](samples.mjs) | 编译单文件页面、嵌入字体和示例、生成分发文件 |
| [tests/](tests/) · [qa/](qa/) | 计算与读入测试、浏览器和导出结果检查 |

首页复合元音示例和分发包使用同一组 [工作簿](assets/)。更新数据时保留“手动目标点”和“相对时间取样”两个工作表名，重新构建后可用 `node qa/examples.cjs` 对照首页示例与直接导入的结果。

<details>
<summary>可选的浏览器与导出测试</summary>

额外测试需要 Playwright、Edge 和 Python 的 openpyxl、NumPy、Pillow。构建后，将 `dist/示例与模板/vowels_demo.xlsx` 复制为 `qa/sample.xlsx`，再将相同内容另存为 `qa/sample.csv`，依次执行以下命令。

```sh
node qa/examples.cjs
python qa/sheets.py
node qa/check.cjs
python qa/analysis.py
node qa/trajectories.cjs
python qa/check_tracks.py
node qa/tones.cjs
python qa/check_tones.py
node qa/areas.cjs
```

如需检查旧版兼容性，可在 `qa/` 下放入用 1.0 版模拟数据保存的 `old-v1.vplot` 和 `old-v1.vpstyle`。

</details>

## 第三方许可

随附的 Andika、Charis SIL 和 Gentium Plus 字体采用 SIL Open Font License。字体和第三方组件的许可文本见[第三方许可.txt](第三方许可.txt)。
