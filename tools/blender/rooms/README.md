# 房间：窗后的、能走进去的

两套东西用的是同一批家具和房间（`roomkit.py`）：

1. **窗后的房间**——远处的窗户、橱窗后面看到的内景。用 Cycles 渲染成图，拼成一张图集 `js/models/rooms.webp`，
   游戏里按视线算出每扇窗该看到房间的哪一块（`js/facade.js` 的 `interior()`），所以走动时有真实的纵深。
2. **能走进去的房间**——走近以后换上的真 3D 房间：网格 + 烘焙好的光照 + 碰撞盒，存成 `js/models/rooms/*.bin`，
   由 `js/rooms.js` 读和画（店铺、住宅），名车馆由 `js/dealer.js` 画。

`rooms.webp` 和 `*.bin` 都是生成的，别手改。

| 脚本 | 内容 |
|---|---|
| `roomkit.py` | 公用的家具、货架、模特、材质；`Kit` 把零件收在 `comps` 里，两套东西都从这里取 |
| `rooms.py` | 28 间房：14 种店、8 种住家、4 种办公室、2 种大堂 |
| `displays.py` | 14 层橱窗陈列（假人模特、花桶、书架、武器……），带透明度，立在玻璃后 0.45 米 |
| `mood.py` | 每间房整体多亮（酒馆比别的店暗），图集和模型共用，两边才对得上 |
| `atlas.py` | 把渲好的图拼成图集（3072×4032，位置写在文件开头） |
| `mesh.py` | 把店铺和橱窗陈列导出成能走进去的模型：丢掉谁都看不见的面，烘光照，写碰撞盒、店员和顾客站的位置、玻璃 |
| `homes.py` | 能买下来住的七个家（老公寓、海滨公寓、Loft、小楼、天际中心、别墅、顶层）：床、衣柜、枪柜、沙发、留声机的位置都在 `SPOT` 里 |
| `dealer.py` | 霞光名车馆的大展厅；灯光和天光分两遍烘，游戏里按时间混合。展车的位置要和 `js/dealersite.js` 一致 |
| `guns.mjs` `guns_lo.py` | 把游戏里的武器模型导出、减面，给武器店的墙架和柜台用 |

```bash
PY=/tmp/bl/venv/bin/python            # Blender 的 Python 模块（bpy）
$PY rooms.py /tmp/rooms/hi 64 1 cafe  # 只渲咖啡馆的内景图；不写名字就全渲
$PY displays.py /tmp/rooms/disp 72 1
python3 atlas.py /tmp/rooms/hi /tmp/rooms/disp ../../../js/models/rooms.webp

$PY mesh.py ../../../js/models/rooms /tmp/rooms/hi 96 cafe     # 能走进去的咖啡馆；曝光照着上面那张内景图对齐
$PY homes.py ../../../js/models/rooms 96 h_loft                # 一处住宅；--shot <文件夹> 只渲预览
$PY dealer.py ../../../js/models/rooms 96                      # 名车馆

node guns.mjs <three.min.js> /tmp/rooms/guns.json              # 改了武器模型才需要
$PY guns_lo.py /tmp/rooms/guns.json /tmp/rooms/guns.npz   # 之后跑 rooms.py、mesh.py 时带上 GUN_FILE=/tmp/rooms/guns.npz
```

图集里的顺序（和 `js/shops.js` 的 `n`、`js/facade.js` 的 `id` 对应）：0–11 店，12–15 办公室，16–17 大堂，18–25 住家，最底下一排是武器店、酒馆。

几条经验：

- 贴在一起的两个面要错开 1–2 厘米，不然烘出来是黑的。
- 坐标是 x 沿着店面、y 往屋里、z 向上；店面宽窄不一，游戏里会把房间左右拉开，家具保持原来的大小，跟着各自的「锚点」挪。
- 窄店面里家具会挤在一起；`js/rooms.js` 的 `reach()` 会算从门口能不能走到柜台，走不到就拿走一件挡路的。拿走的家具在墙上、地上留着烘进去的影子，由 `relit()` 从四周亮处匀过来补上。
- 游戏里只画面的正面，Cycles 两面都画：渲染图上看着好好的，游戏里可能是空的。加了新家具要进游戏里凑近看一遍。
- 霓虹灯的颜色要很饱和、亮度要压低（乘上曝光以后在 1 左右），再亮就被游戏的色调映射洗成白色。
