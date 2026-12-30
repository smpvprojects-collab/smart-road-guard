export type HazardType = 'pothole' | 'water_pothole' | 'speed_breaker' | 'road_damage';
export type HazardSeverity = 'low' | 'medium' | 'high' | 'critical';
export type HazardStatus = 'pending' | 'verified' | 'fixed';
export type HazardSource = 'manual' | 'ai_camera' | 'sensor_demo';
export type UserRole = 'user' | 'contributor' | 'admin';
export type AppLanguage = 'en' | 'te';

export interface HazardReport {
  id: string;
  type: HazardType;
  severity: HazardSeverity;
  status: HazardStatus;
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
  verificationCount: number;
  reporterId: string;
  reporterLabel: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  reportsCount: number;
  verificationsCount: number;
  joinedAt: Date | null;
  updatedAt: Date | null;
}

export interface AiDetectionResult {
  detectedHazard: boolean;
  type: HazardType;
  severity: HazardSeverity;
  confidence: number;
  isWaterFilled: boolean;
  title: string;
  summary: string;
  voiceAlertEn: string;
  voiceAlertTe: string;
  recommendedAction: string;
}

export type PageRoute =
  | 'dashboard'
  | 'map'
  | 'report'
  | 'reports'
  | 'manage'
  | 'analytics'
  | 'users';

export const HAZARD_META: Record<
  HazardType,
  {
    label: string;
    labelTe: string;
    color: string;
    bgSoft: string;
    textColor: string;
    borderColor: string;
    samplePhoto: string;
    alertEn: (dist: number) => string;
    alertTe: (dist: number) => string;
  }
> = {
  pothole: {
    label: 'Dangerous Pothole',
    labelTe: 'ప్రమాదకరమైన గుంత',
    color: '#DC2626',
    bgSoft: 'bg-red-50',
    textColor: 'text-red-700',
    borderColor: 'border-red-200',
    samplePhoto: '/src/assets/images/hazard_deep_pothole_1798619638009.jpg',
    alertEn: (d) =>
      d <= 15
        ? `${d} meters ahead, deep pothole. Slow down immediately.`
        : `Warning! Deep pothole ahead in ${d} meters. Please slow down.`,
    alertTe: (d) =>
      d <= 15
        ? `${d} మీటర్ల ముందు లోతైన గుంత ఉంది. వెంటనే వేగం తగ్గించండి.`
        : `జాగ్రత్త! ${d} మీటర్ల ముందు ప్రమాదకరమైన గుంత ఉంది. వేగం తగ్గించండి.`,
  },
  water_pothole: {
    label: 'Water-Filled Pothole',
    labelTe: 'నీటితో నిండిన గుంత',
    color: '#2563EB',
    bgSoft: 'bg-blue-50',
    textColor: 'text-blue-700',
    borderColor: 'border-blue-200',
    samplePhoto: '/src/assets/images/hazard_water_pothole_1798619639823.jpg',
    alertEn: (d) =>
      `Water-filled pothole ahead in ${d} meters. Depth unknown, reduce speed.`,
    alertTe: (d) =>
      `${d} మీటర్ల ముందు నీటితో నిండిన గుంత ఉంది. లోతు తెలియదు, నెమ్మదిగా వెళ్ళండి.`,
  },
  speed_breaker: {
    label: 'Speed Breaker',
    labelTe: 'స్పీడ్ బ్రేకర్',
    color: '#D97706',
    bgSoft: 'bg-amber-50',
    textColor: 'text-amber-800',
    borderColor: 'border-amber-200',
    samplePhoto: '/src/assets/images/hazard_speed_breaker_1798619639351.jpg',
    alertEn: (d) => `Unmarked speed breaker ahead in ${d} meters.`,
    alertTe: (d) => `${d} మీటర్ల ముందు స్పీడ్ బ్రేకర్ ఉంది. జాగ్రత్తగా వెళ్ళండి.`,
  },
  road_damage: {
    label: 'Road Damage',
    labelTe: 'దెబ్బతిన్న రోడ్డు',
    color: '#EA580C',
    bgSoft: 'bg-orange-50',
    textColor: 'text-orange-700',
    borderColor: 'border-orange-200',
    samplePhoto: '/src/assets/images/hazard_road_damage_1798619642043.jpg',
    alertEn: (d) => `Damaged road surface ahead in ${d} meters. Ride carefully.`,
    alertTe: (d) => `${d} మీటర్ల ముందు దెబ్బతిన్న రోడ్డు ఉంది. జాగ్రత్తగా డ్రైవ్ చేయండి.`,
  },
};

export const SEVERITY_LABEL: Record<HazardSeverity, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const STATUS_LABEL: Record<HazardStatus, string> = {
  pending: 'Pending',
  verified: 'Verified',
  fixed: 'Fixed',
};
