# SPDX-License-Identifier: GPL-2.0-only
"""One slow drawing: python3 run.py RECIPE OUT key=value ... (see bake.cpp and recipes.py)"""
import sys,subprocess,time
from recipes import SKY
name=sys.argv[1]; out=sys.argv[2]; extra=sys.argv[3:]; p=SKY[name]
subprocess.check_call(['../bake',f'field=../out/{name}',f'out=../out/{out}.f32']+[f'{k}={p[k]}' for k in p if k in ('L','end','aper','z0','H','gamma','base','sigma','erode','soft','lift','fray','foot')]+extra)
