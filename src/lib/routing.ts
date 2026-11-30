// Route evaluation and a small capacitated vehicle-routing heuristic:
// Clarke–Wright savings (capacity, fleet and ride-time aware) → 2-opt →
// inter-route relocate. Good for a few dozen stops in the browser; for real
// road distances and larger fleets, swap in OR-Tools behind the same API.

import type { Route, Stop, TransportData, Vehicle } from '../data/transport';

type Pt = { lat: number; lng: number };

export function haversineKm(a: Pt, b: Pt) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export interface RouteEval {
  vehicle: Vehicle;
  stops: Stop[]; // in pickup order (morning)
  riders: number;
  km: number; // one loop: school → stops → school
  maxRideMin: number; // first learner picked up, morning run
  rides: number[]; // minutes on the bus for learners boarding at each stop
  litresPerDay: number;
  fuelPerDay: number;
  costPerDay: number; // fuel + vehicle day cost
  overCapacity: boolean;
  overRideTime: boolean;
}

export interface PlanEval {
  routes: RouteEval[];
  kmPerDay: number;
  litresPerDay: number;
  fuelPerDay: number;
  fixedPerDay: number;
  costPerDay: number;
  costPerTerm: number;
  vehiclesUsed: number;
  seats: number;
  riders: number;
  maxRideMin: number;
  avgRideMin: number;
  unassigned: Stop[];
}

function makeDist(t: TransportData) {
  const f = t.settings.roadFactor;
  return (a: Pt, b: Pt) => haversineKm(a, b) * f;
}

/** Loop length and the ride time of the first learner picked up. */
function loop(t: TransportData, stops: Stop[]) {
  const d = makeDist(t);
  const { speedKmh, dwellMin } = t.settings;
  if (!stops.length) return { km: 0, rideMin: 0, rides: [] as number[] };
  let km = d(t.school, stops[0]);
  for (let i = 1; i < stops.length; i++) km += d(stops[i - 1], stops[i]);
  km += d(stops[stops.length - 1], t.school);
  // Ride time for the learner boarding at stop i: remaining distance to school + dwell at later stops.
  const rides: number[] = [];
  let tail = d(stops[stops.length - 1], t.school);
  for (let i = stops.length - 1; i >= 0; i--) {
    if (i < stops.length - 1) tail += d(stops[i], stops[i + 1]);
    rides[i] = (tail / speedKmh) * 60 + dwellMin * (stops.length - 1 - i);
  }
  return { km, rideMin: rides[0], rides };
}

/** Pickup direction that gives the shorter worst ride (loop length is the same). */
function orient(t: TransportData, stops: Stop[]) {
  const a = loop(t, stops);
  const rev = [...stops].reverse();
  const b = loop(t, rev);
  return b.rideMin < a.rideMin ? rev : stops;
}

export function evaluate(t: TransportData, routes: Route[]): PlanEval {
  const byId = new Map(t.stops.map((s) => [s.id, s]));
  const runs = t.settings.runsPerDay;
  const evals: RouteEval[] = [];
  const rideTimes: { min: number; riders: number }[] = [];
  const assigned = new Set<string>();
  for (const r of routes) {
    const vehicle = t.vehicles.find((v) => v.id === r.vehicleId)!;
    const stops = r.stopIds.map((id) => byId.get(id)).filter((s): s is Stop => !!s && s.active && s.riders > 0);
    stops.forEach((s) => assigned.add(s.id));
    if (!stops.length) continue;
    const l = loop(t, stops);
    stops.forEach((s, i) => rideTimes.push({ min: l.rides[i], riders: s.riders }));
    const riders = stops.reduce((s, x) => s + x.riders, 0);
    const litresPerDay = (l.km * runs) / vehicle.kmPerLitre;
    const fuelPerDay = litresPerDay * t.settings.dieselPrice;
    evals.push({
      vehicle,
      stops,
      riders,
      km: l.km,
      maxRideMin: l.rideMin,
      rides: l.rides,
      litresPerDay,
      fuelPerDay,
      costPerDay: fuelPerDay + t.settings.vehicleDayCost,
      overCapacity: riders > vehicle.capacity,
      overRideTime: l.rideMin > t.settings.maxRideMin,
    });
  }
  const sum = (f: (r: RouteEval) => number) => evals.reduce((s, r) => s + f(r), 0);
  const totalRiders = rideTimes.reduce((s, r) => s + r.riders, 0);
  const costPerDay = sum((r) => r.costPerDay);
  return {
    routes: evals,
    kmPerDay: sum((r) => r.km) * runs,
    litresPerDay: sum((r) => r.litresPerDay),
    fuelPerDay: sum((r) => r.fuelPerDay),
    fixedPerDay: evals.length * t.settings.vehicleDayCost,
    costPerDay,
    costPerTerm: costPerDay * t.settings.schoolDaysPerTerm,
    vehiclesUsed: evals.length,
    seats: sum((r) => r.vehicle.capacity),
    riders: sum((r) => r.riders),
    maxRideMin: Math.max(0, ...evals.map((r) => r.maxRideMin)),
    avgRideMin: totalRiders ? rideTimes.reduce((s, r) => s + r.min * r.riders, 0) / totalRiders : 0,
    unassigned: t.stops.filter((s) => s.active && s.riders > 0 && !assigned.has(s.id)),
  };
}

