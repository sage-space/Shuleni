// SAMPLE transport data: one school in Nairobi, 28 pickup points, 6 vehicles,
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
  ['Kilimani', -1.29, 36.785, 6],
  ['Yaya', -1.293, 36.788, 4],
  ['Hurlingham', -1.296, 36.798, 5],
  ['Upper Hill', -1.299, 36.811, 4],
  ['Lavington', -1.278, 36.769, 9],
  ['Valley Arcade', -1.283, 36.765, 6],
  ['James Gichuru', -1.27, 36.765, 5],
  ['Westlands', -1.265, 36.805, 7],
  ['Parklands', -1.26, 36.815, 6],
  ['Spring Valley', -1.248, 36.79, 5],
  ['Loresho', -1.25, 36.76, 6],
  ['Kangemi', -1.265, 36.745, 7],
  ['Mountain View', -1.258, 36.73, 5],
  ['Kawangware', -1.285, 36.748, 8],
  ['Riruta', -1.295, 36.735, 6],
  ['Dagoretti Corner', -1.302, 36.755, 5],
  ['Jamhuri', -1.306, 36.77, 4],
  ['Adams Arcade', -1.3, 36.78, 5],
  ["Lang'ata", -1.33, 36.77, 6],
  ['Karen', -1.32, 36.71, 7],
  ['Karen Hardy', -1.345, 36.73, 4],
  ['South C', -1.32, 36.825, 7],
  ['Nairobi West', -1.308, 36.818, 5],
  ['Madaraka', -1.305, 36.825, 4],
  ['Runda', -1.218, 36.81, 5],
  ['Gigiri', -1.233, 36.805, 4],
  ['Kitisuru', -1.235, 36.77, 5],
  ['Muthaiga', -1.248, 36.83, 4],
];

const id = (name: string) => 'stp-' + name.toLowerCase().replace(/[^a-z]+/g, '-');

// As-is routes: each grew one family at a time, so they overlap and zigzag.
const AS_IS: [string, string[]][] = [
  ['veh-1', ['Kitisuru', 'Runda', 'Gigiri', 'Muthaiga', 'Parklands', 'Spring Valley', 'Westlands', 'Yaya']],
  ['veh-2', ['Kangemi', 'Loresho', 'James Gichuru', 'Lavington', 'Valley Arcade']],
  ['veh-3', ['Karen Hardy', 'Karen', "Lang'ata", 'Riruta', 'Dagoretti Corner']],
  ['veh-4', ['South C', 'Madaraka', 'Nairobi West', 'Upper Hill', 'Hurlingham', 'Kilimani']],
  ['veh-5', ['Kawangware', 'Adams Arcade']],
  ['veh-6', ['Jamhuri', 'Mountain View']],
];

export function seedTransport(): TransportData {
  return {
    school: { name: 'Sample Academy', lat: -1.278, lng: 36.784 },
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
