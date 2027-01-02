// Pure helpers extracted from main.js
// A trip can call at multiple platforms of one station at the same minute.
export function boardRows(items) {
  const rows = new Map();
  for (const dep of items) {
    const time = dep.plannedWhen || dep.when;
    const key = JSON.stringify([dep.tripId, dep.stationId, time]);
    const endsHere = dep.endsHere || dep.direction?.trim() === 'Fahrt endet hier';
    const previous = rows.get(key);
    if (previous && (endsHere || previous.endsHere)) {
      // Keep the named platform call and carry over its companion's end notice.
      const call = previous.endsHere && !endsHere ? dep : previous;
      rows.set(key, {...call, uniqueId: key, endsHere: true, direction: call.stationName || call.direction});
      continue;
    }
    let uniqueId = key;
    for (let i = 1; rows.has(uniqueId); i++) uniqueId = key + '_' + i;
    rows.set(uniqueId, endsHere
      ? {...dep, uniqueId, endsHere: true, direction: dep.stationName || dep.direction}
      : {...dep, uniqueId});
  }
  return [...rows.values()];
}

export function cleanName(name) {
  if (!name) return "";
  return name.replace(/\s*\(Berlin\)\s*/gi, "").replace(/,\s*Berlin\s*/gi, "");
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

export function getBoundingBox(lat, lon, radiusKm) {
  const latDelta = radiusKm / 111;
  const lonDelta = radiusKm / (111 * Math.cos(lat * (Math.PI / 180)));
  return {
    north: lat + latDelta,
    south: lat - latDelta,
    east: lon + lonDelta,
    west: lon - lonDelta,
  };
}
