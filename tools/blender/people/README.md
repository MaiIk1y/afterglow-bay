# 写实人物

游戏里的人物是这里的脚本生成的：连续蒙皮的人体、布料模拟出来的衣服、发片做的头发，每样都有近、中、远三档精度。
游戏代码在 `js/people/`：`render.js`（渲染）、`pose.js`（动作）、`looks.js`（谁穿什么、长什么样）、`data/`（脚本导出的数据，不要手改）。行人 AI 在 `js/people.js`。

## 素材来源和许可

- 底模是 MakeHuman / MPFB2 的人体网格，**CC0 1.0**。从 PyPI 下载 `anny` 0.6.2 的 wheel
  （sha256 `bad70bdc2be0dfa9880d60129c3a1339678f08f493184f637dc2825c3e27b8d2`），
  **只用** `anny/data/mpfb2` 这个文件夹，解压到 `/tmp/hum/x_anny/`（或用环境变量 `MPFB_DATA` 指定）。
  包里的 smplx（非商用）和 soma 不要用。数据约 69 MB，没有放进仓库。
- 衣服、鞋、头发、帽子、脸的贴图全部由脚本生成，没有外部素材，没有真实品牌。

## 环境

Python 3.13：bpy 5.3.1、pymeshlab 2025.7.post1、numpy、scipy、scikit-image、pillow；系统包 `libopengl0`（pymeshlab 要用）。
中间文件都在 `/tmp/hum`（`work` 头的顶点，`out` 图片，`kit` 成套衣服，`head` 成套的头，`cache` 布料模拟结果）。

## 从头生成一遍（在 `tools/blender/` 里跑）

```bash
python people/preview_heads.py m && python people/preview_heads.py f      # 捏脸，存下 12 个头的顶点
KIT_CACHE=/tmp/hum/cache python wardrobe.py /tmp/hum/kit m_tee f_dress    # 做衣服，名字见 wardrobe_*.py 里的 OUTFITS
python headkit.py /tmp/hum/head m1 m2 m3 m4 m5 m6 f1 f2 f3 f4 f5 f6 hats   # 头、头发、帽子
python export_people.py /tmp/hum/kit /tmp/hum/head ../../js/people/data   # 导出（后面加名字就只导出那几个，加 tex 重拼贴图）
```

| 文件 | 作用 |
|---|---|
| `human.py` | 读底模、捏体型、22 根骨骼和权重、站立姿势 |
| `heads.py` | 12 张脸的参数（m1–m6、f1–f6），`head_verts` 接到统一的脖子上 |
| `facetex.py` | 脸的贴图（眉毛、嘴唇、胡茬、皱纹……，存成"肤色的倍数"，1.0 = 贴图值 × 1.25）和眼球贴图 |
| `hair.py` | 头发贴图、发帽 + 发片、12 种发型、络腮胡、睫毛 |
| `headkit.py` | 把脸、眼球、头发合成三档；中远景用距离场做成封闭的实体再减面；三种帽子；贴图拼成一张 |
| `cloth.py` / `outfits.py` | 布料模拟、重新布线、减面；上衣和裤子的裁剪 |
| `shoes.py` | 运动鞋、皮鞋、靴子、平底鞋 |
| `garment.py` / `kit.py` | 包边、领口、口袋、扣子、腰带等零件；环境光遮蔽；一套衣服的三档合成 |
| `wardrobe*.py` | 一整套穿搭（`_m` 男装、`_f` 女装、`_h` 外套 / 西装 / 警服），规格写在 `people/WARDROBE.md` |
| `weights.py` | 导出前整理骨骼权重：袖子和身子、左右腿串了的分清，腋下抹匀，下摆跟腿走的比例设上限 |
| `export_people.py` | 打包成 `js/people/data/` |
| `people/preview_*.py` | 渲染检查用 |

## 数据格式

- 坐标用米，人朝 +z，左手在 +x；位置存成 int16，量程 ±2.2 米。骨头在静止姿势下没有旋转，只有关节位置。
- 每个顶点带一个区域号，也就是调色板的第几格：0 皮肤 1 上衣 2 下装 3 鞋面 4 鞋底 5 点缀（内搭、鞋带） 6 皮带等深色 7 金属 8 头发 9 帽子 10 眼球 11 腿（丝袜或光腿）。
- 头和帽子放在同性别的参考身体上，游戏里按脖子关节平移到每套衣服的身体上。
- `face.jpg` 4096×2048：4 列 × 3 行脸部贴图，最下面一行是眼球、发丝纹理和一块中性色。`hair.png` 三个通道是亮度、斜向、透明。

## 游戏里怎么画

- 每人每帧占数据贴图的一行：22 根骨骼 × 3 个像素（3×4 矩阵）+ 12 格配色 + 头的偏移。每套衣服、每个头、每顶帽子按精度各一个实例化网格，顶点着色器按行取矩阵。
- 走路和跑步先算两只脚踩在哪，再反推膝盖和胯，脚不会打滑；司机的手反推到方向盘上（各车型的方向盘位置在 `pose.js` 的 `DRIVE`）。

## 已知的小问题

- 络腮胡下巴处有几个小洞，会露出皮肤；中分长发的发际线正中有个小缺口。
- 远景（30 米外）的袖口、下摆边缘有点毛糙。
