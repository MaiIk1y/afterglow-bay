# 衣柜命令行：python wardrobe.py <输出文件夹> <名字> [名字...]，每套存成一个 pkl
import importlib
import pickle
import sys
import time

ALL = {}
for q in ('wardrobe_m', 'wardrobe_f', 'wardrobe_h'):
    try:
        ALL.update(importlib.import_module(q).OUTFITS)
    except Exception as e:          # 几个文件同时在改的时候，别人的没写完不影响自己的
        print('跳过', q, repr(e))

if __name__ == '__main__':
    for n in sys.argv[2:]:
        t = time.time()
        r = ALL[n]().done()
        pickle.dump(r, open(f'{sys.argv[1]}/{n}.pkl', 'wb'))
        print(n, {q: len(r[q]['F']) for q in ('near', 'mid', 'far')}, 'sole', round(r['sole'], 4), round(time.time() - t), 's', flush=True)
