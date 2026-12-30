import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Navigation,
  Play,
  Square,
  Volume2,
  VolumeX,
  CheckCircle2,
  Download,
  AlertTriangle,
  Route as RouteIcon,
} from 'lucide-react';
import {
  AppLanguage,
  HAZARD_META,
  HazardReport,
  HazardType,
  SEVERITY_LABEL,
  STATUS_LABEL,
} from '../types';
import {
  PILOT_LANDMARKS,
  RAJAMAHENDRAVARAM_CENTER,
  SIMULATION_CORRIDOR,
} from '../data/rajahmundry';
import {
  isHazardAheadOnHeading,
  minDistanceToPath,
  samplePolyline,
} from '../utils/geo';
import { speakVoiceAlert, stopVoiceAlerts } from '../utils/voice';
import { SafeImage } from './SafeImage';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';
const OFFLINE_CACHE_KEY = 'roadguard_offline_hazards_v1';

interface LiveMapPageProps {
  hazards: HazardReport[];
  language: AppLanguage;
  selectedHazardId: string | null;
  isSignedIn: boolean;
  isAdmin: boolean;
  onSelectHazard: (id: string | null) => void;
  onVerifyHazard: (hazard: HazardReport) => Promise<void>;
  onMarkFixed: (hazard: HazardReport) => Promise<void>;
  onQuotaExceeded: () => void;
}

interface HazardPinProps {
  hazard: HazardReport;
  isSelected: boolean;
  isTe: boolean;
  isSignedIn: boolean;
  isAdmin: boolean;
  onSelect: () => void;
  onClose: () => void;
  onVerify: () => void;
  onMarkFixed: () => void;
}

