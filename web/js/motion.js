export const validPoint = p => p && Number.isFinite(p.latitude) && Math.abs(p.latitude)<=90 &&
    Number.isFinite(p.longitude) && Math.abs(p.longitude)<=180;

const distance = (a,b) => 111195*Math.hypot(b.latitude-a.latitude,
    (b.longitude-a.longitude)*Math.cos(a.latitude*Math.PI/180));

export function makeTrack(vehicle, now, previous) {
    const origin = vehicle.location;
    const points = [{...origin,t:0}];
    for (const f of vehicle.frames || []) {
        const last = points[points.length-1];
        if (!validPoint(f) || !Number.isFinite(f.t) || f.t<=last.t || f.t>60000) continue;
        // Reject discontinuities instead of animating across the city.
        if (distance(last,f)>10+0.065*(f.t-last.t)) break;
        points.push(f);
    }
    const start = vehicle.sampleTime ?? now;
    const track = {points,start,end:start+points[points.length-1].t};
    if (previous) {
        const current = sample(track,now);
        const gap = distance(previous,current);
        if (gap>0.5 && gap<120) {
            track.correction = {at:now, duration:Math.min(5000,1000+gap*50),
                lat:previous.latitude-current.latitude, lon:previous.longitude-current.longitude};
            track.end = Math.max(track.end,now+track.correction.duration);
        }
    }
    return track;
}

export function sample({points,start,correction},now) {
    const t = Math.max(0,now-start);
    let i = 1;
    while (i<points.length && points[i].t<=t) i++;
    const a = points[i-1], b = points[i];
    let latitude = a.latitude, longitude = a.longitude, bearing = null;
    if (b) {
        const ratio = (t-a.t)/(b.t-a.t);
        const dy = b.latitude-a.latitude, dx = b.longitude-a.longitude;
        latitude += ratio*dy;
        longitude += ratio*dx;
        if (distance(a,b)>1) bearing = Math.atan2(dx*Math.cos(latitude*Math.PI/180),dy)*180/Math.PI;
    }
    if (correction) {
        const u = Math.min(1,Math.max(0,(now-correction.at)/correction.duration));
        const weight = 1-u*u*(3-2*u);
        latitude += correction.lat*weight;
        longitude += correction.lon*weight;
    }
    return {latitude,longitude,bearing};
}

export function routePoints(trip) {
    const coords = [];
    function collect(g) {
        if (!g) return;
        if (g.type==='FeatureCollection') g.features.forEach(collect);
        if (g.type==='Feature') collect(g.geometry);
        if (g.type==='Point') coords.push(g.coordinates);
        if (g.type==='LineString') coords.push(...g.coordinates);
        if (g.type==='MultiLineString') g.coordinates.forEach(line=>coords.push(...line));
    }
    collect(trip.polyline);
    const line = coords.filter(c=>c && Number.isFinite(c[0]) && Number.isFinite(c[1])).map(([x,y])=>[y,x]);
    return line.length>1 ? line : (trip.stopovers||[]).map(s=>s?.stop?.location)
        .filter(validPoint).map(p=>[p.latitude,p.longitude]);
}

// Local metric approximation around Berlin. The fractional index splits
// the line at the projected position rather than at the nearest vertex.
export function projectRoute(line, lat, lng, first=0, last=line.length-1) {
    let best = null;
    const scale = 111195*Math.cos(lat*Math.PI/180);
    for (let i=Math.max(0,Math.floor(first));i<Math.min(line.length-1,Math.ceil(last));i++) {
        const [y,x] = line[i], [ny,nx] = line[i+1];
        const dx = (nx-x)*scale, dy = (ny-y)*111195;
        const px = (lng-x)*scale, py = (lat-y)*111195;
        const ratio = Math.max(0, first-i, Math.min(1,last-i,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
        const meters = Math.hypot(px-ratio*dx,py-ratio*dy);
        if (!best || meters<best.meters) {
            best = {index:i+ratio, meters, point:[y+(ny-y)*ratio,x+(nx-x)*ratio]};
        }
    }
    return best;
}
