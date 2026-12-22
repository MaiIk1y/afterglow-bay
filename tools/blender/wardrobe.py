# 衣柜命令行：python wardrobe.py <输出文件夹> <名字> [名字...]，每套存成一个 pkl
import pickle
import sys
import time
import wardrobe_f
import wardrobe_h
import wardrobe_m

ALL = {**wardrobe_m.OUTFITS, **wardrobe_f.OUTFITS, **wardrobe_h.OUTFITS}

if __name__ == '__main__':
    for n in sys.argv[2:]:
        t = time.time()
        r = ALL[n]().done()
        pickle.dump(r, open(f'{sys.argv[1]}/{n}.pkl', 'wb'))
        print(n, {q: len(r[q]['F']) for q in ('near', 'mid', 'far')}, 'sole', round(r['sole'], 4), round(time.time() - t), 's', flush=True)