function HazardMarker({
  hazard,
  isSelected,
  isTe,
  isSignedIn,
  isAdmin,
  onSelect,
  onClose,
  onVerify,
  onMarkFixed,
}: HazardPinProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = HAZARD_META[hazard.type];
  const pinColor = hazard.status === 'fixed' ? '#16A34A' : meta.color;
  const size = hazard.severity === 'critical' && hazard.status !== 'fixed' ? 22 : 17;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: hazard.lat, lng: hazard.lng }}
        title={`${meta.label} — ${hazard.title}`}
        onClick={onSelect}
        zIndex={isSelected ? 200 : hazard.status === 'fixed' ? 10 : 100}
      >
        <div
          style={{
            width: `${size}px`,
            height: `${size}px`,
            backgroundColor: pinColor,
            border: '2.5px solid #ffffff',
            borderRadius: '9999px',
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.35)',
            transform: isSelected ? 'scale(1.25)' : 'scale(1)',
            transition: 'transform 150ms ease',
            cursor: 'pointer',
          }}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onClose}>
          <div className="p-0.5 text-slate-900 font-sans">
            <SafeImage
              src={hazard.photoUrl}
              alt={hazard.title}
              fallbackLabel={meta.label}
              className="w-full h-28 object-cover rounded-md mb-2"
            />
            <div className="text-xs font-semibold" style={{ color: pinColor }}>
              {hazard.status === 'fixed'
                ? 'Fixed · Alerts Off'
                : isTe
                  ? meta.labelTe
                  : meta.label}
            </div>
            <div className="text-sm font-semibold text-slate-900 leading-snug mt-0.5">
              {hazard.title}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              {hazard.area} · {SEVERITY_LABEL[hazard.severity]} · {STATUS_LABEL[hazard.status]}
            </div>
            <div className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
              {hazard.lat.toFixed(5)}, {hazard.lng.toFixed(5)} · {hazard.verificationCount}/5 reports
            </div>
            {hazard.description && (
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {hazard.description}
              </p>
            )}
            <div className="flex items-center gap-2 mt-2.5 pt-2 border-t border-slate-100">
              {hazard.status !== 'fixed' && isSignedIn && (
                <button
                  type="button"
                  onClick={onVerify}
                  className="flex-1 py-1.5 px-2 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer"
                >
                  Verify (+1)
                </button>
              )}
              {hazard.status !== 'fixed' && isAdmin && (
                <button
                  type="button"
                  onClick={onMarkFixed}
                  className="py-1.5 px-2 text-xs font-medium text-emerald-700 bg-emerald-50 rounded hover:bg-emerald-100 cursor-pointer"
                >
                  Mark Fixed
                </button>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface RouteOverlayProps {
  originId: string;
  destinationId: string;
  hazards: HazardReport[];
  onRouteAnalysis: (analysis: {
    loading: boolean;
    error: string | null;
    distanceKm: number | null;
    durationMin: number | null;
    hazardsOnRoute: HazardReport[];
  }) => void;
  onQuotaExceeded: () => void;
}

interface MapsPolylineLike {
  setMap: (map: unknown | null) => void;
  getMap: () => unknown | null;
  setOptions: (options: Record<string, unknown>) => void;
}

interface RouteLatLngLike {
  lat: number | (() => number);
  lng: number | (() => number);
}

interface ComputedRouteLike {
  path?: RouteLatLngLike[];
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: unknown;
  createPolylines: () => MapsPolylineLike[];
}

interface ComputeRoutesResult {
  routes?: ComputedRouteLike[];
}

interface RoutesLibraryLike {
  Route: {
    computeRoutes: (request: Record<string, unknown>) => Promise<ComputeRoutesResult>;
  };
}

function SafeRouteOverlay({
  originId,
  destinationId,
  hazards,
  onRouteAnalysis,
  onQuotaExceeded,
}: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibraryLike | null;

  const polylinesRef = useRef<MapsPolylineLike[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<ComputeRoutesResult>;
  } | null>(null);
  const onAnalysisRef = useRef(onRouteAnalysis);
  const onQuotaRef = useRef(onQuotaExceeded);
  const hazardsRef = useRef(hazards);

  useEffect(() => {
    onAnalysisRef.current = onRouteAnalysis;
    onQuotaRef.current = onQuotaExceeded;
    hazardsRef.current = hazards;
  });

  useEffect(() => {
    if (!originId || !destinationId || originId === destinationId) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onAnalysisRef.current({
        loading: false,
        error: null,
        distanceKm: null,
        durationMin: null,
        hazardsOnRoute: [],
      });
      return;
    }

    if (!map || !routesLib) return;

    const origin = PILOT_LANDMARKS.find((l) => l.id === originId);
    const destination = PILOT_LANDMARKS.find((l) => l.id === destinationId);
    if (!origin || !destination) return;

    const requestKey = `${origin.lat},${origin.lng}->${destination.lat},${destination.lng}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: Promise<ComputeRoutesResult>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onAnalysisRef.current({
      loading: true,
      error: null,
      distanceKm: null,
      durationMin: null,
      hazardsOnRoute: [],
    });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onAnalysisRef.current({
            loading: false,
            error: 'No route found between the selected landmarks.',
            distanceKm: null,
            durationMin: null,
            hazardsOnRoute: [],
          });
          return;
        }

        const pathPoints: Array<{ lat: number; lng: number }> = (primaryRoute.path || []).map(
          (pt) => ({
            lat: typeof pt.lat === 'function' ? pt.lat() : Number(pt.lat),
            lng: typeof pt.lng === 'function' ? pt.lng() : Number(pt.lng),
          }),
        );

        const activeHazards = hazardsRef.current.filter((h) => h.status !== 'fixed');
        const onRoute =
          pathPoints.length > 0
            ? activeHazards.filter((h) => minDistanceToPath({ lat: h.lat, lng: h.lng }, pathPoints) <= 95)
            : [];

        const newPolylines = primaryRoute.createPolylines();
        const strokeColor = onRoute.some((h) => h.severity === 'critical')
          ? '#dc2626'
          : onRoute.length > 0
            ? '#d97706'
            : '#16a34a';

        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeWeight: 5,
            strokeOpacity: 0.85,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport as Parameters<typeof map.fitBounds>[0]);
        }

        onAnalysisRef.current({
          loading: false,
          error: null,
          distanceKm: Number(((primaryRoute.distanceMeters || 0) / 1000).toFixed(2)),
          durationMin: Math.max(1, Math.round((primaryRoute.durationMillis || 0) / 60000)),
          hazardsOnRoute: onRoute,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;

        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
          onQuotaRef.current();
        }
        onAnalysisRef.current({
          loading: false,
          error: 'Unable to compute route right now. Try again shortly.',
          distanceKm: null,
          durationMin: null,
          hazardsOnRoute: [],
        });
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, originId, destinationId]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function SimulationCorridorOverlay() {
  const map = useMap();
  const lineRef = useRef<MapsPolylineLike | null>(null);

  useEffect(() => {
    if (!map) return;
    const gmaps = (window as unknown as {
      google?: { maps?: { Polyline?: new (opts: Record<string, unknown>) => MapsPolylineLike } };
    }).google?.maps;
    if (!gmaps?.Polyline) return;

    lineRef.current = new gmaps.Polyline({
      path: SIMULATION_CORRIDOR.map((p) => ({ lat: p.lat, lng: p.lng })),
      strokeColor: '#0f172a',
      strokeOpacity: 0.45,
      strokeWeight: 3,
      icons: [
        {
          icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.7, scale: 3 },
          offset: '0',
          repeat: '16px',
        },
      ],
      map,
    });
    return () => {
      lineRef.current?.setMap(null);
      lineRef.current = null;
    };
  }, [map]);

  return null;
}

export function LiveMapPage({
  hazards,
  language,
  selectedHazardId,
  isSignedIn,
  isAdmin,
  onSelectHazard,
  onVerifyHazard,
  onMarkFixed,
  onQuotaExceeded,
}: LiveMapPageProps) {
  const isTe = language === 'te';

  const [typeFilter, setTypeFilter] = useState<'all' | HazardType>('all');
  const [showFixed, setShowFixed] = useState(false);

  // Route finder state
  const [originId, setOriginId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [routeAnalysis, setRouteAnalysis] = useState<{
    loading: boolean;
    error: string | null;
    distanceKm: number | null;
    durationMin: number | null;
    hazardsOnRoute: HazardReport[];
  }>({
    loading: false,
    error: null,
    distanceKm: null,
    durationMin: null,
    hazardsOnRoute: [],
  });

  // Live Ride Simulation & Voice Alert state
  const [simRunning, setSimRunning] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const [simSpeedKmh, setSimSpeedKmh] = useState(40);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [activeAlert, setActiveAlert] = useState<{
    text: string;
    hazardTitle: string;
    distance: number;
    type: HazardType;
  } | null>(null);
  const [alertLog, setAlertLog] = useState<string[]>([]);
  const [offlineMessage, setOfflineMessage] = useState<string | null>(null);

  const triggeredThresholdsRef = useRef<Record<string, boolean>>({});

  const filteredHazards = useMemo(() => {
    return hazards.filter((h) => {
      if (!showFixed && h.status === 'fixed') return false;
      if (typeFilter !== 'all' && h.type !== typeFilter) return false;
      return true;
    });
  }, [hazards, typeFilter, showFixed]);

  const simSample = useMemo(
    () => samplePolyline(SIMULATION_CORRIDOR, simProgress),
    [simProgress],
  );

  // Drive simulation timer
  useEffect(() => {
    if (!simRunning) return;
    const stepMs = 150;
    const totalCorridorMeters = 3200;
    const interval = window.setInterval(() => {
      const metersPerTick = (simSpeedKmh * 1000 * (stepMs / 1000)) / 3600;
      const deltaProgress = metersPerTick / totalCorridorMeters;
      setSimProgress((prev) => {
        const next = prev + deltaProgress;
        if (next >= 1) {
          setSimRunning(false);
          return 1;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(interval);
  }, [simRunning, simSpeedKmh]);

  // Evaluate heading-aware forward cone alerts (deduplicated at 50m / 20m / 10m)
  useEffect(() => {
    if (!simRunning) return;
    const activeHazards = hazards.filter((h) => h.status !== 'fixed');

    for (const h of activeHazards) {
      const check = isHazardAheadOnHeading(
        simSample.position,
        simSample.heading,
        { lat: h.lat, lng: h.lng },
        simSpeedKmh,
      );
      if (!check.ahead) continue;

      const thresholds = [50, 20, 10];
      for (const threshold of thresholds) {
        const key = `${h.id}_${threshold}`;
        if (check.distance <= threshold && !triggeredThresholdsRef.current[key]) {
          triggeredThresholdsRef.current[key] = true;
          const meta = HAZARD_META[h.type];
          const text = isTe ? meta.alertTe(check.distance) : meta.alertEn(check.distance);
          setActiveAlert({
            text,
            hazardTitle: h.title,
            distance: check.distance,
            type: h.type,
          });
          setAlertLog((prev) => [
            `${check.distance}m · ${meta.label} (${h.area})`,
            ...prev.slice(0, 4),
          ]);
          speakVoiceAlert(text, language, voiceEnabled);
          break;
        }
      }
    }
  }, [simProgress, simRunning, simSample, simSpeedKmh, hazards, language, isTe, voiceEnabled]);

  const handleStartSimulation = useCallback(() => {
    triggeredThresholdsRef.current = {};
    setAlertLog([]);
    setActiveAlert(null);
    setSimProgress(0);
    setSimRunning(true);
    if (voiceEnabled) {
      speakVoiceAlert(
        isTe
          ? 'లైవ్ రైడ్ సిమ్యులేషన్ ప్రారంభమైంది. రోడ్ హజార్డ్ అలర్ట్‌లు ఆన్‌లో ఉన్నాయి.'
          : 'Live ride simulation started. Forward road hazard voice alerts active.',
        language,
        true,
      );
    }
  }, [isTe, language, voiceEnabled]);

  const handleStopSimulation = useCallback(() => {
    setSimRunning(false);
    stopVoiceAlerts();
  }, []);

  const handleSaveOfflineCache = useCallback(() => {
    try {
      const active = hazards.filter((h) => h.status !== 'fixed');
      localStorage.setItem(
        OFFLINE_CACHE_KEY,
        JSON.stringify({ savedAt: new Date().toISOString(), hazards: active }),
      );
      setOfflineMessage(`Saved ${active.length} active hazards for offline alerts.`);
      window.setTimeout(() => setOfflineMessage(null), 4000);
    } catch {
      setOfflineMessage('Unable to save offline cache on this browser.');
    }
  }, [hazards]);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            ['all', 'All Active'],
            ['pothole', 'Pothole'],
            ['water_pothole', 'Water-Filled'],
            ['speed_breaker', 'Speed Breaker'],
            ['road_damage', 'Road Damage'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={showFixed}
              onChange={(e) => setShowFixed(e.target.checked)}
              className="rounded border-slate-300 text-slate-900"
            />
            Show Fixed
          </label>
          <button
            type="button"
            onClick={handleSaveOfflineCache}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Save Offline
          </button>
        </div>
      </div>

      {offlineMessage && (
        <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {offlineMessage}
        </div>
      )}

      {/* Map + Side Control Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Google Maps Viewport */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="relative w-full h-[540px] bg-slate-100">
            {MAPS_API_KEY ? (
              <APIProvider apiKey={MAPS_API_KEY} libraries={['marker', 'routes']} language={isTe ? 'te' : 'en'} region="IN">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={RAJAMAHENDRAVARAM_CENTER}
                  defaultZoom={14}
                  gestureHandling="greedy"
                  mapTypeControl={false}
                  streetViewControl={false}
                  fullscreenControl={true}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  className="w-full h-full"
                >
                  {simRunning && <SimulationCorridorOverlay />}

                  {filteredHazards.map((hazard) => (
                    <HazardMarker
                      key={hazard.id}
                      hazard={hazard}
                      isSelected={selectedHazardId === hazard.id}
                      isTe={isTe}
                      isSignedIn={isSignedIn}
                      isAdmin={isAdmin}
                      onSelect={() => onSelectHazard(hazard.id)}
                      onClose={() => onSelectHazard(null)}
                      onVerify={() => {
                        void onVerifyHazard(hazard);
                      }}
                      onMarkFixed={() => {
                        void onMarkFixed(hazard);
                      }}
                    />
                  ))}

                  {/* Simulated Rider Vehicle Marker */}
                  <AdvancedMarker
                    position={simSample.position}
                    title="Simulated Vehicle (Demo)"
                    zIndex={300}
                  >
                    <div
                      className="w-8 h-8 rounded-full bg-slate-900 border-2 border-white shadow-lg flex items-center justify-center text-white"
                      style={{
                        transform: `rotate(${simSample.heading}deg)`,
                      }}
                    >
                      <Navigation className="w-4 h-4 fill-white" />
                    </div>
                  </AdvancedMarker>

                  <SafeRouteOverlay
                    originId={originId}
                    destinationId={destinationId}
                    hazards={hazards}
                    onRouteAnalysis={setRouteAnalysis}
                    onQuotaExceeded={onQuotaExceeded}
                  />
                </GoogleMap>
              </APIProvider>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-600">
                <AlertTriangle className="w-7 h-7 text-amber-600 mb-2" />
                <div className="text-sm font-semibold text-slate-900">
                  Google Maps API key unavailable
                </div>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Configure Google Maps Platform to render the interactive Rajamahendravaram hazard map.
                </p>
              </div>
            )}

            {/* Floating Live Voice Alert Overlay */}
            {activeAlert && (
              <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-sm bg-slate-900/95 text-white rounded-xl p-3.5 shadow-xl border border-slate-700 z-10">
                <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>Voice Alert · {activeAlert.distance}m Ahead</span>
                </div>
                <p className="text-sm font-medium mt-1 leading-snug">{activeAlert.text}</p>
                <div className="text-[11px] text-slate-400 mt-1 truncate">
                  {activeAlert.hazardTitle}
                </div>
              </div>
            )}
          </div>

          {/* Color Legend Footer (Clean unboxed inline markers) */}
          <div className="px-4 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
              Dangerous Pothole
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
              Water-Filled Pothole
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
              Speed Breaker
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-600" />
              Road Damage
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              Fixed
            </span>
          </div>
        </div>

        {/* Right Panel: Live Ride Simulation + Safe Route Checker */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          {/* Live Ride Simulation Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isTe ? 'లైవ్ రైడ్ సిమ్యులేషన్' : 'Live Ride Simulation'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Demo · Heading-aware (±42°) alerts at 50m, 20m, 10m
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                aria-label={voiceEnabled ? 'Mute voice alerts' : 'Enable voice alerts'}
                className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
              >
                {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Corridor: Kotipalli → Morampudi</span>
                <span className="font-mono tabular-nums">{Math.round(simProgress * 100)}%</span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-900 transition-all duration-150"
                  style={{ width: `${Math.round(simProgress * 100)}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="text-xs text-slate-600 whitespace-nowrap">
                  Speed: <span className="font-mono font-medium text-slate-900 tabular-nums">{simSpeedKmh} km/h</span>
                </label>
                <input
                  type="range"
                  min={20}
                  max={80}
                  step={5}
                  value={simSpeedKmh}
                  onChange={(e) => setSimSpeedKmh(Number(e.target.value))}
                  className="flex-1 accent-slate-900"
                />
              </div>

              <div className="text-xs font-mono text-slate-500 tabular-nums">
                Heading: {Math.round(simSample.heading)}° · Lead cone: {Math.max(60, Math.min(140, Math.round(simSpeedKmh * 1.8)))}m
              </div>

              <div className="flex items-center gap-2 pt-1">
                {!simRunning ? (
                  <button
                    type="button"
                    onClick={handleStartSimulation}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    {isTe ? 'రైడ్ ప్రారంభించండి' : 'Start Simulation'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopSimulation}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-white" />
                    Stop
                  </button>
                )}
              </div>

              {alertLog.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-medium text-slate-700 mb-1.5">Triggered Alerts</div>
                  <div className="space-y-1">
                    {alertLog.map((entry, idx) => (
                      <div key={idx} className="text-xs text-slate-600 font-mono tabular-nums truncate">
                        {entry}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                Illustrative demo simulation using road corridor waypoints; not live vehicle telemetry.
              </p>
            </div>
          </div>

          {/* Safe Route Navigation Checker */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <RouteIcon className="w-4 h-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">
                {isTe ? 'సేఫ్ రూట్ నావిగేషన్' : 'Safe Route Check'}
              </h2>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Origin</label>
                <select
                  value={originId}
                  onChange={(e) => setOriginId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                >
                  <option value="">Select starting point</option>
                  {PILOT_LANDMARKS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Destination</label>
                <select
                  value={destinationId}
                  onChange={(e) => setDestinationId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                >
                  <option value="">Select destination</option>
                  {PILOT_LANDMARKS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {routeAnalysis.loading && (
              <div className="mt-3 text-xs text-slate-500">Computing route safety...</div>
            )}
            {routeAnalysis.error && (
              <div className="mt-3 text-xs text-red-600">{routeAnalysis.error}</div>
            )}
            {routeAnalysis.distanceKm !== null && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Distance & ETA</span>
                  <span className="font-mono font-medium tabular-nums">
                    {routeAnalysis.distanceKm} km · {routeAnalysis.durationMin} min
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Hazards along route</span>
                  <span
                    className={`font-medium tabular-nums ${
                      routeAnalysis.hazardsOnRoute.length > 0 ? 'text-red-600' : 'text-emerald-600'
                    }`}
                  >
                    {routeAnalysis.hazardsOnRoute.length > 0
                      ? `${routeAnalysis.hazardsOnRoute.length} active detected`
                      : 'Clear corridor'}
                  </span>
                </div>
                {routeAnalysis.hazardsOnRoute.length > 0 && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-1.5">
                    Caution: Active road hazards sit within 95m of this route. Consider reducing speed or using voice alerts.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
