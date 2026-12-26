"""所有的船：名字 → 建模函数，尺寸（长、宽，米）。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from small import jetski, dinghy, runabout, gofast, console, classic
from yachts import sailer, sails, trawler, cruiser, superyacht
from ships import tug, cargo, bulk

BOATS = dict(jetski=jetski, dinghy=dinghy, runabout=runabout, gofast=gofast, console=console, patrol=lambda m: console(m, True), classic=classic, sailer=sailer, sails=sails, trawler=trawler, cruiser=cruiser, superyacht=superyacht, tug=tug, cargo=cargo, bulk=bulk)
SIZE = dict(jetski=(3.3, 1.16), dinghy=(4.5, 1.95), runabout=(7.0, 2.44), gofast=(12.6, 2.75), console=(11.4, 3.15), patrol=(11.4, 3.15), classic=(8.8, 2.5), sailer=(11.6, 3.7), sails=(11.6, 3.7), trawler=(14.7, 4.9), cruiser=(18.2, 4.95), superyacht=(50, 9.6), tug=(24.4, 9.2), cargo=(172, 26), bulk=(118, 19.5))
