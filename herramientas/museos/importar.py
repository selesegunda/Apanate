"""Convierte el KML oficial del CNIG en datos estáticos para Cloudflare Pages.
Uso: python herramientas/museos/importar.py /ruta/Museos_y_Colecciones.kml
"""
import sys, json, re, unicodedata, xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlparse
ROOT=Path(__file__).resolve().parents[2]
NS={'k':'http://www.opengis.net/kml/2.2'}
PROVINCES={'Alacant/Alicante':'Alicante','Castelló/Castellón':'Castellón','València/Valencia':'Valencia','Guipúzcoa':'Gipuzkoa','Vizcaya':'Bizkaia'}
def key(s):
    return re.sub(r'[^a-z0-9]+',' ',''.join(c for c in unicodedata.normalize('NFD',s.lower()) if not unicodedata.combining(c))).strip()
def event_key(row):
    return '|'.join(key(row.get(k,'')) for k in ('province','city','title'))
def safe_url(s):
    try:
        p=urlparse(s or '')
        return s if p.scheme in ('http','https') and p.netloc else ''
    except ValueError:return ''
def main(path):
    records={}
    keys=set()
    for node in ET.parse(path).findall('.//k:Placemark',NS):
        d={x.attrib['name']:x.text or '' for x in node.findall('.//k:SimpleData',NS)}
        rid=d['id']
        if rid in records:raise ValueError('ID duplicado: '+rid)
        if not all(d.get(k) for k in ('nombre','municipio','provincia')):raise ValueError('Ficha incompleta: '+rid)
        r={'registryId':rid,'title':d['nombre'].strip(),'city':d['municipio'].strip(),'province':PROVINCES.get(d['provincia'],d['provincia']),'kind':'museos','status':'pendiente','museumType':d.get('tipo','Museo'),'theme':d.get('tematica',''),'source':'Directorio de Museos y Colecciones de España · IGN/CNIG','note':'Tarifa y horario sin confirmar. Consulta la ficha oficial antes de ir.','registryUrl':safe_url(d.get('enlaces_directorio')),'website':safe_url(d.get('enlaces_web'))}
        r['url']=r['registryUrl'] or r['website'] or 'https://directoriomuseos.mcu.es/dirmuseos/mostrarBusquedaGeneral.do'
        records[rid]=r
        keys.add(event_key(r))
    if len(records)<1400 or len({r['province'] for r in records.values()})!=52:raise ValueError('El catálogo no parece nacional o está incompleto.')
    supplements=[]
    for o in json.loads((ROOT/'herramientas/museos/accesos-revisados.json').read_text()):
        o['kind']='museos'
        keys.add(event_key(o))
        if o.get('registryId') in records:
            r=records[o['registryId']]
            r.update({k:v for k,v in o.items() if k not in ('registryId','aliasTemporal','province','city')})
        else:
            supplements.append({k:v for k,v in o.items() if k!='aliasTemporal'})
    data={'source':'Directorio de Museos y Colecciones de España (Ministerio de Cultura), datos geográficos IGN/CNIG','sourceUrl':'https://centrodedescargas.cnig.es/CentroDescargas/museos','license':'CC BY 4.0','officialCount':len(records),'museums':sorted([*records.values(),*supplements],key=lambda r:(key(r['province']),key(r['city']),key(r['title'])))}
    (ROOT/'planes-gratis/museos-directorio.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
    api=ROOT/'functions/api/planes-gratis.js'
    s=api.read_text()
    block='// BEGIN MUSEOS PERMANENTES (generado)\nconst permanentMuseumKeys=new Set('+json.dumps(sorted(keys),ensure_ascii=False,separators=(',',':'))+');\n// END MUSEOS PERMANENTES'
    s,n=re.subn(r'// BEGIN MUSEOS PERMANENTES \(generado\).*?// END MUSEOS PERMANENTES',lambda m:block,s,flags=re.S)
    if n!=1:raise ValueError('Marcador del API no encontrado.')
    api.write_text(s)
    print(f'{len(records)} fichas nacionales; {len(supplements)} fichas locales adicionales; 52 provincias/ciudades autónomas.')
if __name__=='__main__':main(sys.argv[1])
