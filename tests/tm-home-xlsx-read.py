#!/usr/bin/env python3
"""Independent stdlib reader of the actual browser download: numeric SUM semantics, not Excel runtime."""
import argparse, json, zipfile, re
from decimal import Decimal
from xml.etree import ElementTree as ET
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('file',type=Path)
p.add_argument('version',choices=('baseline','candidate'))
p.add_argument('--role',choices=('tm','manager','utt'),default='tm')
a=p.parse_args()
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def local_text(el):
 return ''.join(t.text or '' for t in el.findall('.//s:t',ns))
def require(x,msg):
 if not x: raise SystemExit('FAIL: '+msg)
with zipfile.ZipFile(a.file) as z:
 require(z.testzip() is None,'damaged workbook')
 string_table=[]
 if 'xl/sharedStrings.xml' in z.namelist():
  string_table=[local_text(e) for e in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('s:si',ns)]
 def read_cell(c):
  t=c.get('t','n');v=c.find('s:v',ns);value=v.text if v is not None else ''
  if t=='s': return ('text',string_table[int(value)])
  if t=='inlineStr': return ('text',local_text(c))
  if t=='str': return ('text',value)
  if t=='n' and value:
   return ('number',Decimal(value))
  return (t,value)
 # The monthly details card generates one sheet. Look for actual headings first,
 # then assert three label rows and facts by actual cell column/row references.
 hits=[]
 for name in z.namelist():
  if not re.fullmatch(r'xl/worksheets/sheet[0-9]+\.xml',name): continue
  cells={}
  for c in ET.fromstring(z.read(name)).findall('.//s:c',ns):
   m=re.fullmatch(r'([A-Z]+)(\d+)',c.get('r',''))
   if m: cells[(m.group(1),int(m.group(2)))]=read_cell(c)
  rows={row for col,row in cells}
  for row in rows:
   if (a.role=='tm' and cells.get(('A',row))==('text','Направление') and cells.get(('B',row))==('text','Факт')) or (a.role!='tm' and cells.get(('A',row))==('text','Салон') and cells.get(('B',row))==('text','Телефоны · Факт')):
    hits.append((name,row,cells))
 require(len(hits)==1,'missing or ambiguous month details sheet')
 name,head,c=hits[0]
 if a.role!='tm':
  expected_rows=['Тестовый салон A']+(['Тестовый салон B'] if a.role=='utt' else [])
  labels=[v[1] for (col,row),v in sorted(c.items(),key=lambda x:x[0][1]) if col=='A' and row>head and v[0]=='text' and v[1]]
  require(labels==expected_rows,'XLSX role scope differs from allowed salons')
  minus=c.get(('B',head+1))
  plus=c.get(('B',head+2)) if a.role=='utt' else None
  if plus is not None: require(plus==('number',Decimal(2000)),'positive 2000 not numeric')
  if a.version=='candidate':
   require(minus==('number',Decimal(-1200)),'manager amount not numeric -1200')
  else:
   require(minus and minus[0]=='text' and re.sub(r'\s+',' ',minus[1])=='−1 200 ₽','baseline manager text regression not reproduced')
  s=sum(x[1] for x in (minus,plus) if x is not None and x[0]=='number')
  expected=(800 if a.role=='utt' else -1200) if a.version=='candidate' else (2000 if a.role=='utt' else 0)
  require(s==expected,'manager SUM semantics wrong')
  print(json.dumps({'sheet':name,'role':a.role,'salons':labels,'rub_negative':[minus[0],str(minus[1])],'SUM_numeric_cells_semantics':str(s),'Excel_runtime_recalculation':False},ensure_ascii=False))
  raise SystemExit(0)
 expected_labels=['ID−17','29.12.2026','TEST-SIM']
 labels=[c.get(('A',head+i)) for i in range(1,4)]
 require(labels==[('text',l) for l in expected_labels],'date/ID not intact text')
 minus,plus,sim=[c.get(('B',head+i)) for i in range(1,4)]
 require(plus==('number',Decimal(2000)),'positive 2000 not numeric')
 
 if a.version=='candidate':
  require(minus==('number',Decimal(-1200)),'U+2212 amount not numeric -1200')
  require(sim==('number',Decimal(-12)),'U+2212 SIM not numeric -12')
 else:
  require(minus and minus[0]=='text' and re.sub(r'\s+',' ',minus[1])=='−1 200 ₽','baseline must reproduce text U+2212 amount')
  require(sim and sim[0]=='text' and re.sub(r'\s+',' ',sim[1])=='−12 шт','baseline must reproduce text U+2212 SIM')
 # Excel SUM ignores text values passed as references; SIM units excluded.
 s=sum(x[1] for x in (minus,plus) if x[0]=='number')
 require(s==(800 if a.version=='candidate' else 2000),'numeric SUM semantics wrong')
 def readable(v):return [v[0],str(v[1])]
 print(json.dumps({'sheet':name,'headers_row':head,'ID':labels[0][1],'date':labels[1][1],'rub_negative':readable(minus),'rub_positive':readable(plus),'sim_control':readable(sim),'SUM_numeric_cells_semantics':str(s),'Excel_runtime_recalculation':False},ensure_ascii=False))
