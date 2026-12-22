# 窗后的房间

窗户、橱窗后面看到的房间是用 Blender（Cycles）渲染好的真实内景，拼成一张图集 `js/models/rooms.webp`，
游戏里按视线算出每扇窗该看到房间的哪一块（`js/facade.js` 的 `interior()`），所以走动时有真实的纵深。

- `rooms.py`：26 间房——12 种店（便利店、服装店、咖啡馆、面馆、书店、理发店、洗衣房、药房、数码店、面包房、花店、中介）、
  8 种住家、4 种办公室、2 种大堂。`roomkit.py` 是公用的家具和货架。
- `displays.py`：12 层橱窗陈列（假人模特、花桶、书架……），带透明度，单独一层，立在玻璃后 0.45 米。
- `atlas.py`：拼图集。`rooms.webp` 是生成的，别手改；改了房间就重渲那一间再拼。

```bash
PY=/tmp/bl/venv/bin/python            # Blender 的 Python 模块（bpy）
$PY rooms.py /tmp/rooms/hi 64 1 cafe  # 只渲咖啡馆；不写名字就全渲
$PY displays.py /tmp/rooms/disp 72 1
python3 atlas.py /tmp/rooms/hi /tmp/rooms/disp ../../../js/models/rooms.webp
```

图集里的顺序（和 `js/shops.js` 的 `n`、`js/facade.js` 的 `id` 对应）：0–11 店，12–15 办公室，16–17 大堂，18–25 住家。
