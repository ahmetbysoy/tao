"""D2.1 — Oda çıkarma aracı (tek seferlik geliştirici yardımcısı, üretime girmez).

`d2_room_probe.mjs` (TypeScript derleyici API'si) ile bir `{activeTab === "X" && (...)}`
bloğunun App.tsx kapsamındaki değişkenlerini tipleriyle listeler, sonra bloğu
`src/frontend/rooms/RoomX.tsx` dosyasına taşır ve App.tsx'te yerine `React.lazy`
oda çağrısını bırakır. Kalan eksik import'lar `tsc` çıktısından otomatik eklenir.

Kullanım:  python scripts/d2_extract_room.py   (build_room(...) çağrılarıyla)
"""
import json, re, subprocess, sys, os

APP='src/frontend/App.tsx'
LAZY='src/frontend/state/lazyPanels.tsx'

def app_lines():
    return open(APP,encoding='utf-8').read().splitlines(keepends=True)

def find_block(lines, tab):
    start = None
    for i,l in enumerate(lines):
        if l.strip() == '{activeTab === "' + tab + '" && (':
            start = i
            break
    if start is None:
        raise SystemExit(f'block {tab} not found')
    j = start + 1
    while lines[j].rstrip('\n') != '        )}':
        j += 1
        if j > len(lines) - 1:
            raise SystemExit(f'block {tab} end not found')
    return start, j   # content = start+1 .. j-1

def parse_app_imports():
    s=open(APP,encoding='utf-8').read()
    m={}
    for mod in re.finditer(r'import\s+(?:type\s+)?(?:\{\s*([^}]*)\s*\}|\*\s+as\s+(\w+)|(\w+))\s*(?:,\s*\{([^}]*)\})?\s*from\s*"([^"]+)"', s, re.S):
        names=mod.group(1) or ''
        default=mod.group(3)
        extra=mod.group(4) or ''
        path=mod.group(5)
        for nm in (names+','+extra).split(','):
            nm=nm.strip()
            if not nm: continue
            nm=nm.split(' as ')[-1].strip()
            m[nm]=path
        if default: m[default]=path
    return m

def probe(a,b):
    out=subprocess.run(['node','scripts/d2_room_probe.mjs',str(a),str(b)],capture_output=True,text=True)
    return json.loads(out.stdout)

EXTRA = {'ToastItem': './state/types', 'LiqStats': './state/types',
         'LiveEquityPoint': './state/types', 'PlayerSeatTotals': './state/types', 'PatronRank': './utils/patronCareer'}

def rebase(p):
    if p.startswith('./'): return '../'+p[2:]
    return p

def tsc():
    r=subprocess.run(['npx','tsc','--noEmit'],capture_output=True,text=True,cwd='.')
    return r.stdout+r.stderr

def build_room(tab, comp, label, extra_types_note=''):
    lines=app_lines()
    start,end=find_block(lines,tab)
    content=''.join(lines[start+1:end])
    first=[l for l in content.splitlines() if l.strip()][0]
    ind=len(first)-len(first.lstrip())
    body=''.join((l[ind-6:] if l.startswith(' '*(ind)) and ind>=6 else l) for l in content.splitlines(keepends=True))
    pr=probe(start+1, end+1)
    imports=parse_app_imports()
    fields=[]
    for k,v in sorted(pr.items()):
        if v['file']!=APP: continue
        if v['text'].startswith('import'): continue
        if k in imports: continue
        fields.append((k,v['type']))
    iface=''.join(f"  {n}: {t};\n" for n,t in fields)
    destr=',\n'.join(f"  {n}" for n,_ in fields)
    header=f'''import React from "react";

/**
 * D2.1 — {label}
 *
 * App.tsx'ten taşınan oda modülü. Davranış birebir aynı: yalnız JSX taşındı,
 * state/handler'lar App'te kalıyor ve prop olarak geçiyor (oda App'i import etmez).
 */
export interface {comp}Props {{
{iface}}}

export default function {comp}(props: {comp}Props) {{
  const {{
{destr}
  }} = props;

  return (
{body}  );
}}
'''
    path=f'src/frontend/rooms/{comp}.tsx'
    open(path,'w',encoding='utf-8').write(header)

    # replace block in App with lazy room
    props_jsx=''.join(f'              {n}={{{n}}}\n' for n,_ in fields)
    room_jsx=(f'        {{activeTab === "{tab}" && (\n'
              f'          <Suspense fallback={{<LazyPanelFallback label="{label} yükleniyor..." variant="market" />}}>\n'
              f'            <{comp}\n{props_jsx}            />\n'
              f'          </Suspense>\n'
              f'        )}}\n')
    cur=app_lines()
    new=cur[:start]+[room_jsx]+cur[end+1:]
    open(APP,'w',encoding='utf-8').write(''.join(new))

    # register lazy + import
    lp=open(LAZY,encoding='utf-8').read()
    if f'const {comp} =' not in lp:
        lp=lp.replace('export const LazyPanelFallback', f'export const {comp} = React.lazy(() => import("../rooms/{comp}"));\nexport const LazyPanelFallback',1)
        open(LAZY,'w',encoding='utf-8').write(lp)
    s=open(APP,encoding='utf-8').read()
    if f'  {comp},\n' not in s:
        s=s.replace('} from "./state/lazyPanels";', f'  {comp},\n}} from "./state/lazyPanels";',1)
        open(APP,'w',encoding='utf-8').write(s)
    print(f'[OK] {comp}: {len(fields)} props, block lines {start+1}-{end}')
    return path

def autofix_imports(paths, rounds=6):
    imports=parse_app_imports(); imports.update(EXTRA)
    for _ in range(rounds):
        out=tsc()
        missing=set(re.findall(r'Cannot find name \'(\w+)\'', out))
        added=0
        for p in paths:
            src=open(p,encoding='utf-8').read()
            add=[]
            for name in sorted(missing):
                if name in imports and not re.search(r'^import .*\b'+name+r'\b', src, re.M):
                    add.append((name, rebase(imports[name])))
            if not add: continue
            lines=src.splitlines(keepends=True)
            idx=max(i for i,l in enumerate(lines) if l.startswith('import ') or l.startswith('} from '))
            # insert after last import statement block
            j=idx
            while j+1<len(lines) and (lines[j+1].startswith('import ')or lines[j+1].startswith('  ')or lines[j+1].startswith('} from')):
                j+=1
            ins=''.join(f'import {{ {n} }} from "{m}";\n' for n,m in add)
            lines.insert(j+1, ins)
            open(p,'w',encoding='utf-8').write(''.join(lines))
            added+=len(add)
        if not added:
            return out
    return tsc()

if __name__=='__main__':
    pass
