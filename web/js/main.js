import { favoriteLayer } from './favoriteMap.js';
import { favoriteController } from './favorites.js';
import { withPredictions, formatStopTime, boardTime } from './stopTimes.js';
import { validPoint, makeTrack, sample, routePoints, projectRoute } from './motion.js';
import { translations, API_ENDPOINTS, PRODUCT_COLORS, DARK_TILES, LIGHT_TILES } from './constants.js';
import { boardRows, cleanName, escapeHtml, getBoundingBox } from './utils.js';
import { createUiHandlers } from './ui.js';
import { createStationHandlers } from './stations.js';
import { shouldShowHistory, formatHistory, effective } from './poststadionHistory.mjs';

// --- iOS 12 / iPhone 6 Polyfill Check ---
    if (typeof ResizeObserver === 'undefined') {
        window.ResizeObserver = class ResizeObserver {
            observe() {}
            unobserve() {}
            disconnect() {}
        };
    }

    // Debug-friendly fatal error overlay (helps diagnose blank screen in production)
    const showFatal = (err) => {
        try {
            const msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err);
            const el = document.createElement('div');
            el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#111;color:#fff;padding:16px;overflow:auto;font-family:monospace;font-size:12px;';
            el.innerHTML = '<b>App error</b><pre style="white-space:pre-wrap;">' + msg.replace(/</g,'&lt;') + '</pre>';
            document.body.appendChild(el);
        } catch (_) {}
    };

    window.addEventListener('error', (e) => showFatal(e.error || e.message));
    window.addEventListener('unhandledrejection', (e) => showFatal(e.reason || e));

    const { createApp, ref, onMounted, computed, watch, onUnmounted, nextTick } = Vue;

    createApp({
      setup() {
                // ==============================
        // State
        // ==============================

        const berlinClock = () => new Date().toLocaleTimeString('de-DE',{timeZone:'Europe/Berlin'});
        const currentTime = ref(berlinClock());
        const now = ref(new Date());

        const currentLang = ref('de');
        const t = computed(() => translations[currentLang.value]);

        const toggleLang = () => {
            currentLang.value = currentLang.value === 'de' ? 'en' : 'de';
        };

        const mainSearchQuery = ref(""); // New variable for Main Search Bar
        const searchQuery = ref("");
        const searchResults = ref([]);

        const station1 = ref(null);
        const station2 = ref(null);
        const s1Query = ref("");
        const s2Query = ref("");
        const s1Results = ref([]);
        const s2Results = ref([]);

        const s1AbortController = ref(null);
        const s2AbortController = ref(null);

        const showMap = ref(true);
        const networkError = ref(false);
        const offline = ref(!navigator.onLine);
        const updateConnection = () => { offline.value = !navigator.onLine; };

        // Mobile: allow hiding the top time bar to maximize dashboard space
        const isTimebarHidden = ref(false); // default: time bar visible
        const toggleTimebar = () => { isTimebarHidden.value = !isTimebarHidden.value; };

        // Touch Gesture Variables
        const isDragging = ref(false);
        const dragStartY = ref(0);
        const dragStartHeight = ref(0);
        const sidebarRef = ref(null);

        // Pull To Refresh Variables
        const infoSectionRef = ref(null);
        const pullStartY = ref(0);
        const pullDistance = ref(0);
        const isRefreshing = ref(false);
        const pullThreshold = 70; // px


        // ==============================
        // API (BVG) + Network
        // ==============================


        // --- API Failover Logic REMOVED (Only BVG) ---
        const apiEndpoints = API_ENDPOINTS;
        const currentApiIndex = ref(0);
        const apiBase = computed(() => apiEndpoints[currentApiIndex.value].url);
        const currentApiName = computed(() => apiEndpoints[currentApiIndex.value].name);

        axios.interceptors.response.use(
            response => {
                if (response.config.optionalHistory) return response;
                if (networkError.value) networkError.value = false;
                return response;
            },
            error => {
                if (error.config && error.config.optionalHistory) return Promise.reject(error);
                if (error.message === 'Network Error' || error.code === 'ERR_NETWORK' || (error.response && error.response.status >= 500)) {
                    networkError.value = true;
                }
                return Promise.reject(error);
            }
        );


        // ==============================
        // Derived / Computed
        // ==============================

        const watchedStations = computed(() => {
            const list = [];
            if (station1.value) list.push(station1.value);
            if (station2.value) list.push(station2.value);
            return list;
        });


        // ==============================
        // Watchers
        // ==============================

        // Combined watcher for Main Search Display vs Individual Settings Inputs
        watch([station1, station2], ([s1, s2]) => {
            if (s1 && s2) {
                // Main displays combined
                mainSearchQuery.value = `${cleanName(s1.name)} + ${cleanName(s2.name)}`;
                // Inner inputs stay individual
                s1Query.value = cleanName(s1.name);
                s2Query.value = cleanName(s2.name);
            } else if (s1) {
                // Main displays single
                mainSearchQuery.value = cleanName(s1.name);
                s1Query.value = cleanName(s1.name);
            } else {
                mainSearchQuery.value = "";
                s1Query.value = "";
            }
        });

        const starredStations = ref([]);
        const favoriteUI = ref({available:false, pending:false, error:false});
        const favorites = favoriteController(starredStations, favoriteUI);
        let pins;
        function syncPins(){ pins?.sync(starredStations.value, stationMarkers); }
        watch(starredStations, syncPins, {deep:true});
        const isShowingFavorites = ref(false);

        // Dashboard (no station selected) tabs
        const pilotStops = ref([]);
        const favoriteRows = computed(() => {
          const info=new Map(pilotStops.value.map(s=>[s.id,s]));
          return starredStations.value.map(s=>info.get(s.id)||s);
        });
        const dashboardStopsTab = ref('favorites'); // 'nearby' | 'favorites'


        const currentTheme = ref('dark');
        const isDarkMode = computed(() => currentTheme.value === 'dark' || currentTheme.value === 'led');
        const isLedMode = computed(() => currentTheme.value === 'led');
        const isLargeFont = ref(false);

        const toggleFontSize = () => {
            isLargeFont.value = !isLargeFont.value;
        };

        const showSettings = ref(false);

        const departuresRaw = ref([]);

        const excludedLines = ref(new Set());
        const quickFilter = ref(null);
        const toggleQuickFilter = ({ line, direction }) => {
          quickFilter.value = quickFilter.value ? null : {
            product: vehicleType(line.product), name: line.name, direction: cleanName(direction).trim()
          };
        };

        // Terminal filter (only enabled when the line list is small)
        // Structure: { [lineName]: { [terminalName]: true } } where true means excluded
        const terminalExclusions = ref({});

        const loading = ref(false);
        const vehicleTypes = ['suburban', 'subway', 'tram', 'bus', 'regional', 'ferry'];
        const activeFilters = ref([...vehicleTypes]);
        const vehicleType = product => product === 'regionalExp' ? 'regional' : product;
        const isTypeActive = product => activeFilters.value.includes(vehicleType(product));
        const duration = ref(30);
        const departuresIsStale = ref(false);
        const departuresErrorType = ref(null);

        const expandedTripId = ref(null);
        const currentTripStopovers = ref([]);
        const isTripLoading = ref(false);
        const stopoverLimit = ref(5);

        const isRadarActive = ref(false);
        const radarError = ref(false);

        const infoState = ref(2); // UPDATED: Default to Full (2)



        let map, baseLayer;
        let routeLayer; // Layer for drawing vehicle routes
        let stationMarkers = [];
        const vehiclesById = new Map();
        let radarSnapshot = [];
        let expandedDeparture = null;
        const detailZoom = 14;
        const radarVisible = () => showMap.value && watchedStations.value.length > 0 && map?.getZoom() >= detailZoom;
        let animationId, zooming = false;
        let routeVersion = 0;
        const selectedVehicle = ref(null);
        const following = ref(false);
        let activeRoute = null;
        let lastProgressUpdate = 0;
        watch(departuresRaw, styleVehicles);
        const tripCache = new Map();
        let radarInterval;
        let radarFailureCount = 0;
        let clockTimer = null;

        let autoRefreshTimer = null;
        let departuresFailureCount = 0;
        let currentDeparturesCacheKey = '';
        const getRefreshDelay = () => {
          if (departuresFailureCount >= 3) return 120000;
          if (departuresFailureCount >= 1) return 60000;
          return 30000;
        };
        const startDeparturesLoop = () => {
          if (autoRefreshTimer) clearTimeout(autoRefreshTimer);
          if (watchedStations.value.length === 0) return;
          autoRefreshTimer = setTimeout(async () => {
            await fetchDepartures(true);
            startDeparturesLoop();
          }, getRefreshDelay());
        };

        watch(watchedStations, () => {
          quickFilter.value = null;
          startDeparturesLoop();
          stopRadar();
          syncRadar();
        }, { deep: true });


        let searchTimeout;
        const searchAbortController = ref(null);
        let radarAbortController = null;

        const productColors = PRODUCT_COLORS;

        const createBaseLayer = (styleUrl) => {
          if (L.maplibreGL) {
            return L.maplibreGL({
              style: styleUrl,
              attribution: 'OpenFreeMap &copy; OpenMapTiles Data from OpenStreetMap'
            });
          }
          return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
          });
        };

        const updateBaseLayer = () => {
          if (!map) return;
          if (baseLayer) map.removeLayer(baseLayer);
          baseLayer = createBaseLayer(isDarkMode.value ? DARK_TILES : LIGHT_TILES).addTo(map);
        };

        const setTheme = (theme) => {
            currentTheme.value = theme;
        };

        const infoStateClass = computed(() => {
            if (infoState.value === 2) return 'state-full mobile-full';
            if (infoState.value === 1) return 'state-half mobile-half';
            return 'state-collapsed mobile-collapsed';
        });

        const sidebarMobileClass = computed(() => {
            if (infoState.value === 2) return 'mobile-full';
            if (infoState.value === 1) return 'mobile-half';
            return 'mobile-collapsed';
        });

        // Arrow indicates the *next* toggle direction for the panel
        const toggleIcon = computed(() => {
            // full -> collapse (up), collapsed/half -> expand (down)
            if (infoState.value === 2) return 'fa-chevron-up';
            return 'fa-chevron-down';
        });


        // ==============================
        // UI: Drag + Pull-to-refresh
        // ==============================
        // --- Pull To Refresh Logic ---

        watch(isDarkMode, (newVal) => {
          if (newVal) {
             document.body.classList.remove('light-mode');
          } else {
             document.body.classList.add('light-mode');
          }
          updateBaseLayer();
        });

        watch(infoState, () => {
             setTimeout(() => {
                 if(map) map.invalidateSize();
             }, 350);
        });


        // ==============================
        // Lifecycle
        // ==============================

        onMounted(() => {
          window.addEventListener('offline', updateConnection);
          window.addEventListener('online', updateConnection);
          axios.get('/api/pilot').then(({data})=>{
            pilotStops.value=data;
            favorites.seed(data);
            const requested=new URLSearchParams(location.search).get('station');
            const selected=data.find(s=>s.id===requested);
            if(selected)selectStation(selected);
          }).catch(()=>{ /* Cached favorites remain available. */ });
          if (!document.getElementById("map")) return;
          map = L.map("map", { zoomControl: false }).setView([52.5200, 13.4050], 13);

          updateBaseLayer();

          // Create panes for layering
          // Lines go in custom pane
          map.createPane('customRouteLinePane');
          map.getPane('customRouteLinePane').style.zIndex = 450;

          // Stops go in higher pane
          map.createPane('customRouteStopsPane');
          map.getPane('customRouteStopsPane').style.zIndex = 500;
          updateStopVisibility();

          routeLayer = L.layerGroup().addTo(map);

          // Clear route when clicking on map background
          map.on('click', clearRoute);
          map.on('dragstart', () => { following.value = false; });
          map.on('moveend resize', layoutLabels);
          map.on('zoomstart', () => { zooming = true; });
          map.on('zoomend', () => {
              zooming = false;
              // Let any pending station change clear the previous snapshot first.
              nextTick(syncRadar);
              updateStopVisibility();
              styleVehicles();
              for (const state of vehiclesById.values()) {
                  state.dirty = true;
                  state.finished = false;
              }
              animateVehicles();
          });

          const resizeObserver = new ResizeObserver(() => {
             if(map) map.invalidateSize();
          });
          resizeObserver.observe(document.getElementById('app'));

          clockTimer = setInterval(() => { now.value = new Date(); currentTime.value = berlinClock(); }, 1000);

          pins = favoriteLayer(map, station => {
            selectStation(station);
            // The mobile sheet overlays the map. Leave room for the stop label.
            const marker = stationMarkers.find(m=>m.favoriteStation.id===station.id);
            if (!marker || window.innerWidth>=768) return;
            const version=routeVersion;
            setTimeout(()=>{
              if (!map.hasLayer(marker) || infoState.value!==1 || routeVersion!==version || !sidebarRef.value) return;
              const inset=sidebarRef.value.getBoundingClientRect().bottom - map.getContainer().getBoundingClientRect().top;
              if (map.getSize().y > inset+100) map.panInside(marker.getLatLng(), {
                paddingTopLeft:[16,Math.ceil(inset)+80],paddingBottomRight:[16,16],animate:false
              });
            },380);
          }, async id => {
            const res = await axios.get('/api/locations',{params:{query:id}});
            return res.data.find(s=>s.id===id)?.location;
          });
          favorites.start();
        });

        onUnmounted(() => {
          pins?.destroy();
          favorites.destroy();
          window.removeEventListener('offline', updateConnection);
          window.removeEventListener('online', updateConnection);
          stopRadar();
          if (autoRefreshTimer) clearTimeout(autoRefreshTimer);
          if (clockTimer) clearInterval(clockTimer);
        });

        // ==============================
        // Stations: search + favorites
        // ==============================



        const updateMapForStations = () => {
            expandedTripId.value = null;
            clearRoute();
            if (!map) return;
            stationMarkers.forEach(m => map.removeLayer(m));
            stationMarkers = [];

            if (watchedStations.value.length === 0) {syncPins();return;}

            const bounds = L.latLngBounds();

            watchedStations.value.forEach(station => {
                if (station.location) {
                    const lat = station.location.latitude;
                    const lon = station.location.longitude;
                    bounds.extend([lat, lon]);

                    const stationIcon = L.divIcon({
                        className: 'station-pos-marker',
                        iconSize: [15, 15],
                        iconAnchor: [7.5, 7.5],
                        popupAnchor: [0, -10]
                    });

                    const marker = L.marker([lat, lon], { icon: stationIcon })
                        .addTo(map)
                        .bindTooltip(`<div>${escapeHtml(cleanName(station.name))}</div>`, {
                            permanent: true, direction: 'top', offset: [0, -22], className: 'station-tooltip'
                        });

                    marker.favoriteStation = station;
                    marker.originalIcon = stationIcon;
                    stationMarkers.push(marker);
                }
            });

            syncPins();
            if (watchedStations.value.length === 1) {
                 const s = watchedStations.value[0];
                 if(s.location) map.setView([s.location.latitude, s.location.longitude], detailZoom);
            } else {
                 map.fitBounds(bounds, { padding: [50, 50] });
            }

        };

        function clearRoute() {
            routeVersion++;
            activeRoute = null;
            following.value = false;
            selectedVehicle.value = null;
            map?.closePopup();
            styleVehicles();
            routeLayer?.clearLayers();
            return routeVersion;
        }

        function loadTrip(id, radar) {
            const url = apiBase.value + (radar ? '/radar-trip/' : '/trips/') + encodeURIComponent(id);
            const cached = tripCache.get(url);
            if (cached && cached.until > Date.now()) return cached.promise;
            const entry = {until: Date.now() + (radar ? 60000 : 300000)};
            entry.promise = axios.get(url, {params:{polyline:true, stopovers:true}})
                .then(res => res.data.trip)
                .catch(error => {
                    if (tripCache.get(url) === entry) tripCache.delete(url);
                    throw error;
                });
            if (tripCache.size >= 32) tripCache.delete(tripCache.keys().next().value);
            tripCache.set(url, entry);
            return entry.promise;
        }

        const toggleTrip = async (dep) => {
            const version = clearRoute();
            const id = dep.tripId;
            expandedDeparture = dep;
            expandedTripId.value = expandedTripId.value === id ? null : id;
            currentTripStopovers.value = [];
            stopoverLimit.value = 5;
            isTripLoading.value = false;
            if (!expandedTripId.value || dep.cancelled) return;
            isTripLoading.value = true;
            try {
                const trip = await loadTrip(id, false);
                if (expandedTripId.value !== id) return;
                currentTripStopovers.value = (trip.stopovers || []).filter(s => s?.stop?.id);
                const product = dep.line.product.replace(/^regionalExp$/, 'regional').replace(/^national(Express)?$/, 'express');
                drawRoute(trip, productColors[product] || productColors.default, version);
            } catch (e) { console.warn('Trip unavailable', e); }
            finally { if (expandedTripId.value === id) isTripLoading.value = false; }
        };

        async function selectVehicle(id, color) {
            const version = clearRoute();
            selectedVehicle.value = id;
            styleVehicles();
            const state = vehiclesById.get(id);
            const elapsed = performance.now() - state.track.start;
            const preview = state.track.points.filter(p => p.t > elapsed)
                .map(p => [p.latitude, p.longitude]);
            if (preview.length) {
                L.polyline([state.marker.getLatLng(), ...preview], {
                    color, weight: 4, dashArray: '5 6', interactive: false,
                    pane: 'customRouteLinePane'
                }).addTo(routeLayer);
            }
            try {
                drawRoute(await loadTrip(id, true), color, version);
            } catch (e) {
                if (version === routeVersion) routeLayer.clearLayers();
                console.warn('Route unavailable', e);
            }
        }

        function drawRoute(trip, color, version) {
            if (!showMap.value || !routeLayer || version !== routeVersion) return;
            routeLayer.clearLayers();
            const lineCoords = routePoints(trip);
            const lineStyle = {pane:'customRouteLinePane', className:'route-line', interactive:false, lineCap:'round', lineJoin:'round'};
            const route = activeRoute = {line:lineCoords, stops:[], next:null};
            if (lineCoords.length > 1) {
                L.polyline(lineCoords, {...lineStyle, color:isDarkMode.value?'#fff':'#333', opacity:.45, weight:7}).addTo(routeLayer);
                if (selectedVehicle.value) {
                    L.polyline(lineCoords, {...lineStyle, color, weight:4, opacity:.4}).addTo(routeLayer);
                }
                route.ahead = L.polyline(lineCoords, {...lineStyle, color, weight:5, opacity:1}).addTo(routeLayer);
            }
            let start = 0;
            for (const stop of trip.stopovers || []) {
                const loc = stop?.stop?.location;
                if (!validPoint(loc)) continue;
                const {latitude:lat, longitude:lng} = loc;
                const node = L.circleMarker([lat,lng], {
                    radius:4, color, fillColor:'#fff', fillOpacity:1, weight:2, pane:'customRouteStopsPane', className:'route-stop-dot'
                }).addTo(routeLayer);
                const name = cleanName(stop.stop.name);
                node.bindTooltip(escapeHtml(name), {
                    permanent:true, direction:'auto', className:'route-stop-label',
                    offset:[6,0], pane:'customRouteStopsPane'
                });
                const projection = projectRoute(lineCoords,lat,lng,start);
                if (projection) start = projection.index;
                route.stops.push({node, index:start, watched:isWatchedStop(stop.stop.id), name,
                    until:Date.parse(stop.departure || stop.arrival || getStopPlannedTime(stop))});
            }
            updateProgress();
            layoutLabels();
        }

        function styleVehicles() {
            if (!map) return;
            const lines = new Set(departuresRaw.value.map(d => d.line?.name));
            for (const s of watchedStations.value) for (const name of s.lines || []) lines.add(name);
            const zoom = map.getZoom();
            for (const [id,state] of vehiclesById) {
                const el = state.marker.getElement();
                const selected = id === selectedVehicle.value;
                el.classList.toggle('numbered', lines.has(state.label) || zoom >= 16);
                el.classList.toggle('nearby', zoom >= 15);
                el.classList.toggle('selected', selected);
                el.classList.toggle('muted', !!selectedVehicle.value && !selected);
            }
        }

        function toggleFollow() {
            following.value = !following.value;
            const state = vehiclesById.get(selectedVehicle.value);
            if (following.value && state) map.panTo(state.marker.getLatLng());
        }

        function updateProgress() {
            const state = vehiclesById.get(selectedVehicle.value);
            if (!state) return;
            const pos = state.marker.getLatLng();
            if (following.value && !zooming && map.latLngToContainerPoint(pos).distanceTo(map.getSize().divideBy(2))>12) {
                map.panTo(pos, {animate:true, duration:.35});
            }
            const route = activeRoute;
            if (!route?.ahead) return;
            // Use the stop times to distinguish overlapping inbound and outbound sections.
            const now = Date.now();
            const n = route.stops.findIndex(s => s.until >= now);
            let hit = n>0 ? projectRoute(route.line,pos.lat,pos.lng,route.stops[n-1].index,route.stops[n].index) : null;
            if (!hit || hit.meters>45) hit = projectRoute(route.line,pos.lat,pos.lng);
            if (!hit || hit.meters>120) {
                route.ahead.setLatLngs(route.line);
                hit = null;
            } else {
                route.ahead.setLatLngs([hit.point,...route.line.slice(Math.floor(hit.index)+1)]);
            }
            const next = hit && route.stops.find(s => s.index>hit.index+0.001);
            if (route.next === next) return;
            if (route.next) {
                route.next.node.setRadius(4);
                route.next.node.getElement()?.classList.remove('next-stop');
            }
            route.next = next;
            if (next) {
                next.node.setRadius(6);
                next.node.getElement()?.classList.add('next-stop');
            }
            layoutLabels();
        }

        function updateStopVisibility() {
            const pane = map.getPane('customRouteStopsPane');
            const visible = map.getZoom() >= detailZoom;
            pane.style.display = visible ? '' : 'none';
            if (visible && activeRoute) {
                for (const {node} of activeRoute.stops) node.getTooltip().update();
                layoutLabels();
            }
        }

        function layoutLabels() {
            if (!activeRoute || zooming || map.getZoom() < detailZoom) return;
            const view = map.getContainer().getBoundingClientRect();
            const zoom = map.getZoom();
            const occupied = Array.from(map.getContainer().querySelectorAll('.station-tooltip,.vehicle-popup,.vehicle-icon.selected,.vehicle-icon.numbered:not(.muted)'),
                el => el.getBoundingClientRect());
            const dots = Array.from(map.getContainer().querySelectorAll('.vehicle-icon:not(.numbered):not(.muted) .vehicle-marker'),
                el => el.getBoundingClientRect());
            const {stops,next} = activeRoute;
            const labels = stops.map((s,i) => {
                const el = s.node.getTooltip().getElement();
                return {s,el,box:el.getBoundingClientRect(),priority:s===next?3:i===0||i===stops.length-1?2:1};
            }).sort((a,b)=>b.priority-a.priority);
            const gap = zoom>=16 ? 4 : 14;
            for (const {s,el,box:b} of labels) {
                const visible = (!s.watched || s===next) &&
                    b.left>view.left && b.right<view.right && b.top>view.top && b.bottom<view.bottom &&
                    !occupied.some(r => b.left<r.right+gap && b.right>r.left-gap && b.top<r.bottom+gap && b.bottom>r.top-gap) &&
                    !dots.some(r => b.left<r.right+3 && b.right>r.left-3 && b.top<r.bottom+3 && b.bottom>r.top-3);
                el.style.visibility = visible ? 'visible' : 'hidden';
                if (visible) occupied.push(b);
            }
        }

        const getStopPlannedTime = (stop) => {
          return stop.plannedArrival || stop.plannedDeparture || stop.arrival || stop.departure || null;
        };

        const formatPlannedWithDelay = stop => formatStopTime(stop, formatAbsTime);
        const selectedDeparture = computed(() => departuresRaw.value.find(d =>
          d.tripId === expandedTripId.value && !d.cancelled && d.liveTrip));
        const tripPredictions = ref(null);
        watch(selectedDeparture, async (dep, previous, onCleanup) => {
          if (!dep || dep.tripId !== previous?.tripId) tripPredictions.value = null;
          if (!dep) return;
          let active = true;
          onCleanup(() => { active = false; });
          try {
            const res = await axios.get(apiBase.value + '/stop-times', {
              params: { provider: dep.liveTrip.provider, id: dep.liveTrip.id }
            });
            if (active && res.data?.stops) tripPredictions.value = res.data;
          } catch { /* The GTFS schedule remains visible. */ }
        });

        const isWatchedStop = (stopId) => {
          return !!(
            (station1.value && station1.value.id === stopId) ||
            (station2.value && station2.value.id === stopId)
          );
        };

        const stopoverDisplayStops = computed(() => {
          const list = withPredictions(currentTripStopovers.value, tripPredictions.value,
            selectedDeparture.value, Math.floor(now.value.getTime()/1000));
          if (list.length === 0) return [];

          // find last passed stop (by realtime or planned)
          const nowTs = now.value.getTime();
          let lastPassed = -1;
          for (let i = 0; i < list.length; i++) {
            const st = list[i];
            const t = st.departure || st.arrival || st.plannedDeparture || st.plannedArrival;
            if (!t) continue;
            if (new Date(t).getTime() <= nowTs) lastPassed = i;
          }

          const startIdx = Math.max(0, lastPassed);
          const sliced = list.slice(startIdx);

          // Blink the next stop node (vehicle is heading towards it)
          const blinkIdx = Math.min(1, Math.max(0, sliced.length - 1));

          return sliced.slice(0, stopoverLimit.value).map((s, idx) => ({
            stop: s,
            idx,
            isBlink: idx === blinkIdx,
            isWatched: isWatchedStop(s.stop.id),
            isFuture: idx > 0,
          }));
        });


        // ==============================
        // Data fetch: Departures + Radar
        // ==============================

        const departuresError = ref(false);

        const departureCacheKey = () => {
          const stationIds = watchedStations.value.map(station => station.id).filter(Boolean).join('_');
          return `bvg_departures_cache_${stationIds}_${duration.value}`;
        };

        const classifyFetchError = (error) => {
          const status = error && error.response && error.response.status;
          if (status === 429) return 'rateLimited';
          if (status === 404 || status === 400) return 'invalidStation';
          if (status >= 500 || error.code === 'ERR_NETWORK' || error.message === 'Network Error') return 'upstreamError';
          return 'noSignal';
        };

        const setDeparturesFromCache = () => {
          try {
            const cached = localStorage.getItem(departureCacheKey());
            if (!cached) return false;
            const parsed = JSON.parse(cached);
            if (!parsed || !Array.isArray(parsed.departures)) return false;
            departuresRaw.value = boardRows(parsed.departures.map(({ prediction, poststadionHistory, ...dep }) => dep));
            departuresIsStale.value = true;
            return true;
          } catch (e) {
            console.warn('Failed to read cached departures', e);
            return false;
          }
        };

        const saveDeparturesCache = (items, fetchedAt) => {
          try {
            localStorage.setItem(departureCacheKey(), JSON.stringify({
              fetchedAt: fetchedAt.toISOString(),
              departures: items,
            }));
          } catch (e) {
            console.warn('Failed to save cached departures', e);
          }
        };

        const departureErrorText = computed(() => {
          if (!departuresError.value) return '';
          return t.value[departuresErrorType.value] || t.value.noSignal;
        });

        let departuresRequestSequence = 0;

        const fetchDepartures = async (silent = false) => {
          const sequence = ++departuresRequestSequence;
          const stations = watchedStations.value.slice();
          if (watchedStations.value.length === 0) {
              departuresRaw.value = [];
              departuresIsStale.value = false;
              departuresError.value = false;
              currentDeparturesCacheKey = '';
              loading.value = false;
              return;
          }

          const cacheKey = departureCacheKey();
          const stationSetChanged = cacheKey !== currentDeparturesCacheKey;

          if (!silent) {
              loading.value = true;
              departuresError.value = false;
              departuresErrorType.value = null;
              if (stationSetChanged) {
                departuresRaw.value = [];
                departuresIsStale.value = false;
              }
              if (departuresRaw.value.length === 0) setDeparturesFromCache();
          }

          try {
            const responses = await Promise.all(stations.map(station =>
                axios.get(`${apiBase.value}/stops/${station.id}/departures`, {
                    params: { duration: duration.value, results: 50 }
                })
            ));

            if (sequence !== departuresRequestSequence || cacheKey !== departureCacheKey()) return;
            const results = responses.map((res, idx) => {
              const station = stations[idx];
              const deps = res.data.departures || [];
              return deps.map(d => ({...d, stationName: station.name, stationId: String(station.id)}));
            });
            const allDeps = boardRows(results.flat());
            const staleFromProxy = responses.some(res => String(res.headers['x-proxy-cache'] || '').toUpperCase() === 'STALE');
            const fetchedHeader = responses.map(res => res.headers['x-proxy-fetched-at']).filter(Boolean).sort()[0];
            const fetchedAt = fetchedHeader ? new Date(fetchedHeader) : new Date();
            departuresRaw.value = allDeps;
            departuresIsStale.value = staleFromProxy;
            departuresError.value = false;
            departuresErrorType.value = null;
            departuresFailureCount = 0;
            currentDeparturesCacheKey = cacheKey;
            saveDeparturesCache(allDeps, isNaN(fetchedAt.getTime()) ? new Date() : fetchedAt);

          } catch (e) {
              if (sequence !== departuresRequestSequence || cacheKey !== departureCacheKey()) return;
              console.error(e);
              departuresFailureCount += 1;
              departuresError.value = true;
              departuresErrorType.value = classifyFetchError(e);
              currentDeparturesCacheKey = cacheKey;
              if (departuresRaw.value.length === 0) setDeparturesFromCache();
          } finally {
              if (sequence === departuresRequestSequence) loading.value = false;
          }
        };

        const ui = createUiHandlers({
          computed,
          nextTick,
          windowObj: window,
          sidebarRef,
          infoSectionRef,
          infoState,
          isDragging,
          dragStartY,
          dragStartHeight,
          pullStartY,
          pullDistance,
          isRefreshing,
          pullThreshold,
          fetchDepartures,
          mapGet: () => map,
        });

        const pullOpacity = ui.pullOpacity;
        const pullTranslate = ui.pullTranslate;
        const toggleInfoState = ui.toggleInfoState;
        const onDragStart = ui.onDragStart;
        const onDragMove = ui.onDragMove;
        const onDragEnd = ui.onDragEnd;
        const onPullStart = ui.onPullStart;
        const onPullMove = ui.onPullMove;
        const onPullEnd = ui.onPullEnd;
        const zoomIn = ui.zoomIn;
        const zoomOut = ui.zoomOut;

        const toggleMap = () => ui.toggleMap(showMap);


        // Stations: search + favorites (wired after dependencies exist)
        const stations = createStationHandlers({
          ref,
          computed,
          watch,
          axios,
          apiBase,
          mainSearchQuery,
          s1Query,
          s2Query,
          s1Results,
          s2Results,
          s1AbortController,
          s2AbortController,
          station1,
          station2,
          starredStations,
          isShowingFavorites,
          updateMapForStations,
          fetchDepartures,
          setUserLocation: ({ latitude, longitude }) => {
            try {
              if (!map) return;

              if (!window.__userLocationMarker) {
                const icon = L.divIcon({
                  className: 'user-location-marker',
                  html: '<div style="width:12px;height:12px;border-radius:50%;background:#3b82f6;border:2px solid white;box-shadow:0 0 0 2px rgba(59,130,246,0.25);"></div>',
                  iconSize: [12, 12],
                  iconAnchor: [6, 6],
                });
                window.__userLocationMarker = L.marker([latitude, longitude], { icon }).addTo(map);
              } else {
                window.__userLocationMarker.setLatLng([latitude, longitude]);
              }
            } catch (e) {
              console.warn('Failed to set user location on map', e);
            }
          },
        });

        const isStarred = stations.isStarred;
        const toggleStar = favorites.toggle;
        const showFavorites = stations.showFavorites;

        const onMainFocus = stations.onMainFocus;
        const onMainBlur = stations.onMainBlur;

        const isMainDropdownVisible = stations.isMainDropdownVisible;
        const displaySearchResults = stations.displaySearchResults;
        const displayFavoriteResults = stations.displayFavoriteResults;
        const displayNearbyResults = stations.displayNearbyResults;

        const onMainInput = stations.onMainInput;
        const onS1Input = stations.onS1Input;
        const onS2Input = stations.onS2Input;

        const nearbyStations = stations.nearbyStations;
        const isGeoEnabled = stations.isGeoEnabled;
        const refreshNearby = stations.refreshNearby;

        const selectStation = station => {
          if(infoState.value===0) infoState.value=1;
          stations.selectStation(station);
        };
        const setStation = stations.setStation;
        const clearStation = stations.clearStation;
        const resetStations = stations.resetStations;


        const fetchRadar = async () => {
            if (!radarVisible()) return;

            if (radarAbortController) { radarAbortController.abort(); }
            radarAbortController = new AbortController();
            const signal = radarAbortController.signal;

            const fetchPromises = watchedStations.value.map(station => {
                if (!station.location) return Promise.resolve([]);
                const { latitude, longitude } = station.location;
                const bbox = getBoundingBox(latitude, longitude, 2.0);
                const sent = performance.now();
                return axios.get(`${apiBase.value}/radar`, {
                    params: {
                        north: bbox.north, west: bbox.west, south: bbox.south, east: bbox.east,
                        results: 256, duration: 60, frames: 6, polylines: true
                    },
                    optionalHistory: true, signal: signal
                }).then(res => {
                    const rows = Array.isArray(res.data) ? res.data : (res.data.movements || []);
                    const sampleTime = sent - (res.data.age || 0);
                    return rows.map(v => ({...v, sampleTime}));
                });
            });

            try {
                const results = await Promise.all(fetchPromises);
                if (signal.aborted) return;
                const vehicleMap = new Map();
                results.flat().forEach(v => {
                    if (v && v.tripId) {
                        vehicleMap.set(v.tripId, v);
                    }
                });
                const combinedVehicles = Array.from(vehicleMap.values());
                isRadarActive.value = true;
                radarError.value = false;
                radarFailureCount = 0;

                if (radarVisible()) updateVehicleMarkers(combinedVehicles);
            } catch (e) {
                if (signal.aborted || axios.isCancel(e)) return;
                radarFailureCount += 1;
                radarError.value = true;
                if (radarFailureCount >= 2) updateVehicleMarkers([]);
                console.warn("Radar update skipped/failed");
            }
        };

        function renderVehicle(state, now) {
            const pos = sample(state.track, now);
            const {marker, arrow, wrapper} = state;
            if (pos.bearing !== state.bearing) {
                arrow.hidden = pos.bearing === null;
                if (!arrow.hidden) {
                    const delta = ((pos.bearing - state.angle) % 360 + 540) % 360 - 180;
                    state.angle += delta;
                    arrow.style.transform = 'translate(-50%, -50%) rotate(' + state.angle + 'deg)';
                }
                state.bearing = pos.bearing;
            }
            const ll = L.latLng(pos.latitude, pos.longitude);
            if (!state.dirty && marker.getLatLng().equals(ll, 1e-10)) return;
            state.dirty = false;
            marker.setLatLng(ll);
            // Leaflet rounds the icon anchor to whole pixels. Retain the fraction inside it.
            const point = map.project(ll);
            wrapper.style.transform = 'translate(' + (point.x-Math.round(point.x)) + 'px,' +
                (point.y-Math.round(point.y)) + 'px)';
        }

        function animateVehicles() {
            cancelAnimationFrame(animationId);
            if (zooming || !map || !vehiclesById.size) return;
            const now = performance.now();
            let moving = false;
            for (const state of vehiclesById.values()) {
                if (state.finished) continue;
                renderVehicle(state, now);
                state.finished = now >= state.track.end;
                if (!state.finished) moving = true;
            }
            if ((activeRoute || following.value) && (now-lastProgressUpdate>750 || !moving)) {
                lastProgressUpdate = now;
                updateProgress();
                layoutLabels();
            }
            if (moving) animationId = requestAnimationFrame(animateVehicles);
        }

        function updateVehicleMarkers(vehicles) {
            radarSnapshot = vehicles;
            if (!map) return;
            const ids = new Set();
            const now = performance.now();
            for (const v of vehicles) {
                if (!validPoint(v.location) || !matchesFilters(v)) continue;
                const product = vehicleType(v.line.product);
                const id = v.tripId;
                ids.add(id);
                // Filter toggles reuse the last sample without restarting other vehicles.
                if (vehiclesById.get(id)?.sample === v) continue;
                const label = v.line.name || '?';
                const key = JSON.stringify([product,label,v.direction]);
                let state = vehiclesById.get(id);
                if (state && state.key !== key) {
                    state.marker.remove();
                    state = null;
                }
                const last = state?.marker.getLatLng();
                const track = makeTrack(v, now, last && {latitude:last.lat, longitude:last.lng});
                if (!state) {
                    const color = productColors[product] || productColors.default;
                    const html = `<div class="vehicle-marker-wrapper"><div class="vehicle-direction-arrow" hidden><svg viewBox="0 0 20 16" aria-hidden="true"><path d="M10 1.5 18.5 14 10 10.7 1.5 14Z" fill="${color}" stroke="white" stroke-width="2.3" stroke-linejoin="round"/></svg></div><div class="vehicle-marker marker-${product}">${escapeHtml(label)}</div></div>`;
                    const icon = L.divIcon({className:'vehicle-icon', html, iconSize:[32,32], iconAnchor:[16,16], popupAnchor:[0,-16]});
                    const popup = `<span class="vehicle-popup-badge" style="background:${color}">${escapeHtml(label)}</span> <span>${escapeHtml(cleanName(v.direction))}</span>`;
                    const marker = L.marker([v.location.latitude,v.location.longitude], {icon, riseOnHover:true})
                        .addTo(map).bindPopup(popup, {className:'vehicle-popup', offset:[0,-2], closeButton:false, autoPan:false});
                    marker.on('click', e => {
                        L.DomEvent.stopPropagation(e);
                        selectVehicle(id, color);
                        marker.openPopup();
                    });
                    const wrapper = marker.getElement().firstElementChild;
                    marker.getElement().setAttribute('aria-label', label + ' · ' + cleanName(v.direction));
                    state = {marker, key, label, wrapper, arrow:wrapper.firstElementChild, angle:0, dirty:true};
                    vehiclesById.set(id,state);
                }
                state.sample = v;
                state.track = track;
                state.finished = false;
            }
            for (const [id,state] of vehiclesById) {
                if (ids.has(id)) continue;
                state.marker.remove();
                vehiclesById.delete(id);
            }
            if (selectedVehicle.value && !ids.has(selectedVehicle.value)) clearRoute();
            styleVehicles();
            animateVehicles();
            layoutLabels();
        }

        function stopRadar() {
            clearTimeout(radarInterval);
            radarInterval = null;
            radarAbortController?.abort();
            radarAbortController = null;
            radarFailureCount = 0;
            radarError.value = false;
            isRadarActive.value = false;
            updateVehicleMarkers([]);
        }

        function syncRadar() {
            if (!radarVisible()) {
                // Keep only the last sample for a quick zoom back into the same station.
                const snapshot = radarSnapshot;
                stopRadar();
                radarSnapshot = snapshot;
                return;
            }
            if (radarInterval != null) return;
            const remaining = radarSnapshot.length ? 30000 - (performance.now() - radarSnapshot[0].sampleTime) : 0;
            if (remaining > 0) {
                isRadarActive.value = true;
                updateVehicleMarkers(radarSnapshot);
                radarInterval = setTimeout(startRadarLoop, remaining);
            } else {
                radarSnapshot = [];
                startRadarLoop();
            }
        }

        watch(showMap, syncRadar);

        const startRadarLoop = () => {
            if (radarInterval) clearTimeout(radarInterval);
            if (!radarVisible()) return stopRadar();
            radarInterval=-1;
            const started = performance.now();
            const request = fetchRadar();
            const controller = radarAbortController;
            request.finally(() => {
                if (!controller || controller !== radarAbortController) return;
                const delay = radarFailureCount >= 3 ? 120000 : (radarFailureCount >= 1 ? 60000 : 30000);
                const elapsed = radarFailureCount ? 0 : performance.now() - started;
                radarInterval = setTimeout(startRadarLoop, Math.max(10000, delay - elapsed));
            });
        };

        const isTerminalFilterActive = ref(false);

        // Terminal filter can be enabled at any time from settings.
        const terminalFilterEnabled = computed(() => isTerminalFilterActive.value);

        const terminalsByLine = computed(() => {
          const tmp = {};
          departuresRaw.value.forEach(d => {
            if (!d.line || !d.line.name) return;

            let p = d.line.product;
            if (p === 'nationalExpress' || p === 'national') p = 'express';
            if (p === 'regionalExp') p = 'regional';
            if (!activeFilters.value.includes(p)) return;
            if (p === 'express') return;

            const lineName = d.line.name;
            const terminal = cleanName(d.direction).trim();
            if (!terminal) return;

            if (!tmp[lineName]) tmp[lineName] = new Set();
            tmp[lineName].add(terminal);
          });

          const out = {};
          Object.keys(tmp).forEach(k => {
            out[k] = Array.from(tmp[k]).sort();
          });
          return out;
        });

        const isTerminalExcluded = (lineName, terminal) => {
          return !!(terminalExclusions.value[lineName] && terminalExclusions.value[lineName][terminal]);
        };

        const toggleTerminalExclusion = (lineName, terminal) => {
          const next = { ...terminalExclusions.value };
          const curLine = { ...(next[lineName] || {}) };

          if (curLine[terminal]) delete curLine[terminal];
          else curLine[terminal] = true;

          if (Object.keys(curLine).length === 0) delete next[lineName];
          else next[lineName] = curLine;

          terminalExclusions.value = next;
        };

        function matchesFilters({ line, direction }) {
          if (!line || !isTypeActive(line.product) || excludedLines.value.has(line.name)) return false;
          const terminal = cleanName(direction).trim();
          if (terminalFilterEnabled.value && isTerminalExcluded(line.name, terminal)) return false;
          const selected = quickFilter.value;
          return !selected || (vehicleType(line.product) === selected.product &&
            line.name === selected.name && terminal === selected.direction);
        }

        watch([activeFilters, excludedLines, terminalExclusions, isTerminalFilterActive, quickFilter], () => {
            if (expandedTripId.value && !matchesFilters(expandedDeparture)) {
                expandedTripId.value = null;
                currentTripStopovers.value = [];
                isTripLoading.value = false;
                if (!selectedVehicle.value) clearRoute();
            }
            if (radarVisible()) updateVehicleMarkers(radarSnapshot);
        }, { deep: true });

        const departures = computed(() => {
          return departuresRaw.value
            .filter(matchesFilters)
            .map(d => effective(d, now.value.getTime()))
            .filter(d => {
               const time = d.when || d.plannedWhen;
               return (new Date(time) - now.value) >= -30000;
            })
            .sort((a, b) => new Date(a.when || a.plannedWhen) - new Date(b.when || b.plannedWhen))
            .map(d => ({...d, boardTime: boardTime(d.when || d.plannedWhen, now.value.getTime())}));
        });

        const uniqueLinesList = computed(() => {
            const lines = new Set();
            departuresRaw.value.forEach(d => {
                if (d.line && d.line.name) {
                    let p = d.line.product;
                    if (p === 'nationalExpress' || p === 'national') p = 'express';
                    if (p === 'regionalExp') p = 'regional';

                    if (!activeFilters.value.includes(p)) return;
                    if (p === 'express') return;
                    lines.add(d.line.name);
                }
            });
            excludedLines.value.forEach(l => lines.add(l));
            return Array.from(lines).sort();
        });

        const filteredLineList = computed(() => {
            return uniqueLinesList.value;
        });

        const toggleLineExclusion = (lineName) => {
            if (excludedLines.value.has(lineName)) {
                excludedLines.value.delete(lineName);
            } else {
                excludedLines.value.add(lineName);
            }
        };

        const hasLineFilterChanges = computed(() => {
          return (
            quickFilter.value !== null ||
            activeFilters.value.length !== vehicleTypes.length ||
            excludedLines.value.size > 0 ||
            Object.keys(terminalExclusions.value || {}).length > 0 ||
            isTerminalFilterActive.value
          );
        });

        const resetLineFilters = () => {
            quickFilter.value = null;
            activeFilters.value = [...vehicleTypes];
            excludedLines.value.clear();
            terminalExclusions.value = {};
            isTerminalFilterActive.value = false;
        };

        const isDeparted = (dep) => (new Date(dep.when || dep.plannedWhen) - now.value) <= 0;

        const hasLiveStatus = d => d.delay != null && !offline.value && !departuresIsStale.value && !departuresError.value;
        function statusLabel(d) {
            if (d.cancelled) return t.value.cancelled;
            if (!hasLiveStatus(d))
                return currentLang.value==='de' ? 'Keine Echtzeitdaten' : 'No real-time data';
            return (d.delay>0?'+':'') + Math.round(d.delay/60) + ' min';
        }
        const getDelayClass = (d) => {
            if (d.cancelled) return "status-cancel";
            if (!hasLiveStatus(d)) return "status-static";

            const delaySec = d.delay;
            const p = d.line.product;
            const isFern = ['express', 'national', 'nationalExpress'].includes(p);

            // Fern: > 15 min (900s) RED, > 0 ORANGE
            if (isFern) {
                if (delaySec >= 900) return "status-red";
                if (delaySec > 0) return "status-orange";
            } else {
                // Others: > 5 min (300s) RED, > 0 ORANGE
                if (delaySec >= 300) return "status-red";
                if (delaySec > 0) return "status-orange";
            }
            return "status-green"; // On time or early
        };

        const shouldShowPrediction = (dep) => {
          return shouldShowHistory(dep, now.value.getTime());
        };

        const formatPredictionTime = dep => formatHistory(dep);
        const historyTitle = dep => t.value.historyAverage.replace('{n}', dep.poststadionHistory.sampleCount);

        const formatAbsTime = (iso) => iso ? new Date(iso).toLocaleTimeString("de-DE", { timeZone:'Europe/Berlin', hour: "2-digit", minute: "2-digit" }) : "";
        const toggleType = (t) => {
          activeFilters.value = isTypeActive(t) ? activeFilters.value.filter(x => x !== t) : [...activeFilters.value,t];
        };

        const getProductClass = (p) => {
             if (p === 'nationalExpress' || p === 'national') return 'product-express';
             if (p === 'regionalExp') return 'product-regional';
             return `product-${p}`;
        };

        // Helper for platform logic (S, U, RE, Fern)
        const isRail = (p) => ['suburban', 'subway', 'regional', 'regionalExp', 'express', 'national', 'nationalExpress'].includes(p);

        const clearSearch = () => {
          clearStation(1);
          clearStation(2);
          stopRadar();
          clearRoute();
          if (map) {
              stationMarkers.forEach(m => map.removeLayer(m));
              stationMarkers = [];
          }
          isRadarActive.value = false;
        };

        return {
          currentTime, mainSearchQuery, searchQuery, searchResults, departures, loading, duration,
          isTypeActive, toggleType, selectStation, onMainInput, clearSearch,
          getDelayClass, isDeparted, getProductClass,
          shouldShowPrediction, formatPredictionTime, historyTitle,
          onDurationChange: () => fetchDepartures(), expandedTripId, toggleTrip, isTripLoading,
          currentTripStopovers, stopoverDisplayStops, stopoverLimit, formatPlannedWithDelay, isWatchedStop,
          starredStations, isStarred, toggleStar, favoriteUI, favorites,
          isShowingFavorites, showFavorites,
          isMainDropdownVisible, displaySearchResults, displayFavoriteResults, displayNearbyResults,
          onMainFocus, onMainBlur,
          nearbyStations, isGeoEnabled, refreshNearby,
          dashboardStopsTab, favoriteRows,
          isRadarActive, radarError, cleanName,
          isDarkMode, zoomIn, zoomOut, selectedVehicle, following, toggleFollow, statusLabel,
          infoState, toggleInfoState, infoStateClass, sidebarMobileClass, toggleIcon,
          showSettings, setStation, clearStation, watchedStations,
          filteredLineList, toggleLineExclusion, excludedLines, resetLineFilters, hasLineFilterChanges,
          quickFilter, toggleQuickFilter,
          isTerminalFilterActive, terminalFilterEnabled, terminalsByLine, isTerminalExcluded, toggleTerminalExclusion,
          station1, station2, s1Query, s2Query, s1Results, s2Results, onS1Input, onS2Input,
          showMap, toggleMap, resetStations,
          t, currentLang, toggleLang,
          isLedMode,
          currentTheme, setTheme,
          networkError, departuresError, departuresErrorType, departureErrorText, departuresIsStale,
          isTimebarHidden, toggleTimebar,
          isLargeFont, toggleFontSize,
          sidebarRef,
          isDragging, onDragStart, onDragMove, onDragEnd,
          currentApiName,
          isRail,
          // Pull To Refresh
          infoSectionRef, onPullStart, onPullMove, onPullEnd, pullOpacity, pullTranslate, isRefreshing
        };
      }
    }).mount("#app");
