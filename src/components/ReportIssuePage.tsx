import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  LocateFixed,
  ScanEye,
  AlertTriangle,
  Volume2,
} from 'lucide-react';
import {
  AiDetectionResult,
  AppLanguage,
  HAZARD_META,
  HazardReport,
  HazardSeverity,
  HazardSource,
  HazardType,
} from '../types';
import { RAJAMAHENDRAVARAM_AREAS, RAJAMAHENDRAVARAM_CENTER } from '../data/rajahmundry';
import { distanceMeters } from '../utils/geo';
import { speakVoiceAlert } from '../utils/voice';
import { SafeImage } from './SafeImage';

interface ReportIssuePageProps {
  hazards: HazardReport[];
  language: AppLanguage;
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onSubmitReport: (payload: {
    type: HazardType;
    severity: HazardSeverity;
    title: string;
    description: string;
    area: string;
    roadName: string;
    lat: number;
    lng: number;
    photoUrl?: string;
    source: HazardSource;
    aiConfidence: number;
    aiSummary: string;
  }) => Promise<void>;
  onVerifyDuplicate: (hazard: HazardReport) => Promise<void>;
}

const SAMPLE_PHOTOS: Array<{ type: HazardType; label: string; url: string }> = [
  { type: 'pothole', label: 'Deep Pothole', url: HAZARD_META.pothole.samplePhoto },
  { type: 'water_pothole', label: 'Water-Filled', url: HAZARD_META.water_pothole.samplePhoto },
  { type: 'speed_breaker', label: 'Speed Breaker', url: HAZARD_META.speed_breaker.samplePhoto },
  { type: 'road_damage', label: 'Road Damage', url: HAZARD_META.road_damage.samplePhoto },
];

