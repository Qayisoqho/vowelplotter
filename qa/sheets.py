from openpyxl import Workbook,load_workbook
from pathlib import Path
root=Path(__file__).parent
demo=load_workbook(root/'sample.xlsx')
assert demo.active.max_row==121
book=Workbook()
book.active.title='说明'
book.active.append(['示例：没有测量结果'])
sheet=book.create_sheet('IPA')
sheet.append(['发音人','元音','第一共振峰','第二共振峰','词条','位置'])
for s in ['甲','乙']:
    for i,v in enumerate(['ɑ̃','øː','ɨ','œ','ə','呀']):
        for j in range(9):
            sheet.append([s,v,260+i*80+j*7+(s=='乙')*90,2550-i*200+4*j**2,'T'+str(j),'首' if j%2 else '尾'])
sheet.append(['甲','øː',None,2300,'空值','尾'])
sheet.append(['甲','ə',1200,830,'异常','首'])
book.save(root/'multi.xlsx')
(root/'foreign.txt').write_text('Vowel\tF1\tF2\rɯ\t321\t1423\rɛ\t520\t1833\rɑ\t815\t1092',encoding='utf-16')
