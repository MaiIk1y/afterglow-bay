# 每间房调到多亮：拼图集（atlas.py）和烘真房间（mesh.py）用同一个数，远处的图和走近的房间才对得上
MOOD = {'bar': 0.2}      # 酒馆要暗一点
def mood(n): return MOOD.get(n, 0.34)
