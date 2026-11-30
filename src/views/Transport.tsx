import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { actions, useDb } from '../data/store';
import type { Route, TransportData, TransportSettings } from '../data/transport';
import { evaluate, solve, type PlanEval } from '../lib/routing';
import { GoodPill, WarnPill } from '../components/ui';

// Categorical slots, fixed per vehicle (colour follows the vehicle, not the rank).
const SLOTS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const colorFor = (t: TransportData, vehicleId: string) => SLOTS[t.vehicles.findIndex((v) => v.id === vehicleId) % SLOTS.length];

const kes = (n: number) => `KES ${Math.round(n).toLocaleString('en-KE')}`;
const kesShort = (n: number) => (Math.abs(n) >= 1e6 ? `KES ${(n / 1e6).toFixed(2)}M` : `KES ${Math.round(n / 1000)}k`);
const change = (from: number, to: number) => {
  if (!from) return '';
  const p = Math.round(((to - from) / from) * 100);
  return p === 0 ? 'no change' : `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%`;
};

export function Transport() {
  const db = useDb();
  const t = db.transport;
  const current = useMemo(() => evaluate(t, t.currentRoutes), [t]);
  const solved = useMemo(() => solve(t), [t]);
  const optimised = useMemo(() => evaluate(t, solved.routes), [t, solved]);
  const [view, setView] = useState<'current' | 'optimised'>('optimised');
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<{ lat: number; lng: number } | null>(null);
  const [confirmAdopt, setConfirmAdopt] = useState(false);
  const shown = view === 'current' ? current : optimised;
  const shownRoutes = view === 'current' ? t.currentRoutes : solved.routes;
  const alreadyOptimal = Math.abs(current.costPerDay - optimised.costPerDay) < 1 && !current.unassigned.length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Transport: lean routes</h1>
          <p className="muted">
            {t.stops.filter((s) => s.active).length} pickup points · {current.riders + current.unassigned.reduce((s, x) => s + x.riders, 0)} riders ·{' '}
            {t.vehicles.filter((v) => v.active).length} vehicles available · same learners, same school times
            {t.adoptedAt ? ` · routes last re-planned ${t.adoptedAt}` : ''}
          </p>
        </div>
        <div className="row">
          {!alreadyOptimal && !confirmAdopt && (
            <button className="btn primary" onClick={() => setConfirmAdopt(true)}>
              Adopt optimised routes
            </button>
          )}
          {!alreadyOptimal && confirmAdopt && (
            <>
              <span className="small">Drivers and parents get the new pickup order.</span>
              <button
                className="btn primary"
                onClick={() => {
                  actions.adoptRoutes(solved.routes);
                  setConfirmAdopt(false);
                }}
              >
                Yes, adopt
              </button>
              <button className="btn" onClick={() => setConfirmAdopt(false)}>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      <Kpis current={current} optimised={optimised} t={t} />

      <div className="stack">
        <WasteCard current={current} optimised={optimised} t={t} alreadyOptimal={alreadyOptimal} />
        <div className="card">
          <div className="card-head">
            <div>
              <h2>Routes</h2>
              <p className="muted small">Lines join stops in pickup order. They show sequence, not the road path.</p>
            </div>
            <div className="row">
              <div className="seg" role="group" aria-label="Plan">
                <button aria-pressed={view === 'current'} onClick={() => setView('current')}>
                  Current
                </button>
                <button aria-pressed={view === 'optimised'} onClick={() => setView('optimised')}>
                  Optimised
                </button>
              </div>
              <button className="btn" aria-pressed={adding} onClick={() => setAdding(!adding)} style={adding ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}>
                {adding ? 'Click the map to place it…' : '+ Add pickup point'}
              </button>
            </div>
          </div>
          {solved.problems.length > 0 && view === 'optimised' && (
            <div className="reason" style={{ marginBottom: 8 }}>
              <span aria-hidden>▲</span>
              {solved.problems.join(' ')}
            </div>
          )}
          {view === 'current' && current.unassigned.length > 0 && (
            <div className="reason" style={{ marginBottom: 8 }}>
              <span aria-hidden>▲</span>
              {current.unassigned.map((s) => s.name).join(', ')} {current.unassigned.length > 1 ? 'are' : 'is'} not on any current route. Re-optimise to place
              {current.unassigned.length > 1 ? ' them' : ' it'}.
            </div>
          )}
          <div className="grid grid-2" style={{ alignItems: 'start' }}>
            <div>
              <RouteMap
                t={t}
                routes={shownRoutes}
                adding={adding}
                onPick={(p) => {
                  setPending(p);
                  setAdding(false);
                }}
              />
              {pending && <AddStopForm at={pending} onDone={() => setPending(null)} />}
            </div>
            <RouteList t={t} plan={shown} />
          </div>
        </div>
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <StopsEditor t={t} />
          <SettingsCard t={t} />
        </div>
      </div>
    </>
  );
}

function Kpis({ current: c, optimised: o, t }: { current: PlanEval; optimised: PlanEval; t: TransportData }) {
  const tile = (label: string, value: string, sub: string) => (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="sub">{sub}</div>
    </div>
  );
  const days = t.settings.schoolDaysPerTerm;
  return (
    <div className="kpis">
      {tile('Running cost per term', kesShort(o.costPerTerm), `from ${kesShort(c.costPerTerm)} · ${change(c.costPerTerm, o.costPerTerm)}`)}
      {tile('Fuel per term', kesShort(o.fuelPerDay * days), `${Math.round(o.litresPerDay * days).toLocaleString()} L · from ${kesShort(c.fuelPerDay * days)} · ${change(c.fuelPerDay, o.fuelPerDay)}`)}
      {tile('Km driven per day', `${Math.round(o.kmPerDay)} km`, `from ${Math.round(c.kmPerDay)} km · ${change(c.kmPerDay, o.kmPerDay)}`)}
      {tile('Vehicles on the road', `${o.vehiclesUsed}`, `from ${c.vehiclesUsed} · seats filled ${Math.round((o.riders / Math.max(1, o.seats)) * 100)}% (was ${Math.round((c.riders / Math.max(1, c.seats)) * 100)}%)`)}
      {tile('Longest ride', `${Math.round(o.maxRideMin)} min`, `from ${Math.round(c.maxRideMin)} min · limit ${t.settings.maxRideMin} · average ${Math.round(o.avgRideMin)} min`)}
    </div>
  );
}

function WasteCard({ current: c, optimised: o, t, alreadyOptimal }: { current: PlanEval; optimised: PlanEval; t: TransportData; alreadyOptimal: boolean }) {
  const days = t.settings.schoolDaysPerTerm;
  const rows: [string, string, string][] = [
    ['Extra distance', `${Math.round(c.kmPerDay - o.kmPerDay)} km a day`, `${Math.round((c.kmPerDay - o.kmPerDay) * days).toLocaleString()} km a term not driven`],
    ['Fuel', kes((c.fuelPerDay - o.fuelPerDay) * days) + ' a term', `${Math.round((c.litresPerDay - o.litresPerDay) * days).toLocaleString()} litres saved`],
    ['Idle vehicles and seats', `${c.vehiclesUsed - o.vehiclesUsed} vehicle${c.vehiclesUsed - o.vehiclesUsed === 1 ? '' : 's'} freed`, `empty seats ${c.seats - c.riders} → ${o.seats - o.riders} · ${kes((c.fixedPerDay - o.fixedPerDay) * days)} a term in driver, minder and upkeep`],
    ['Waiting (time on the bus)', `longest ride ${Math.round(c.maxRideMin)} → ${Math.round(o.maxRideMin)} min`, `average ${Math.round(c.avgRideMin)} → ${Math.round(o.avgRideMin)} min`],
  ];
  const over = c.routes.filter((r) => r.overCapacity || r.overRideTime);
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Waste removed by the optimised plan</h2>
          <p className="muted small">
            Same riders, same pickup points. Re-plan when enrolment or pickup points change, or once a term, rather than daily.
          </p>
        </div>
        {alreadyOptimal ? <GoodPill>Current routes are the optimised plan</GoodPill> : <WarnPill>{kes((c.costPerDay - o.costPerDay) * days)} a term on the table</WarnPill>}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 12 }}>
        {rows.map(([k, v, s]) => (
          <div key={k} style={{ borderLeft: '3px solid var(--line)', paddingLeft: 10 }}>
            <div className="muted small">{k}</div>
            <div style={{ fontWeight: 650 }}>{v}</div>
            <div className="muted small">{s}</div>
          </div>
        ))}
      </div>
      {over.length > 0 && (
        <div style={{ marginTop: 12 }}>
          {over.map((r) => (
            <div key={r.vehicle.id} className="reason">
              <span aria-hidden>▲</span>
              Current {r.vehicle.name}:{r.overCapacity ? ` ${r.riders} riders for ${r.vehicle.capacity} seats.` : ''}
              {r.overRideTime ? ` first child rides ${Math.round(r.maxRideMin)} min (limit ${t.settings.maxRideMin}).` : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RouteList({ t, plan }: { t: TransportData; plan: PlanEval }) {
  return (
    <ul className="list">
      {plan.routes.map((r) => {
        const fill = Math.min(1, r.riders / r.vehicle.capacity);
        return (
          <li key={r.vehicle.id} style={{ alignItems: 'flex-start' }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: colorFor(t, r.vehicle.id), marginTop: 4, flexShrink: 0 }} />
            <span className="grow">
              <div className="row" style={{ gap: 6 }}>
                <b>{r.vehicle.name}</b>
                {r.overCapacity && <WarnPill>over capacity</WarnPill>}
                {r.overRideTime && <WarnPill>ride too long</WarnPill>}
              </div>
              <div className="muted small num">
                {r.riders}/{r.vehicle.capacity} seats · {r.km.toFixed(1)} km loop · first pickup rides {Math.round(r.maxRideMin)} min · {kes(r.fuelPerDay)} fuel a day
              </div>
              <div className="bar" style={{ margin: '4px 0', maxWidth: 220 }} aria-hidden>
                <i style={{ width: `${fill * 100}%`, background: colorFor(t, r.vehicle.id) }} />
              </div>
              <div className="small">{r.stops.map((s) => s.name).join(' → ')} → School</div>
            </span>
          </li>
        );
      })}
      {t.vehicles
        .filter((v) => !plan.routes.some((r) => r.vehicle.id === v.id))
        .map((v) => (
          <li key={v.id}>
            <span style={{ width: 12, height: 12, borderRadius: 3, border: '1px dashed var(--axis)', flexShrink: 0 }} />
            <span className="grow muted small">
              <b>{v.name}</b>: not needed on this plan{v.active ? ' (spare, or sell or hire it out)' : ' (marked unavailable)'}
            </span>
          </li>
        ))}
    </ul>
  );
}

function AddStopForm({ at, onDone }: { at: { lat: number; lng: number }; onDone: () => void }) {
  const [name, setName] = useState('');
  const [riders, setRiders] = useState(4);
  return (
    <form
      className="row"
      style={{ marginTop: 10, alignItems: 'flex-end' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || riders < 1) return;
        actions.addStop({ name: name.trim(), lat: at.lat, lng: at.lng, riders: Math.round(riders) });
        onDone();
      }}
    >
      <div className="field" style={{ margin: 0, flex: '1 1 160px' }}>
        <label htmlFor="new-stop-name">New pickup point</label>
        <input id="new-stop-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Estate or landmark" />
      </div>
      <div className="field" style={{ margin: 0, width: 90 }}>
        <label htmlFor="new-stop-riders">Riders</label>
        <input id="new-stop-riders" type="number" min={1} max={60} value={riders} onChange={(e) => setRiders(Number(e.target.value) || 0)} />
      </div>
      <button className="btn primary" type="submit" disabled={!name.trim() || riders < 1}>
        Add
      </button>
      <button className="btn" type="button" onClick={onDone}>
        Cancel
      </button>
    </form>
  );
}

function RouteMap({ t, routes, adding, onPick }: { t: TransportData; routes: Route[]; adding: boolean; onPick: (p: { lat: number; lng: number }) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const addingRef = useRef(adding);
  addingRef.current = adding;
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).setView([t.school.lat, t.school.lng], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (!addingRef.current) return;
      pickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const g = layer.current;
    const m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    const byId = new Map(t.stops.map((s) => [s.id, s]));
    const onRoute = new Map<string, string>();
    const school: L.LatLngTuple = [t.school.lat, t.school.lng];
    for (const r of routes) {
      const stops = r.stopIds.map((id) => byId.get(id)).filter((s) => s && s.active && s.riders > 0) as typeof t.stops;
      if (!stops.length) continue;
      const color = colorFor(t, r.vehicleId);
      const v = t.vehicles.find((x) => x.id === r.vehicleId)!;
      stops.forEach((s) => onRoute.set(s.id, r.vehicleId));
      L.polyline([...stops.map((s) => [s.lat, s.lng] as L.LatLngTuple), school], { color, weight: 3, opacity: 0.9 })
        .bindTooltip(v.name, { sticky: true })
        .addTo(g);
    }
    const bounds = L.latLngBounds([school]);
    for (const s of t.stops.filter((x) => x.active && x.riders > 0)) {
      const vid = onRoute.get(s.id);
      const v = vid ? t.vehicles.find((x) => x.id === vid) : undefined;
      bounds.extend([s.lat, s.lng]);
      L.circleMarker([s.lat, s.lng], {
        radius: 4 + Math.sqrt(s.riders) * 1.6,
        color: '#ffffff',
        weight: 2,
        fillColor: vid ? colorFor(t, vid) : '#8a8f98',
        fillOpacity: 1,
      })
        .bindTooltip(`<b>${s.name}</b><br>${s.riders} learners<br>${v ? v.name : 'Not on a route'}`)
        .addTo(g);
    }
    L.marker(school, {
      icon: L.divIcon({
        className: '',
        html: '<div style="background:#191919;color:#fff;font:600 11px system-ui;padding:3px 6px;border-radius:6px;border:2px solid #fff;white-space:nowrap">School</div>',
        iconSize: [54, 22],
        iconAnchor: [27, 11],
      }),
    })
      .bindTooltip(t.school.name)
      .addTo(g);
    m.fitBounds(bounds, { padding: [20, 20] });
  }, [t, routes]);

  return <div ref={el} style={{ height: 460, borderRadius: 8, overflow: 'hidden', cursor: adding ? 'crosshair' : undefined, zIndex: 0, position: 'relative' }} />;
}

function StopsEditor({ t }: { t: TransportData }) {
  const [open, setOpen] = useState(false);
  const stops = [...t.stops].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Pickup points</h2>
          <p className="muted small">Change riders or switch a point off (for example, a family moved) and the optimised plan updates.</p>
        </div>
        <button className="btn" onClick={() => setOpen(!open)}>
          {open ? 'Hide' : `Edit ${stops.length} points`}
        </button>
      </div>
      {open && (
        <table className="heat" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>Pickup point</th>
              <th className="c">Riders</th>
              <th className="c">In use</th>
            </tr>
          </thead>
          <tbody>
            {stops.map((s) => (
              <tr key={s.id}>
                <td className="small" style={{ color: s.active ? undefined : 'var(--ink-2)' }}>
                  {s.name}
                </td>
                <td style={{ textAlign: 'center' }}>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={s.riders}
                    aria-label={`Riders at ${s.name}`}
                    onChange={(e) => actions.updateStop(s.id, { riders: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })}
                    style={{ width: 64, minHeight: 34, borderRadius: 6, border: '1px solid var(--line)', background: 'var(--surface)', textAlign: 'center' }}
                  />
                </td>
                <td style={{ textAlign: 'center' }}>
                  <input type="checkbox" checked={s.active} aria-label={`${s.name} in use`} onChange={(e) => actions.updateStop(s.id, { active: e.target.checked })} style={{ width: 20, height: 20 }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function SettingsCard({ t }: { t: TransportData }) {
  const num = (key: keyof TransportSettings, label: string, step = 1) => (
    <div className="field" style={{ marginBottom: 10 }}>
      <label htmlFor={key}>{label}</label>
      <input
        id={key}
        type="number"
        step={step}
        value={t.settings[key]}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v > 0) actions.updateSettings({ [key]: v });
        }}
      />
    </div>
  );
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Assumptions</h2>
          <p className="muted small">Sample values: replace them with the school's own figures.</p>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '0 12px' }}>
        {num('dieselPrice', 'Diesel, KES per litre')}
        {num('vehicleDayCost', 'Cost per vehicle per day (KES)', 100)}
        {num('maxRideMin', 'Longest acceptable ride (min)', 5)}
        {num('speedKmh', 'Average speed (km/h)')}
        {num('roadFactor', 'Road km per straight-line km', 0.05)}
        {num('schoolDaysPerTerm', 'School days per term')}
      </div>
      <div className="group-title" style={{ marginTop: 6 }}>
        Fleet
      </div>
      <ul className="list">
        {t.vehicles.map((v) => (
          <li key={v.id}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: colorFor(t, v.id) }} />
            <span className="grow small">
              {v.name} · {v.kmPerLitre} km/L
            </span>
            <label className="small row" style={{ gap: 6 }}>
              <input type="checkbox" checked={v.active} onChange={(e) => actions.updateVehicle(v.id, { active: e.target.checked })} style={{ width: 18, height: 18 }} />
              Available
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
