import json,re,collections
CONS=r'gift|chocolate|cake|candy|dessert|balloon|bridal|perfume|souvenir|greeting|wedding store|christmas|toy|baby|party store|cupcake|pie shop|boutique'
WCAT={'Wholesale florist','Wholesaler','Importer','Wholesale market','Import export company'}
IND=r'Ind\.|Industrial|Warehouse|warehouse|Shed|Ras Al Khor|Jebel Ali|Freezone|SAIF Zone|Al Ttay|Flower Center|Al Awir|Capitol Complex'
CHINA=r'Dragon Mart|International City|England Cluster|China Cluster|France Cluster|Greece Cluster|Warsan First'
OVR={'Vasees Flower Factory':('Possible Wholesaler','retail-led: 599 consumer reviews, open till 2am, delivery; has separate wholesale branch in Ras Al Khor'),
'Si Bonne LLC':('Not a buyer','gifts/nuts/baskets supplier'),'Yatai Flowers FZCO':('Not a buyer','artificial flowers/decor'),
'Flower Power Dubai':('Retail Shop','online/delivery florist (consumer)'),'Buy Any Flowers Dubai':('Retail Shop','online/delivery florist (consumer)'),
'Jory Flowers':('Retail Shop','neighbourhood flower shop (Mirdif)'),'Floral Story TR':('Wholesaler','directory + Google list it as wholesaler')}
def classify(x):
    for k,v in OVR.items():
        if (x.get('title') or '').startswith(k): return v
    name=x.get('title') or ''; cats=x.get('categories') or [x.get('categoryName') or '']; addr=x.get('address') or ''
    if re.search(r'black tulip|afribridge|floranow',name,re.I): return 'Competitor','sells farm-direct to florists'
    if re.search(r'dubai flower cent',name,re.I): return 'Not a buyer','airport cargo/logistics hub'
    if re.search(r'wholesale|import|b2b|distribut|supply',name,re.I): return 'Wholesaler','name says wholesale/import'
    if ({'Artificial plant supplier','Silk plant shop','Flooring store'} & set(cats)) and not ({'Florist','Wholesale florist'} & set(cats)): return 'Not a buyer','artificial flowers/decor'
    late=any(re.search(r'(1[01]|12)\s*PM\b|\bto\s*(1[0-2]|[1-5])\s*AM|24 hours|Open 24',h.get('hours') or '') for h in (x.get('openingHours') or []))
    wc=bool(WCAT & set(cats)); ind=bool(re.search(IND,addr)) and not re.search(r'Muwaileh',addr); ch=bool(re.search(CHINA,addr))
    online=bool(re.search(r'\.com|\.ae\b|online|same.day|roses dubai|800',name,re.I)) or ('Flower delivery' in cats and not wc)
    cons=late or bool(re.search(CONS,' '.join(cats),re.I)) or bool(re.search(r'flower shop|gifts?\b|boutique|studio|delivery|florist in|luxury',name,re.I))
    mall=bool(re.search(r'\bmall\b|centre|center|hotel|residence|tower|metro|souk|walk|hypermarket|cooperative',addr,re.I)) and not ind
    if wc and ind and not cons and not mall: return 'Wholesaler','wholesale category + industrial area'
    if online and not wc: return 'Retail Shop','online/delivery florist (consumer)'
    if wc and (ind or ch) and not mall: return 'Possible Wholesaler','wholesale category in trade area, but retail signs - verify'
    if wc: return 'Retail Shop','tags itself wholesale but sits in a residential/mall area'
    if (ind or ch) and not cons and not mall and not online: return 'Possible Wholesaler','warehouse/trade area, no retail signs - verify'
    return 'Retail Shop','consumer shop signals' if (cons or mall) else 'no wholesale evidence'

d=json.load(open('places.json'))
keep_cat={'Florist','Flower delivery','Flower market','Flower designer','Wholesale florist','Event planner','Wedding planner','Party store','Gift shop','Plant nursery','Wholesale plant nursery'}
seen=set();out=[]
def digits(p): return re.sub(r'\D','',p or '')
for x in d:
    cat=x.get('categoryName') or ''
    cats=' '.join(x.get('categories') or [])
    name=x.get('title') or ''
    if x.get('placeId') in seen: continue
    seen.add(x.get('placeId'))
    if cat not in keep_cat and 'lorist' not in cats and 'lower' not in cats: continue
    if cat in ('Plant nursery','Gift shop','Wholesale plant nursery') and not re.search(r'flower|florist|rose',name,re.I): continue
    if re.search(r'artificial',name,re.I): continue
    addr=x.get('address') or ''
    area='Sharjah' if 'Sharjah' in addr else 'Dubai' if 'Dubai' in addr else 'Ajman' if 'Ajman' in addr else 'Other'
    if area=='Other': continue
    ph=x.get('phoneUnformatted') or ''
    mob=ph.replace(' ','') if digits(ph).startswith('9715') else ''
    land=ph.replace(' ','') if ph and not mob else ''
    cl=classify(x)
    typ=cl[0]; why=cl[1]
    rc=x.get('reviewsCount') or 0
    notes=f"[{why}] {rc} reviews; {addr}"
    if land: notes=f"Landline {land} - get mobile. "+notes
    if x.get('permanentlyClosed') or x.get('temporarilyClosed'): continue
    out.append(dict(name=name,area=area,type=typ,mob=mob,web=x.get('website') or '',maps=x.get('url') or '',rating=x.get('totalScore'),rc=rc,notes=notes,key=digits(ph)[-9:] if ph else name.lower()))
# dedupe by phone
byk={}
for o in out:
    k=o['key']
    if k not in byk or o['rc']>byk[k]['rc']: byk[k]=o
out=list(byk.values())
order={'Wholesaler':0,'Possible Wholesaler':1,'Events':2,'Retail Shop':3,'Not a buyer':4,'Competitor':5}
out.sort(key=lambda o:(order[o['type']],o['mob']=='',-o['rc']))
json.dump(out,open('clean.json','w'))
print(len(out),collections.Counter(o['type'] for o in out),collections.Counter(o['area'] for o in out),sum(1 for o in out if o['mob']))
for o in out[:15]: print(o['type'],o['area'],o['name'],o['mob'],o['rc'])
