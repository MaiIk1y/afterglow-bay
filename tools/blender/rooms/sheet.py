# 把渲好的房间拼成一张对照图：python sheet.py <文件夹> <输出.png> <列数> [名字…]
import sys, numpy as np, os
from PIL import Image, ImageDraw
def tone(a, m=0.34):
    a = a.astype(np.float32); a = a * (m / max(1e-4, np.median(a.mean(2)) * 0.6 + a.mean() * 0.4)); a = np.where(a < 0.6, a, 0.6 + 0.4 * (1 - np.exp(-(a - 0.6) / 0.4))); return np.where(a < 0.0031, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - 0.055)
if __name__ == '__main__':
    d, out, col = sys.argv[1], sys.argv[2], int(sys.argv[3]); names = sys.argv[4:] or [f[:-4] for f in sorted(os.listdir(d)) if f.endswith('.npy')]
    I = [Image.fromarray((np.clip(tone(np.load(f'{d}/{n}.npy')), 0, 1) * 255).astype(np.uint8)) for n in names]
    w = max(i.width for i in I); h = max(i.height for i in I); o = Image.new('RGB', (w * col, h * -(-len(I) // col)))
    for k, i in enumerate(I): o.paste(i, (k % col * w, k // col * h)); ImageDraw.Draw(o).text((k % col * w + 4, k // col * h + 3), names[k], fill=(255, 60, 60))
    o.save(out); print(o.size)
