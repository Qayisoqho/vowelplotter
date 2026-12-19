import csv,sys
from pathlib import Path
import numpy as np, math
from openpyxl import load_workbook, Workbook
from xml.etree import ElementTree as ET
from PIL import Image
base=Path(__file__).parent
real=load_workbook(base/'stats.xlsx',data_only=True).active
values=list(real.values)[1:]
rows=list(load_workbook(base/'details.xlsx',data_only=True).active.values)[1:]
assert len(rows)==120
for key,n,f1,f2,s1,s2,corr in values:
    xy=np.array([[float(r[3]),float(r[4])] for r in rows if r[2]==key])
    z=7*np.log((xy/650)+np.sqrt(1+(xy/650)**2))
    expected=np.r_[z.mean(axis=0),z.std(axis=0,ddof=1),np.corrcoef(z.T)[0,1]]
    np.testing.assert_allclose([f1,f2,s1,s2,corr],expected,atol=5.1e-6,rtol=0)
    assert len(xy)==n
for fn in ('graphic.svg','mono.svg','ipa.svg'):
    svg=ET.parse(base/fn).getroot()
    assert svg.attrib['width']=='150mm' and svg.attrib['height']=='105mm'
    assert not svg.findall('.//{*}text')
assert not ET.parse(base/'graphic.svg').getroot().findall('.//{*}image')
for fn in ('graphic.pdf','ipa.pdf'):
    assert (base/fn).read_bytes().startswith(b'%PDF-')
with Image.open(base/'graphic.png') as png:
    assert png.size==(1772,1240) and abs(png.info['dpi'][0]-300)<.01
assert list(load_workbook(base/'blank.xlsx').active.values)==[('Speaker','Vowel','F1_Hz','F2_Hz','Token')]
print('Independent NumPy check passed, all 25 values within rounding tolerance. OpenPyXL, SVG XML, PDF headers and PNG pixel/dpi checks passed.')
