"""Build compressed schedule shards from the VBB GTFS archive (Python 3.11+)."""
import csv, json, zipfile, io, gzip, hashlib, datetime as dt, collections, sys
from pathlib import Path

src=Path(sys.argv[1] if len(sys.argv)>1 else 'data/gtfs.zip')
out=Path('assets')
out.mkdir(exist_ok=True)
archive=zipfile.ZipFile(src)
digest=hashlib.file_digest(src.open('rb'),'sha256').hexdigest()
def rows(name):
    with archive.open(name+'.txt') as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))
def save(name,obj):
    data=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
    (out/(name+'.bin')).write_bytes(gzip.compress(data,compresslevel=5,mtime=0))
def clock(s):
    h,m,s=map(int,s.split(':'))
    return 3600*h+60*m+s
def group(stop):
    return stop.split(':')[2]
products={'700':'bus','3':'bus','400':'subway','109':'suburban','900':'tram','100':'regional','106':'regional','2':'regional'}
routes={r['route_id']:[r['route_short_name'],products[r['route_type']]] for r in rows('routes') if r['route_type'] in products}
cal={r['service_id']:[r['start_date'],r['end_date'],''.join(r[k] for k in 'monday tuesday wednesday thursday friday saturday sunday'.split()),{}] for r in rows('calendar')}
for r in rows('calendar_dates'):
    cal.setdefault(r['service_id'],['','','0000000',{}])[3][r['date']]=int(r['exception_type'])
save('calendar',cal)
stops={r['stop_id']:[r['stop_name'],float(r['stop_lat']),float(r['stop_lon']),r['platform_code']] for r in rows('stops') if r['location_type'] in ('','0','1') and r['stop_lat']}
trips={r['trip_id']:[r['route_id'],r['service_id'],r['trip_headsign'],r['direction_id'],r['shape_id']] for r in rows('trips') if r['route_id'] in routes}
boards=collections.defaultdict(list)
details=collections.defaultdict(dict)
station_modes=collections.defaultdict(set)
shapeids=set()
# Keep complete trips crossing Berlin. Stream stop times through temporary buckets.
import tempfile
with tempfile.TemporaryDirectory() as tmp:
    files=[open(Path(tmp)/str(i),'w+',encoding='utf8',newline='') for i in range(128)]
    writers=[csv.writer(f) for f in files]
    for r in rows('stop_times'):
        tid=r['trip_id']
        if tid in trips and r['stop_id'] in stops:
            writers[int(tid)%128].writerow([tid,r['stop_id'],r['stop_sequence'],r['departure_time'],r['arrival_time'],r['pickup_type'],r['stop_headsign']])
    for i,f in enumerate(files):
        f.seek(0)
        batch=collections.defaultdict(list)
        for tid,s,seq,dep,arr,pick,head in csv.reader(f):
            batch[tid].append([int(seq),s,clock(dep or arr),clock(arr or dep),pick,head])
        f.close()
        detail={}
        for tid,items in batch.items():
            items.sort()
            route,service,dest,direction,shape=trips[tid]
            line,product=routes[route]
            active=False
            for seq,s,sec,arr,pick,head in items:
                if not s.startswith('de:11000:') or pick=='1':continue
                active=True
                sid=group(s)
                station_modes[sid].add(product)
                boards[sid].append([sec,service,tid,seq,s,route,head or dest,direction,stops[s][3]])
            if active:
                shapeids.add(shape)
                detail[tid]=[shape,[[seq,s,sec,arr,*stops[s][:3]] for seq,s,sec,arr,_,_ in items]]
        save('trip'+str(i),detail)
        if i%32==0:print('trip groups',i,flush=True)
sites=json.loads(Path('config/stations.json').read_text(encoding='utf-8-sig'))
assert sites.keys()<=boards.keys()
index={}
shards=collections.defaultdict(dict)
pilot={}
for sid,board in boards.items():
    board.sort()
    name,lat,lon,_=stops.get('de:11000:'+sid,stops[board[0][4]])
    index[sid]=[name,lat,lon,sorted(station_modes[sid])]
    shards[int(sid)%512][sid]=board
    if sid in sites:
        pilot[sid]=[row for row in board if routes[row[5]][0] in sites[sid]['lines']]
        assert set(routes[row[5]][0] for row in pilot[sid])==set(sites[sid]['lines'])
for k,v in shards.items():save('board'+str(k),v)
save('pilot',pilot)
save('stations',index)
save('routes',routes)
del boards,shards,trips
geom=collections.defaultdict(lambda:collections.defaultdict(list))
for r in rows('shapes'):
    s=r['shape_id']
    if s in shapeids:geom[int(s)%128][s].append([int(r['shape_pt_sequence']),round(float(r['shape_pt_lon']),5),round(float(r['shape_pt_lat']),5)])
for k,g in geom.items():
    save('shape'+str(k),{s:[p[1:] for p in sorted(points)] for s,points in g.items()})
(out/'version.json').write_text(json.dumps(dict(sha256=digest,stations=len(index),built=dt.datetime.now(dt.timezone.utc).isoformat())))
print(len(index),'Berlin stops',len(routes),'routes',digest)
