# 船

全部的船都是 Python 写的模型（放样船壳、甲板、船舱、座椅、发动机、栏杆），打包成一个文件 `js/models/boats.bin`，
由 `js/boats.js` 读和画。`boats.bin` 是生成的，别手改。

| 脚本 | 内容 |
|---|---|
| `boatkit.py` | 底层工具：船壳放样、甲板、船舱、栏杆，环境光遮蔽烘焙，打包 |
| `small.py` | 水上摩托、橡皮艇、快艇、远洋快艇、中控艇（巡逻艇）、木质老爷艇 |
| `yachts.py` | 帆船、拖网渔船、飞桥游艇、超级游艇 |
| `ships.py` | 港口里停着的拖轮、集装箱船、散货船（不能开，能上去走） |
| `boats.py` | 名字 → 建模函数和尺寸的总表 |
| `preview.py` | 渲一张预览图 |
| `build.py` | 打包；每条船两级精度，四个进程一起烘 |

```bash
PY=/tmp/bl/venv/bin/python                       # Blender 的 Python 模块（bpy）
mkdir -p /tmp/boats && $PY preview.py cruiser lf # /tmp/boats/cruiser_lf.jpg
$PY build.py ../../../js/models/boats.bin        # 全部重打；后面写名字就只重做那几条
```

坐标和游戏一致：+z 船头，+y 上，+x 左舷；y = 0 是水线，z = 0 在船中间，单位米。每个建模函数返回的 `meta` 里写着驾驶位、
能走的甲板（`pads`）和挡人的东西（`solid`），改了船的样子要一起改。价钱、速度、重量在 `js/boats.js` 的 `BT` 里。
