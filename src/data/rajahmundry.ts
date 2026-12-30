import { HazardType, HazardSeverity, HazardStatus, HazardSource } from '../types';

export const RAJAMAHENDRAVARAM_CENTER = { lat: 17.0005, lng: 81.8040 };

export const RAJAMAHENDRAVARAM_AREAS = [
  'Danavaipeta',
  'Morampudi',
  'Kotipalli Bus Stand',
  'Kambala Cheruvu',
  'Tadithota',
  'Lalacheruvu',
  'Gokavaram',
  'Dowleswaram',
  'Jampeta',
] as const;

export interface LandmarkOption {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export const PILOT_LANDMARKS: LandmarkOption[] = [
  { id: 'kotipalli', label: 'Kotipalli Bus Stand', lat: 17.0041, lng: 81.7848 },
  { id: 'danavaipeta', label: 'Danavaipeta Park Junction', lat: 17.0076, lng: 81.7972 },
  { id: 'kambala', label: 'Kambala Cheruvu Circle', lat: 17.0032, lng: 81.7924 },
  { id: 'morampudi', label: 'Morampudi Junction', lat: 17.0110, lng: 81.8124 },
  { id: 'tadithota', label: 'Tadithota Road', lat: 16.9968, lng: 81.7931 },
  { id: 'lalacheruvu', label: 'Lalacheruvu Center', lat: 17.0185, lng: 81.8012 },
  { id: 'dowleswaram', label: 'Dowleswaram Barrage Road', lat: 16.9449, lng: 81.7780 },
];

// Realistic road corridor waypoints for the illustrative Live Ride Simulation in Rajamahendravaram
export const SIMULATION_CORRIDOR: Array<{ lat: number; lng: number; road: string }> = [
  { lat: 17.0041, lng: 81.7848, road: 'Main Road near Kotipalli Bus Stand' },
  { lat: 17.0039, lng: 81.7866, road: 'Main Road' },
  { lat: 17.0036, lng: 81.7889, road: 'Kambala Cheruvu West' },
  { lat: 17.0032, lng: 81.7916, road: 'Kambala Cheruvu Circle' },
  { lat: 17.0046, lng: 81.7935, road: 'Danavaipeta Approach Road' },
  { lat: 17.0061, lng: 81.7952, road: 'Danavaipeta Main Road' },
  { lat: 17.0076, lng: 81.7972, road: 'Danavaipeta Park Junction' },
  { lat: 17.0085, lng: 81.8005, road: 'AV Appa Rao Road' },
  { lat: 17.0094, lng: 81.8048, road: 'AV Appa Rao Road East' },
  { lat: 17.0102, lng: 81.8087, road: 'Morampudi Approach' },
  { lat: 17.0110, lng: 81.8124, road: 'Morampudi Junction' },
];

export interface PilotSeedRecord {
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
  photoUrl: string;
  source: HazardSource;
  aiConfidence: number;
  aiSummary: string;
  verificationCount: number;
}

// 9 illustrative Rajamahendravaram pilot hazards (kept <= 10 docs for quota-safe one-time seeding)
export const PILOT_SEED_HAZARDS: PilotSeedRecord[] = [
  {
    id: 'rjy_pothole_01',
    type: 'pothole',
    severity: 'critical',
    status: 'verified',
    title: 'Deep crater near Kambala Cheruvu East turn',
    description: 'Roughly 1.2m wide deep asphalt cavity in the left two-wheeler lane. High accident risk after dusk.',
    area: 'Kambala Cheruvu',
    roadName: 'Kambala Cheruvu Circle',
    lat: 17.0033,
    lng: 81.7918,
    photoUrl: '/src/assets/images/hazard_deep_pothole_1798619638009.jpg',
    source: 'ai_camera',
    aiConfidence: 94,
    aiSummary: 'Deep broken-edge pothole exposing coarse aggregate across primary lane.',
    verificationCount: 7,
  },
  {
    id: 'rjy_water_02',
    type: 'water_pothole',
    severity: 'high',
    status: 'verified',
    title: 'Submerged pothole outside Kotipalli gate',
    description: 'Persistent drainage overflow hides the pothole depth. Motorcycles lose balance during peak bus traffic.',
    area: 'Kotipalli Bus Stand',
    roadName: 'Main Road near Kotipalli Bus Stand',
    lat: 17.0039,
    lng: 81.7871,
    photoUrl: '/src/assets/images/hazard_water_pothole_1798619639823.jpg',
    source: 'ai_camera',
    aiConfidence: 91,
    aiSummary: 'Standing water concealing road cavity near curb with high splash hazard.',
    verificationCount: 6,
  },
  {
    id: 'rjy_breaker_03',
    type: 'speed_breaker',
    severity: 'medium',
    status: 'verified',
    title: 'Unmarked speed breaker at Danavaipeta school zone',
    description: 'White reflective paint is completely worn off. Steep ramp angle shocks two-wheelers at normal speed.',
    area: 'Danavaipeta',
    roadName: 'Danavaipeta Main Road',
    lat: 17.0063,
    lng: 81.7955,
    photoUrl: '/src/assets/images/hazard_speed_breaker_1798619639351.jpg',
    source: 'manual',
    aiConfidence: 87,
    aiSummary: 'Wide asphalt hump with faded paint stripes and no advance sign.',
    verificationCount: 5,
  },
  {
    id: 'rjy_damage_04',
    type: 'road_damage',
    severity: 'high',
    status: 'pending',
    title: 'Alligator cracking along AV Appa Rao Road',
    description: 'Long stretch of loose gravel and broken tar edges spanning nearly 25 meters toward Morampudi.',
    area: 'Danavaipeta',
    roadName: 'AV Appa Rao Road',
    lat: 17.0087,
    lng: 81.8012,
    photoUrl: '/src/assets/images/hazard_road_damage_1798619642043.jpg',
    source: 'ai_camera',
    aiConfidence: 89,
    aiSummary: 'Severe surface fatigue cracking with loose aggregate along shoulder.',
    verificationCount: 3,
  },
  {
    id: 'rjy_pothole_05',
    type: 'pothole',
    severity: 'critical',
    status: 'pending',
    title: 'Broken culvert patch before Morampudi flyover',
    description: 'Sharp vertical edge drop on the inner approach lane. Multiple auto-rickshaws forced to swerve.',
    area: 'Morampudi',
    roadName: 'Morampudi Junction',
    lat: 17.0103,
    lng: 81.8091,
    photoUrl: '/src/assets/images/hazard_deep_pothole_1798619638009.jpg',
    source: 'sensor_demo',
    aiConfidence: 84,
    aiSummary: 'High-impact vertical depression detected from repeated suspension jolts.',
    verificationCount: 4,
  },
  {
    id: 'rjy_water_06',
    type: 'water_pothole',
    severity: 'high',
    status: 'pending',
    title: 'Monsoon water-logging near Tadithota curve',
    description: 'Deep rut fills completely after brief rain, creating concealed drop for scooters turning east.',
    area: 'Tadithota',
    roadName: 'Tadithota Main Road',
    lat: 16.9968,
    lng: 81.7931,
    photoUrl: '/src/assets/images/hazard_water_pothole_1798619639823.jpg',
    source: 'manual',
    aiConfidence: 82,
    aiSummary: 'Water-covered depression obscuring asphalt edge near junction.',
    verificationCount: 2,
  },
  {
    id: 'rjy_damage_07',
    type: 'road_damage',
    severity: 'medium',
    status: 'fixed',
    title: 'Resurfaced lane edge at Gokavaram bus depot',
    description: 'Previously crumbled bitumen repaired with cold-mix patch by municipal road crew.',
    area: 'Gokavaram',
    roadName: 'Gokavaram Bus Stand Road',
    lat: 17.0019,
    lng: 81.7796,
    photoUrl: '/src/assets/images/hazard_road_damage_1798619642043.jpg',
    source: 'manual',
    aiConfidence: 80,
    aiSummary: 'Repaired edge section; alerts deactivated for riders.',
    verificationCount: 5,
  },
  {
    id: 'rjy_breaker_08',
    type: 'speed_breaker',
    severity: 'low',
    status: 'fixed',
    title: 'Repainted speed hump at Lalacheruvu arch',
    description: 'Fresh thermoplastic warning stripes applied following community reports.',
    area: 'Lalacheruvu',
    roadName: 'Lalacheruvu Center',
    lat: 17.0185,
    lng: 81.8012,
    photoUrl: '/src/assets/images/hazard_speed_breaker_1798619639351.jpg',
    source: 'manual',
    aiConfidence: 76,
    aiSummary: 'Speed breaker now properly marked with high-visibility paint.',
    verificationCount: 4,
  },
  {
    id: 'rjy_pothole_09',
    type: 'pothole',
    severity: 'high',
    status: 'pending',
    title: 'Twin pothole cluster near Jampeta market',
    description: 'Two adjacent cavities in narrow market lane force riders into oncoming traffic.',
    area: 'Jampeta',
    roadName: 'Jampeta Market Road',
    lat: 16.9992,
    lng: 81.7875,
    photoUrl: '/src/assets/images/hazard_deep_pothole_1798619638009.jpg',
    source: 'ai_camera',
    aiConfidence: 90,
    aiSummary: 'Clustered asphalt depressions affecting both narrow lane margins.',
    verificationCount: 3,
  },
];
