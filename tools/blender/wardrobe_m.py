# 男装：每个函数做一套，返回 Kit（见 kit.py 和 people/WARDROBE.md）
import numpy as np  # noqa: F401
import cloth as cl  # noqa: F401
import garment as g  # noqa: F401
import outfits as o
from kit import Kit, body, once, jeans_bits
from garment import SKIN, TOP, BOT, SHOE, SOLE, ACC, TRIM, METAL  # noqa: F401


def m_tee(b=None):
    b = b or body('m')
    k = Kit(b)
    s = k.shoes('sneaker')
    jn = once('m_jeans', lambda: o.trousers(b, shoe=s))
    te = once('m_tee', lambda: o.top(b, start=2, sim=dict(col=jn, bend=0.12)))
    J = b.J
    k.cloth(te, TOP, 3600, 900, 190, [(J['neck_01'], 'rib', TOP, 0.019), ((0, 0.9, 0), 'hem', TOP, 0.02), (J['lowerarm_l'], 'hem', TOP, 0.02), (J['lowerarm_r'], 'hem', TOP, 0.02)])
    k.cloth(jn, BOT, 3800, 950, 200, [(J['foot_l'], 'hem', BOT, 0.02), (J['foot_r'], 'hem', BOT, 0.02)])
    jeans_bits(k, jn)
    k.hands(0.42)
    return k


OUTFITS = dict(m_tee=m_tee)
