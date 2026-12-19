# Vowel Plotter

把在 Praat 等软件中测得的 **F1、F2** 画成元音图。可以查看单元音的点位和分布，也可以沿着箭头比较双元音、三元音的动程。程序在浏览器中离线运行，数据留在本机。

| 单元音 · 散点与分布椭圆 | 双元音 · 目标点与动程 | 三元音 · 个体与平均轨迹 |
| :---: | :---: | :---: |
| [![五组单元音的均值、散点和分布椭圆](docs/monophthongs.svg)](docs/monophthongs.svg) | [![ai、au、ei、ou 的起点、终点及动程方向](docs/diphthongs.svg)](docs/diphthongs.svg) | [![iau 和 uai 在七个相对时点上的个体轨迹与平均轨迹](docs/triphthongs.svg)](docs/triphthongs.svg) |

三张图均由 Vowel Plotter 1.1.1 用内置模拟数据导出。点击图片可查看大图。

[完整使用说明](GUIDE.txt) · [双元音示例工作簿](assets/双元音示例.xlsx) · [三元音示例工作簿](assets/三元音示例.xlsx)

## 第一次使用

已有便携包时，解压后用新版 Edge 或 Chrome 打开 **Vowel Plotter.html**。从 GitHub 下载的源码 ZIP 需要先[构建便携版](#构建便携版)。

1. 点击首页的 **使用示例数据**，选择单元音、双元音或三元音。复合元音可以在“手动目标点”和“相对时间取样”之间切换。
2. 在绘图页勾选想比较的元音和图层。拖动音标可以避开重叠的点，测量值保持不变。
3. 在“统计”页复核原始行和分组结果。在“导出”页设置尺寸，下载 SVG、PDF 或 PNG。用于 Typst 排版时，可以直接插入 SVG。

**关闭或刷新前请按 Ctrl+S 保存项目。** 程序不会自动保存原始语料。`.vplot` 包含当前工作表的原始数据，连同未选中和已排除的行一起保存。只想分享图形样式时，可导出 `.vpstyle` 模板。

## 导入自己的数据

支持 XLSX、CSV、TSV、TXT，也可以从 Excel 复制表格后粘贴。建议保留列名，F1 和 F2 使用同一单位的原始频率（Hz 或 kHz）。导入后核对工作表、列名和单位，再点击 **生成元音图**。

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

## 读图与统计

横轴 F2 从左向右递减，纵轴 F1 从上向下递增。可以使用 Hz、对数 Hz、Bark（Praat 或 Traunmüller）及 Lobanov 归一化。程序先换算每个测量值，再计算所选尺度上的均值和协方差。

**实线分布椭圆** 描述各次发音的离散程度。**虚线均值置信椭圆** 用 Hotelling T² 表示均值估计的不确定性。每组至少要有三个不共线的有效点才能画出椭圆。上面的 CSV 每个元音只有一次发音，想看椭圆可选用内置示例。

复合元音的椭圆按位置分别计算，每个椭圆只对应一个目标点或时点。计算公式、统计假设和参考资料见[使用说明第五节](GUIDE.txt)。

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
```

如需检查旧版兼容性，可在 `qa/` 下放入用 1.0 版模拟数据保存的 `old-v1.vplot` 和 `old-v1.vpstyle`。

</details>

## 第三方许可

随附的 Andika、Charis SIL 和 Gentium Plus 字体采用 SIL Open Font License。字体和第三方组件的许可文本见[第三方许可.txt](第三方许可.txt)。
