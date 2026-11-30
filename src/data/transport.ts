// SAMPLE transport data: one school in Buruburu (Eastlands, Nairobi), 26 pickup points, 6 vehicles,
// and the "as-is" routes that grew up over time. Locations are neighbourhood
// centres, not real addresses.

export interface Stop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  riders: number;
  active: boolean;
}

export interface Vehicle {
  id: string;
  name: string;
  capacity: number;
  kmPerLitre: number;
  active: boolean;
}

export interface Route {
  vehicleId: string;
  stopIds: string[];
}

export interface TransportSettings {
  dieselPrice: number; // KES per litre
  vehicleDayCost: number; // KES per vehicle per day: driver, minder, maintenance, insurance
  maxRideMin: number; // longest acceptable ride for any learner
  speedKmh: number; // average road speed at school-run times
  roadFactor: number; // road km per straight-line km
  dwellMin: number; // minutes per stop
  runsPerDay: number; // morning + afternoon
  schoolDaysPerTerm: number;
  arriveMin: number; // morning arrival at school, minutes after midnight
}

export interface TransportData {
  school: { name: string; lat: number; lng: number };
  stops: Stop[];
  vehicles: Vehicle[];
  currentRoutes: Route[];
  settings: TransportSettings;
  adoptedAt?: string;
}

const S: [string, number, number, number][] = [
  ['Buruburu Phase 1', -1.2835, 36.8735, 7],
  ['Harambee Estate', -1.2935, 36.8695, 5],
  ['Jogoo Road', -1.2955, 36.8615, 4],
  ['Eastleigh', -1.2745, 36.8515, 5],
  ['Kariobangi South', -1.2665, 36.8835, 6],
  ['Dandora', -1.2515, 36.9005, 4],
  ['Umoja I', -1.2835, 36.8985, 8],
  ['Umoja II', -1.2795, 36.9065, 7],
  ['Innercore', -1.2765, 36.9105, 5],
  ['Komarock', -1.2685, 36.9155, 6],
  ['Kayole', -1.2755, 36.9255, 6],
  ['Saika', -1.2705, 36.9355, 4],
  ['Donholm', -1.2965, 36.8925, 8],
  ['Greenspan', -1.2925, 36.9005, 5],
  ['Savannah', -1.2995, 36.9055, 5],
  ['Pipeline', -1.3105, 36.8885, 7],
  ['Fedha', -1.3125, 36.8975, 6],
  ['Tassia', -1.3165, 36.9085, 5],
  ['Nyayo Embakasi', -1.3155, 36.9185, 5],
  ['Embakasi Village', -1.3225, 36.9005, 4],
  ['Imara Daima', -1.3245, 36.8715, 6],
  ['South B', -1.3085, 36.8375, 6],
  ['South C', -1.3205, 36.8255, 5],
  ['Utawala', -1.2905, 36.9655, 7],
  ['Ruai', -1.2715, 36.9905, 4],
  ['Syokimau', -1.3605, 36.9305, 4],
];

const id = (name: string) => 'stp-' + name.toLowerCase().replace(/[^a-z]+/g, '-');

// As-is routes: each grew one family at a time, so they overlap and zigzag.
const AS_IS: [string, string[]][] = [
  ['veh-1', ['Utawala', 'Ruai', 'Saika', 'Komarock', 'Dandora', 'Innercore', 'Umoja II']],
  ['veh-2', ['Syokimau', 'Imara Daima', 'Embakasi Village', 'Nyayo Embakasi', 'Tassia', 'Fedha']],
  ['veh-3', ['South C', 'South B', 'Jogoo Road', 'Eastleigh', 'Kariobangi South']],
  ['veh-4', ['Savannah', 'Pipeline', 'Umoja I', 'Greenspan', 'Donholm']],
  ['veh-5', ['Kayole', 'Buruburu Phase 1']],
  ['veh-6', ['Harambee Estate']],
];

export function seedTransport(): TransportData {
  return {
    school: { name: 'Sample Academy', lat: -1.2869, lng: 36.879 },
    stops: S.map(([name, lat, lng, riders]) => ({ id: id(name), name, lat, lng, riders, active: true })),
    vehicles: [
      { id: 'veh-1', name: 'Bus 1 (51-seater)', capacity: 51, kmPerLitre: 3.6, active: true },
      { id: 'veh-2', name: 'Bus 2 (33-seater)', capacity: 33, kmPerLitre: 5, active: true },
      { id: 'veh-3', name: 'Bus 3 (33-seater)', capacity: 33, kmPerLitre: 5, active: true },
      { id: 'veh-4', name: 'Bus 4 (33-seater)', capacity: 33, kmPerLitre: 5, active: true },
      { id: 'veh-5', name: 'Van 5 (14-seater)', capacity: 14, kmPerLitre: 9, active: true },
      { id: 'veh-6', name: 'Van 6 (14-seater)', capacity: 14, kmPerLitre: 9, active: true },
    ],
    currentRoutes: AS_IS.map(([vehicleId, names]) => ({ vehicleId, stopIds: names.map(id) })),
    settings: {
      dieselPrice: 170,
      vehicleDayCost: 3500,
      maxRideMin: 75,
      speedKmh: 24,
      roadFactor: 1.4,
      dwellMin: 1.5,
      runsPerDay: 2,
      schoolDaysPerTerm: 65,
      arriveMin: 7 * 60 + 15,
    },
  };
}
