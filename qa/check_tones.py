"""Independent check of the demo, browser exports and speaker weighting."""
import sys
from pathlib import Path
from xml.etree import ElementTree
from openpyxl import load_workbook
from PIL import Image
import numpy as np

qa = Path(__file__).resolve().parent
dist = Path(sys.argv[1]) if len(sys.argv)>1 else qa.parent / 'dist'
def read(path):
    book = load_workbook(path, read_only=True, data_only=True)
    rows = list(book.active.values)
    book.close()
    return rows

sheet=read(dist/'示例与模板'/'单字调示例.xlsx')
assert len(sheet)==97 and len(sheet[0])==17
assert read(qa/'tone-wide.xlsx')==sheet[:1]
assert read(qa/'tone-long.xlsx')==read(dist/'示例与模板'/'单字调长表模板.xlsx')
def check(a,b):
    np.testing.assert_allclose(a,b,atol=0.00000054,rtol=0)

detail=read(qa/'tone-all.xlsx')[1:]
stats=read(qa/'tone-stats.xlsx')[1:]
assert len(detail)==1056 and len(stats)==44
# qa/tones.cjs exports the two speakers with equal weights, five reference lines.
hz=np.array([row[6:] for row in sheet[1:]],float).reshape(2,4,12,11)
dur=np.array([row[5] for row in sheet[1:]],float).reshape(2,4,12)
lg=np.log10(hz)
ref=lambda a: a.reshape(2,1,1,1)
lz=(lg-ref(lg.mean(axis=(1,2,3))))/ref(lg.std(axis=(1,2,3),ddof=1))
mn=ref(lg.min(axis=(1,2,3)))
mx=ref(lg.max(axis=(1,2,3)))
t=5*(lg-mn)/(mx-mn)
st=12*np.log2(hz/100)
check(np.array([row[10:15] for row in detail],float),np.stack([hz,lg,st,lz,t],axis=-1).reshape(-1,5))
a=1+t.mean(axis=2)*.8
mean=a.mean(axis=0)
sd=a.std(axis=0, ddof=1)
half=12.7062*sd/np.sqrt(2)
check(np.array([[r[5],r[7],r[8],r[9]] for r in stats],float),
      np.stack([mean,sd,mean-half,mean+half],axis=-1).reshape(-1,4))
check(np.array([r[10:15] for r in stats],float),np.stack([hz,lg,st,lz,t],axis=-1).mean(axis=(0,2)).reshape(-1,5))
check(np.array([r[15] for r in stats],float),np.repeat(dur.mean(axis=(0,2)),11))
assert [int(r[6]) for r in stats]==np.floor(mean.ravel()+.5).astype(int).tolist()
grid=read(qa/'tone-grid.xlsx')
assert grid[0][5:]==sheet[0][6:]
check([x[5:] for x in grid[1::5]],mean)
check([x[5:] for x in grid[2::5]],sd)
assert all(row[3:5]==(24,2) for row in stats)
for f in ['plot','mono']:
    svg=ElementTree.parse(qa/('tone-'+f+'.svg')).getroot()
    assert svg.attrib['aria-label'].startswith('F0')
    assert all('NaN' not in v and 'Infinity' not in v for el in svg.iter() for v in el.attrib.values() if not v.startswith('data:image/'))
    if f=='mono':
        assert any('stroke-dasharray' in mark.attrib for mark in svg.iter())
pdf=(qa/'tone-plot.pdf').read_bytes()
assert pdf.startswith(b'%PDF-') and pdf.rstrip().endswith(b'%%EOF')
pic=Image.open(qa/'tone-plot.png')
assert pic.size==(886,620) and abs(pic.info['dpi'][0]-150)<.05
print('Checked 1056 sample values (Hz, log, ST, LZ, T), 44 speaker-balanced summaries, SD, 95% CI, durations, levels, templates, PDF, SVG and PNG.')