export function ReportIssuePage({
  hazards,
  language,
  isSignedIn,
  onRequestSignIn,
  onSubmitReport,
  onVerifyDuplicate,
}: ReportIssuePageProps) {
  const isTe = language === 'te';

  const [photoPreview, setPhotoPreview] = useState<string>(HAZARD_META.water_pothole.samplePhoto);
  const [selectedSampleUrl, setSelectedSampleUrl] = useState<string | null>(
    HAZARD_META.water_pothole.samplePhoto,
  );
  const [uploadBase64, setUploadBase64] = useState<string | null>(null);
  const [uploadMimeType, setUploadMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp'>(
    'image/jpeg',
  );

  const [type, setType] = useState<HazardType>('water_pothole');
  const [severity, setSeverity] = useState<HazardSeverity>('high');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [area, setArea] = useState<string>(RAJAMAHENDRAVARAM_AREAS[0]);
  const [roadName, setRoadName] = useState('');
  const [lat, setLat] = useState<number>(RAJAMAHENDRAVARAM_CENTER.lat);
  const [lng, setLng] = useState<number>(RAJAMAHENDRAVARAM_CENTER.lng);
  const [source, setSource] = useState<HazardSource>('manual');
  const [aiResult, setAiResult] = useState<AiDetectionResult | null>(null);

  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Duplicate check within 30 meters for same type & active status
  const nearbyDuplicate = useMemo(() => {
    return (
      hazards.find(
        (h) =>
          h.status !== 'fixed' &&
          h.type === type &&
          distanceMeters({ lat, lng }, { lat: h.lat, lng: h.lng }) <= 30,
      ) || null
    );
  }, [hazards, type, lat, lng]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setDetectError('Please select a JPEG, PNG, or WebP road photo.');
      return;
    }
    if (file.size > 4_500_000) {
      setDetectError('Please choose an image smaller than 4.5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPhotoPreview(dataUrl);
      setUploadBase64(dataUrl);
      setUploadMimeType(file.type as 'image/jpeg' | 'image/png' | 'image/webp');
      setSelectedSampleUrl(null);
      setAiResult(null);
      setDetectError(null);
    };
    reader.readAsDataURL(file);
  };

  const handlePickSample = (sampleUrl: string) => {
    setPhotoPreview(sampleUrl);
    setSelectedSampleUrl(sampleUrl);
    setUploadBase64(null);
    setAiResult(null);
    setDetectError(null);
  };

  const handleDetectGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Geolocation not supported in this browser.');
      return;
    }
    setGpsStatus('Detecting current GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus(`GPS locked (±${Math.round(pos.coords.accuracy)}m accuracy)`);
      },
      () => {
        setGpsStatus('Location permission denied. Using Rajamahendravaram coordinates.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleRunAiDetection = async () => {
    setDetecting(true);
    setDetectError(null);
    try {
      const body = selectedSampleUrl
        ? { sampleImagePath: selectedSampleUrl, areaHint: area }
        : { imageBase64: uploadBase64, mimeType: uploadMimeType, areaHint: area };

      const response = await fetch('/api/ai/detect-hazard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'AI hazard inspection failed.');
      }

      const detected = data as AiDetectionResult;
      setAiResult(detected);
      setType(detected.type);
      setSeverity(detected.severity);
      setTitle(detected.title);
      setDescription(detected.summary);
      setSource('ai_camera');
    } catch (err) {
      setDetectError(err instanceof Error ? err.message : 'Unable to run AI analysis.');
    } finally {
      setDetecting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }

    if (title.trim().length < 3) {
      setSubmitError('Please enter a short issue title (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      let finalPhotoUrl = selectedSampleUrl || undefined;
      if (uploadBase64) {
        const uploadRes = await fetch('/api/uploads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: uploadBase64,
            mimeType: uploadMimeType,
          }),
        });
        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(uploadJson.error || 'Photo upload failed.');
        }
        finalPhotoUrl = uploadJson.url;
      }

      await onSubmitReport({
        type,
        severity,
        title: title.trim(),
        description: description.trim(),
        area,
        roadName: roadName.trim() || `${area} Main Road`,
        lat,
        lng,
        photoUrl: finalPhotoUrl,
        source,
        aiConfidence: aiResult?.confidence ?? 0,
        aiSummary: aiResult?.summary ?? '',
      });

      setSubmitSuccess('Road hazard report saved and published to the Live Map.');
      setTitle('');
      setDescription('');
      setRoadName('');
      setAiResult(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Photo + AI Pothole & Water-Filled Detection */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isTe ? 'AI ఫోటో డిటెక్షన్' : 'AI Hazard Detection'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload a road photo or test with a sample field capture to detect potholes and water-filled hazards.
          </p>
        </div>

        <SafeImage
          src={photoPreview}
          alt="Road hazard preview"
          fallbackLabel="No photo selected"
          className="w-full h-56 rounded-lg object-cover border border-slate-200"
        />

        <div className="flex flex-wrap gap-2">
          <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors whitespace-nowrap">
            <Camera className="w-4 h-4" />
            Take / Upload Photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={handleRunAiDetection}
            disabled={detecting || (!selectedSampleUrl && !uploadBase64)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
          >
            <ScanEye className="w-4 h-4" />
            {detecting ? 'Analyzing...' : 'Analyze with AI'}
          </button>
        </div>

        {/* Sample Photo Picker */}
        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">Or test with sample field photos:</div>
          <div className="grid grid-cols-2 gap-2">
            {SAMPLE_PHOTOS.map((s) => (
              <button
                key={s.type}
                type="button"
                onClick={() => handlePickSample(s.url)}
                className={`text-left rounded-lg border p-1.5 transition-colors cursor-pointer ${
                  selectedSampleUrl === s.url
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <SafeImage
                  src={s.url}
                  alt={s.label}
                  className="w-full h-14 object-cover rounded"
                />
                <div className="text-[11px] font-medium text-slate-700 mt-1 px-0.5 truncate">
                  {s.label}
                </div>
              </button>
            ))}
          </div>
        </div>

        {detectError && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {detectError}
          </div>
        )}

        {aiResult && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                {HAZARD_META[aiResult.type].label}
              </span>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {aiResult.confidence}% confidence
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{aiResult.summary}</p>
            <div className="text-xs text-slate-700">
              <span className="font-medium">Action:</span> {aiResult.recommendedAction}
            </div>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 truncate">
                {isTe ? aiResult.voiceAlertTe : aiResult.voiceAlertEn}
              </span>
              <button
                type="button"
                onClick={() =>
                  speakVoiceAlert(
                    isTe ? aiResult.voiceAlertTe : aiResult.voiceAlertEn,
                    language,
                    true,
                  )
                }
                className="p-1.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="Preview AI voice alert"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Report Details & GPS Coordinates */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isTe ? 'రోడ్ సమస్యను నివేదించండి' : 'Submit Road Issue Report'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Exact GPS coordinates and hazard details are published anonymously to protect rider privacy.
          </p>
        </div>

        {nearbyDuplicate && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <div className="text-xs text-amber-900">
                <div className="font-semibold">Possible duplicate detected within 30m</div>
                <p className="mt-0.5">
                  "{nearbyDuplicate.title}" already has {nearbyDuplicate.verificationCount} reports.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void onVerifyDuplicate(nearbyDuplicate);
              }}
              className="px-3 py-1.5 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              Verify Existing (+1)
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Problem Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as HazardType)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
            >
              <option value="pothole">Dangerous Pothole</option>
              <option value="water_pothole">Water-Filled Pothole</option>
              <option value="speed_breaker">Speed Breaker</option>
              <option value="road_damage">Road Damage</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Severity</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as HazardSeverity)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Issue Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
            placeholder="e.g., Deep pothole near Danavaipeta Park turn"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Area / Ward</label>
            <select
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
            >
              {RAJAMAHENDRAVARAM_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Road Name / Landmark</label>
            <input
              type="text"
              value={roadName}
              onChange={(e) => setRoadName(e.target.value)}
              maxLength={120}
              placeholder="e.g., AV Appa Rao Road"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={600}
            placeholder="Describe lane position, water depth risk, or visibility conditions..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 resize-none"
          />
        </div>

        {/* GPS Coordinate Fields */}
        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">GPS Coordinates</span>
            <button
              type="button"
              onClick={handleDetectGps}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Use Current GPS
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Latitude</label>
              <input
                type="number"
                step="0.000001"
                value={lat}
                onChange={(e) => setLat(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Longitude</label>
              <input
                type="number"
                step="0.000001"
                value={lng}
                onChange={(e) => setLng(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>
          {gpsStatus && <div className="text-[11px] text-slate-500">{gpsStatus}</div>}
        </div>

        {submitError && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {submitError}
          </div>
        )}
        {submitSuccess && (
          <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {submitSuccess}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
            >
              Sign in with Google to Submit
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
            >
              {submitting ? 'Submitting Report...' : 'Submit Hazard Report'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