export interface SolveResult {
  routes: Route[];
  /** Empty when every constraint is met. */
  problems: string[];
}

export function solve(t: TransportData): SolveResult {
  const stops = t.stops.filter((s) => s.active && s.riders > 0);
  const fleet = t.vehicles.filter((v) => v.active).sort((a, b) => b.capacity - a.capacity);
  const caps = fleet.map((v) => v.capacity);
  const d = makeDist(t);
  const maxRide = t.settings.maxRideMin;
  const demand = (r: Stop[]) => r.reduce((s, x) => s + x.riders, 0);
  const ride = (r: Stop[]) => loop(t, orient(t, r)).rideMin;
  const len = (r: Stop[]) => loop(t, r).km;

  const problems: string[] = [];
  const tooBig = stops.filter((s) => s.riders > (caps[0] ?? 0));
  if (tooBig.length) problems.push(`${tooBig.map((s) => s.name).join(', ')} has more riders than the largest vehicle.`);

  // Can the largest routes still be matched to the largest vehicles?
  const fits = (demands: number[]) => {
    const ds = [...demands].sort((a, b) => b - a);
    for (let k = 0; k < Math.min(ds.length, caps.length); k++) if (ds[k] > caps[k]) return false;
    return true;
  };

  // 1. Clarke–Wright savings.
  let routes: Stop[][] = stops.map((s) => [s]);
  const savings: { i: Stop; j: Stop; s: number }[] = [];
  for (let a = 0; a < stops.length; a++)
    for (let b = a + 1; b < stops.length; b++) {
      const i = stops[a], j = stops[b];
      savings.push({ i, j, s: d(t.school, i) + d(t.school, j) - d(i, j) });
    }
  savings.sort((x, y) => y.s - x.s);
  for (const { i, j } of savings) {
    const ri = routes.find((r) => r.includes(i))!;
    const rj = routes.find((r) => r.includes(j))!;
    if (ri === rj) continue;
    const iEnd = ri[ri.length - 1] === i, iStart = ri[0] === i;
    const jEnd = rj[rj.length - 1] === j, jStart = rj[0] === j;
    let merged: Stop[] | null = null;
    if (iEnd && jStart) merged = [...ri, ...rj];
    else if (jEnd && iStart) merged = [...rj, ...ri];
    else if (iEnd && jEnd) merged = [...ri, ...[...rj].reverse()];
    else if (iStart && jStart) merged = [...[...ri].reverse(), ...rj];
    if (!merged) continue;
    const rest = routes.filter((r) => r !== ri && r !== rj);
    if (!fits([...rest.map(demand), demand(merged)])) continue;
    if (ride(merged) > maxRide) continue;
    routes = [...rest, merged];
  }

  // 2. 2-opt within each route.
  const twoOpt = (r: Stop[]) => {
    let best = r, bestLen = len(r), improved = true;
    while (improved) {
      improved = false;
      for (let a = 0; a < best.length - 1; a++)
        for (let b = a + 1; b < best.length; b++) {
          const cand = [...best.slice(0, a), ...best.slice(a, b + 1).reverse(), ...best.slice(b + 1)];
          const cl = len(cand);
          if (cl < bestLen - 1e-9) {
            best = cand;
            bestLen = cl;
            improved = true;
          }
        }
    }
    return best;
  };
  routes = routes.map(twoOpt);

  // 3. Relocate single stops between routes while the total shrinks.
  for (let pass = 0; pass < 20; pass++) {
    let moved = false;
    for (const s of stops) {
      const from = routes.find((r) => r.includes(s))!;
      const fromLess = from.filter((x) => x !== s);
      const base = len(from);
      let best: { to: number; route: Stop[]; gain: number } | null = null;
      routes.forEach((to, ti) => {
        if (to === from) return;
        for (let p = 0; p <= to.length; p++) {
          const cand = [...to.slice(0, p), s, ...to.slice(p)];
          const gain = base + len(to) - len(fromLess) - len(cand);
          if (gain <= 1e-6 || (best && gain <= best.gain)) continue;
          const others = routes.filter((r) => r !== from && r !== to);
          const ds = [...others.map(demand), demand(cand), ...(fromLess.length ? [demand(fromLess)] : [])];
          if (!fits(ds) || ride(cand) > maxRide) continue;
          best = { to: ti, route: cand, gain };
        }
      });
      if (best) {
        const b = best as { to: number; route: Stop[]; gain: number };
        const target = routes[b.to];
        routes = routes.map((r) => (r === target ? twoOpt(b.route) : r === from ? fromLess : r)).filter((r) => r.length);
        moved = true;
      }
    }
    if (!moved) break;
  }

  // 4. Retire a vehicle when the other routes can absorb its stops and the
  //    extra fuel costs less than running that vehicle for a day.
  const fuelPerKm = (t.settings.runsPerDay * t.settings.dieselPrice) / 5;
  for (let guard = 0; guard < fleet.length; guard++) {
    let retired = false;
    for (const victim of [...routes].sort((a, b) => demand(a) - demand(b))) {
      let others = routes.filter((r) => r !== victim);
      let added = -len(victim);
      let ok = true;
      for (const s of [...victim].sort((a, b) => b.riders - a.riders)) {
        let best: { ri: number; route: Stop[]; cost: number } | null = null;
        others.forEach((to, ri) => {
          for (let p = 0; p <= to.length; p++) {
            const cand = [...to.slice(0, p), s, ...to.slice(p)];
            const cost = len(cand) - len(to);
            if (best && cost >= best.cost) continue;
            const ds = others.map((r, k) => (k === ri ? demand(cand) : demand(r)));
            if (!fits(ds) || ride(cand) > maxRide) continue;
            best = { ri, route: cand, cost };
          }
        });
        if (!best) {
          ok = false;
          break;
        }
        const b = best as { ri: number; route: Stop[]; cost: number };
        added += b.cost;
        others = others.map((r, k) => (k === b.ri ? b.route : r));
      }
      if (ok && added * fuelPerKm < t.settings.vehicleDayCost) {
        routes = others.map(twoOpt);
        retired = true;
        break;
      }
    }
    if (!retired) break;
  }

  if (routes.length > fleet.length)
    problems.push(`Needs ${routes.length} vehicles but only ${fleet.length} are available: relax the ride-time limit or add a vehicle.`);

  // 5. Biggest route first, each takes the smallest vehicle it fits.
  const free = [...fleet].sort((a, b) => a.capacity - b.capacity);
  const out: Route[] = [];
  for (const r of [...routes].sort((a, b) => demand(b) - demand(a))) {
    const k = free.findIndex((v) => v.capacity >= demand(r));
    const v = k >= 0 ? free.splice(k, 1)[0] : free.pop();
    if (!v) break;
    out.push({ vehicleId: v.id, stopIds: orient(t, r).map((s) => s.id) });
  }
  return { routes: out, problems };
}
