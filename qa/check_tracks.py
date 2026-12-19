"""Check all reference values using an independent computation on Excel files."""
import sys
from pathlib import Path
from xml.etree import ElementTree as ET
from openpyxl import load_workbook
import numpy as np
from PIL import Image

qa = Path(__file__).resolve().parent
dist = Path(sys.argv[1]) if len(sys.argv)>1 else qa.parent/'dist'
def table(path):
    return list(load_workbook(path, read_only=True, data_only=True).active.values)
source = table(dist/'示例与模板'/'time_demo.xlsx')
point_table = table(qa/'times-points.xlsx')[1:]
single_table = table(qa/'times-tokens.xlsx')[1:]
mean_table = table(qa/'times-mean.xlsx')[1:]
assert len(point_table)==21 and len(single_table)==36 and len(mean_table)==3
assert table(qa/'times.xlsx')==[source[0]]
assert table(qa/'targets.xlsx')==[table(dist/'示例与模板'/'targets_demo.xlsx')[0]]
def expect(a,b):
    np.testing.assert_allclose(a,b,atol=5.1e-6,rtol=0)
def lengths(xy):
    return np.linalg.norm(xy[-1]-xy[0]),np.linalg.norm(np.diff(xy,axis=0),axis=1).sum()
for vowel,pos,n,*stats in point_table:
    xy=np.array([r[4:6] for r in source[1:] if r[2]==vowel and r[3]==int(pos[:-1])])
    assert n==len(xy)==12
    expect(stats,np.r_[xy.mean(0),xy.std(0,ddof=1),np.corrcoef(xy.T)[0,1]])
for vowel,speaker,code,seq,disp,length,ms,speed in single_table:
    token=sorted((r[3:] for r in source[1:] if r[:3]==(speaker,code,vowel)))
    xy=np.array([r[1:3] for r in token])
    span=(token[-1][0]-token[0][0])*.01*token[0][-1]
    d,l=lengths(xy)
    expect([disp,length,ms,speed],[d,l,span,1000*l/span])
for vowel,n,seq,disp,length in mean_table:
    xy=np.array([r[4:6] for r in source[1:] if r[2]==vowel]).reshape((n,7,2))
    expect([disp,length],lengths(xy.mean(0)))
for fn in ('times.svg','timesavg.svg'):
    svg=ET.parse(qa/fn).getroot()
    assert svg.attrib['width']=='150mm' and svg.attrib['height']=='105mm'
    assert not svg.findall('.//{*}text') and not svg.findall('.//{*}image')
    assert b'NaN' not in (qa/fn).read_bytes()
assert (qa/'times.pdf').read_bytes().startswith(b'%PDF-')
with Image.open(qa/'times.png') as png:
    assert png.size==(1772,1240) and abs(png.info['dpi'][0]-300)<.01
print('Checked 21 per-position fits, 36 individual displacements/lengths/durations/rates, three mean paths, templates and graphics.')
