# 把渲好的 28 间房和 14 种橱窗陈列拼成一张 3072×4032 的图集：python atlas.py <房间文件夹> <陈列文件夹> ../../../js/models/rooms.webp
# 位置和 js/facade.js 的 interior() 一致：上面 3×4 格店铺（1024×512），第 5 行办公室和大堂（512×256），第 6 行住家（384×256），
# 再下面 4×3 格橱窗陈列（768×240，带透明），最底下是后来加的枪店和酒馆：内景 (0, 3280)、(1024, 3280)，陈列 (0, 3792)、(768, 3792)
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet import tone
from mood import mood
SHOP = 'store boutique cafe noodle books salon laundry pharmacy gadgets bakery florist agency'.split()
WORK = 'openplan meeting cubicle lounge lobby lobby2'.split()
FLAT = 'living bedroom kitchen dining study tvroom kid loft'.split()
src, disp, out = sys.argv[1:4]
A = Image.new('RGBA', (3072, 4032))
def put(n, x, y, w, h, m=0.34):
    a = tone(np.load(os.path.join(src, n + '.npy')), m)
    A.paste(Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((w, h), Image.LANCZOS), (x, y))
for i, n in enumerate(SHOP): put(n, i % 3 * 1024, i // 3 * 512, 1024, 512)
for i, n in enumerate(WORK): put(n, i * 512, 2048, 512, 256, 0.3)
for i, n in enumerate(FLAT): put(n, i * 384, 2304, 384, 256, 0.3)
MORE = ['gunshop', 'bar']
for i, n in enumerate(MORE): put(n, i * 1024, 3280, 1024, 512, mood(n))
for i, n in enumerate(SHOP + MORE):
    a = np.nan_to_num(np.load(os.path.join(disp, f'd_{n}.npy')).astype(np.float32), posinf=8); al = np.clip(a[..., 3:], 0, 1)
    c = np.clip(a[..., :3] / np.maximum(al, 0.02), 0, 8) * (0.85 if n in ('bakery', 'cafe', 'noodle', 'books', 'florist', 'gunshop', 'bar') else 0.62); c = np.where(c < 0.6, c, 0.6 + 0.4 * (1 - np.exp(-(c - 0.6) / 0.4)))
    c = np.where(c < 0.0031, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
    A.paste(Image.fromarray((np.clip(np.concatenate([c, al], 2), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA'), (i % 4 * 768, 2560 + i // 4 * 240) if i < 12 else ((i - 12) * 768, 3792))
A.save(out, quality=88, method=6, alpha_quality=90); print(out, A.size, os.path.getsize(out) // 1024, 'KB')
