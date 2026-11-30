import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { actions, useDb } from '../data/store';
import type { Route, TransportData, TransportSettings } from '../data/transport';
import { evaluate, solve, type PlanEval, type RouteEval } from '../lib/routing';
import { GoodPill, WarnPill } from '../components/ui';

// Categorical slots, fixed per vehicle (colour follows the vehicle, not the rank).
const SLOTS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const colorFor = (t: TransportData, vehicleId: string) => SLOTS[t.vehicles.findIndex((v) => v.id === vehicleId) % SLOTS.length];

const kes = (n: number) => `KES ${Math.round(n).toLocaleString('en-KE')}`;
const kesShort = (n: number) => (Math.abs(n) >= 1e6 ? `KES ${(n / 1e6).toFixed(2)}M` : `KES ${Math.round(n / 1000)}k`);
const clock = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};
const pctChange = (from: number, to: number) => (from ? Math.round(((to - from) / from) * 100) : 0);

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
  const days = t.settings.schoolDaysPerTerm;
  const saving = (current.costPerDay - optimised.costPerDay) * days;
  const riders = current.riders + current.unassigned.reduce((s, x) => s + x.riders, 0);
  const broken = current.routes.filter((r) => r.overCapacity || r.overRideTime);

  return (
    <>
      <section className="hero">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="eyebrow">
            Transport · {riders} children · {t.stops.filter((s) => s.active).length} pickup points · {t.vehicles.filter((v) => v.active).length} vehicles
          </div>
          {alreadyOptimal ? (
            <>
              <h1>
                Your routes are lean. <em>Every shilling is working.</em>
              </h1>
              <p className="lead">
                Re-plan when families move or join, or once a term. Shuleni will tell you the moment a change makes it worth it.
                {t.adoptedAt ? ` Routes last re-planned ${t.adoptedAt}.` : ''}
              </p>
            </>
          ) : (
            <>
              <h1>
                Same children. Same school bell. <em>{kesShort(saving)} less this term.</em>
              </h1>
              <p className="lead">
                Your buses would drive {Math.round(current.kmPerDay - optimised.kmPerDay)} km less every day,{' '}
                {current.vehiclesUsed - optimised.vehiclesUsed > 0 ? `${current.vehiclesUsed - optimised.vehiclesUsed} vehicle comes off the road, ` : ''}and no
                child rides longer than {Math.round(optimised.maxRideMin)} minutes.
              </p>
              <div className="row" style={{ marginTop: 18 }}>
                {!confirmAdopt ? (
                  <button className="btn light" onClick={() => setConfirmAdopt(true)}>
                    Adopt the new routes
                  </button>
                ) : (
                  <>
                    <button
                      className="btn light"
                      onClick={() => {
                        actions.adoptRoutes(solved.routes);
                        setConfirmAdopt(false);
                      }}
                    >
                      Yes, adopt from next week
                    </button>
                    <button className="btn" style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }} onClick={() => setConfirmAdopt(false)}>
                      Cancel
                    </button>
                    <span className="small" style={{ color: 'var(--band-ink-2)' }}>
                      Drivers get new sheets; parents get their new pickup time.
                    </span>
                  </>
                )}
              </div>
            </>
          )}
        </div>
        <Compare c={current} o={optimised} days={days} />
      </section>

      {broken.length > 0 && !alreadyOptimal && (
        <div className="card" style={{ borderColor: 'var(--warn)', marginBottom: 16 }}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <span className="pill warn">▲ Safety</span>
            <div className="grow">
              <b>Today's routes break your own rules.</b>{' '}
              {broken
                .map((r) =>
                  r.overRideTime
                    ? `On ${r.vehicle.name.split(' (')[0]}, the first child rides ${Math.round(r.maxRideMin)} minutes (your limit is ${t.settings.maxRideMin}).`
                    : `${r.vehicle.name.split(' (')[0]} carries ${r.riders} children in ${r.vehicle.capacity} seats.`,
                )
                .join(' ')}{' '}
              The new plan fixes both.
            </div>
          </div>
        </div>
      )}

      <div className="stack">
        <div className="card">
          <div className="card-head">
            <div>
              <h2>{view === 'current' ? 'How the buses run today' : 'The new routes'}</h2>
              <p className="muted small">Lines join stops in pickup order: the sequence, not the exact road. Times are the morning run.</p>
            </div>
            <div className="row">
              <div className="seg" role="group" aria-label="Plan">
                <button aria-pressed={view === 'current'} onClick={() => setView('current')}>
                  Today
                </button>
                <button aria-pressed={view === 'optimised'} onClick={() => setView('optimised')}>
                  New routes
                </button>
              </div>
              <button className="btn" aria-pressed={adding} onClick={() => setAdding(!adding)} style={adding ? { borderColor: 'var(--brand)', color: 'var(--brand-text)' } : undefined}>
                {adding ? 'Tap the map to place it…' : '+ New family'}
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
              {current.unassigned.map((s) => s.name).join(', ')} {current.unassigned.length > 1 ? 'are' : 'is'} not on any bus today. The new routes place
              {current.unassigned.length > 1 ? ' them' : ' it'}.
            </div>
          )}
          <div className="grid grid-2" style={{ alignItems: 'start' }}>
            <div style={{ position: 'sticky', top: 12 }}>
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
        <div className="card" style={{ background: 'var(--brand-soft)', borderColor: 'transparent' }}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <span className="pill brand">Next</span>
            <div className="grow">
              <h2 style={{ marginBottom: 4 }}>Share routes with neighbouring schools</h2>
              <p className="muted">
                Every morning, buses from several schools drive the same estates with one or two children each. Pooling those runs with
                nearby schools takes more vehicles off the road, cuts everyone's fuel bill, and eases the school-run traffic.
              </p>
            </div>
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

function Compare({ c, o, days }: { c: PlanEval; o: PlanEval; days: number }) {
  const rows: { k: string; sub: string; a: number; b: number; fmt: (n: number) => string }[] = [
    { k: 'Running cost', sub: 'per term, fuel + vehicles', a: c.costPerTerm, b: o.costPerTerm, fmt: kesShort },
    { k: 'Fuel', sub: 'per term', a: c.fuelPerDay * days, b: o.fuelPerDay * days, fmt: kesShort },
    { k: 'Distance', sub: 'per day', a: c.kmPerDay, b: o.kmPerDay, fmt: (n) => `${Math.round(n)} km` },
    { k: 'Vehicles', sub: 'on the road', a: c.vehiclesUsed, b: o.vehiclesUsed, fmt: (n) => `${n}` },
    { k: 'Longest ride', sub: 'first child on', a: c.maxRideMin, b: o.maxRideMin, fmt: (n) => `${Math.round(n)} min` },
  ];
  return (
    <div className="cmp" style={{ position: 'relative', zIndex: 1 }}>
      {rows.map((r) => {
        const max = Math.max(r.a, r.b) || 1;
        const d = pctChange(r.a, r.b);
        return (
          <div key={r.k} style={{ display: 'contents' }}>
            <div className="k">
              {r.k}
              <small>{r.sub}</small>
            </div>
            <div className="bars" title={`Today ${r.fmt(r.a)} → new ${r.fmt(r.b)}`}>
              <i style={{ width: `${(r.a / max) * 100}%`, background: 'rgba(255,255,255,0.28)' }} />
              <i style={{ width: `${(r.b / max) * 100}%`, background: '#ffd27a' }} />
            </div>
            <div className="delta">
              {r.fmt(r.b)}
              <div className="small" style={{ fontWeight: 600, color: 'var(--band-ink-2)' }}>
                {d === 0 ? 'same' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}%`}
              </div>
            </div>
          </div>
        );
      })}
      <div className="legend" style={{ gridColumn: '1 / -1', color: 'var(--band-ink-2)' }}>
        <span>
          <span className="sw" style={{ background: 'rgba(255,255,255,0.28)' }} />
          Today
        </span>
        <span>
          <span className="sw" style={{ background: '#ffd27a' }} />
          New routes
        </span>
      </div>
    </div>
  );
}

function RouteCard({ t, r }: { t: TransportData; r: RouteEval }) {
  const [open, setOpen] = useState(false);
  const { arriveMin, speedKmh, dwellMin } = t.settings;
  const loopMin = (r.km / speedKmh) * 60 + dwellMin * (r.stops.length - 1);
  const fill = Math.min(1, r.riders / r.vehicle.capacity);
  const color = colorFor(t, r.vehicle.id);
  return (
    <li style={{ alignItems: 'flex-start', display: 'block' }}>
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <span style={{ width: 12, height: 12, borderRadius: 4, background: color, marginTop: 5, flexShrink: 0 }} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <b>{r.vehicle.name}</b>
            {r.overCapacity && <WarnPill>over capacity</WarnPill>}
            {r.overRideTime && <WarnPill>ride too long</WarnPill>}
          </div>
          <div className="small" style={{ margin: '2px 0 6px' }}>
            Leaves school <b className="num">{clock(arriveMin - loopMin)}</b> · first child on at <b className="num">{clock(arriveMin - r.maxRideMin)}</b> · back{' '}
            <b className="num">{clock(arriveMin)}</b>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <div className="bar" style={{ width: 120 }} aria-hidden>
              <i style={{ width: `${fill * 100}%`, background: color }} />
            </div>
            <span className="muted small num">
              {r.riders}/{r.vehicle.capacity} seats · {r.km.toFixed(1)} km · {kes(r.fuelPerDay)} fuel/day
            </span>
          </div>
          {open ? (
            <div className="sheet">
              {r.stops.map((s, i) => (
                <div key={s.id} style={{ display: 'contents' }}>
                  <span className="t">{clock(arriveMin - r.rides[i])}</span>
                  <span className="s">
                    {s.name} · {s.riders} children
                  </span>
                </div>
              ))}
              <span className="t">{clock(arriveMin)}</span>
              <span className="s">
                <b style={{ color: 'var(--ink)' }}>School</b>
              </span>
            </div>
          ) : (
            <div className="small muted" style={{ marginTop: 6 }}>
              {r.stops.map((s) => s.name).join(' → ')} → School
            </div>
          )}
          <button className="linkbtn small" style={{ color: 'var(--brand-text)', marginTop: 6, fontWeight: 650 }} onClick={() => setOpen(!open)}>
            {open ? 'Hide driver sheet' : 'Driver sheet with pickup times'}
          </button>
        </div>
      </div>
    </li>
  );
}

function RouteList({ t, plan }: { t: TransportData; plan: PlanEval }) {
  return (
    <ul className="list">
      {plan.routes.map((r) => (
        <RouteCard key={r.vehicle.id} t={t} r={r} />
      ))}
      {t.vehicles
        .filter((v) => !plan.routes.some((r) => r.vehicle.id === v.id))
        .map((v) => (
          <li key={v.id}>
            <span style={{ width: 12, height: 12, borderRadius: 4, border: '1px dashed var(--axis)', flexShrink: 0 }} />
            <span className="grow small">
              <b>{v.name}</b> <span className="muted">stays home: {v.active ? 'keep as a spare, or hire it out' : 'marked unavailable'}</span>
            </span>
            {v.active && <GoodPill>{kes(t.settings.vehicleDayCost * t.settings.schoolDaysPerTerm)} a term</GoodPill>}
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
          <h2>Families and pickup points</h2>
          <p className="muted small">A family moved or joined? Change it here and the new routes update instantly.</p>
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
          <h2>Your numbers</h2>
          <p className="muted small">Sample values. Put in your own and every figure on this page follows.</p>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '0 12px' }}>
        {num('dieselPrice', 'Diesel, KES per litre')}
        {num('vehicleDayCost', 'Cost per vehicle per day (KES)', 100)}
        {num('maxRideMin', 'Longest acceptable ride (min)', 5)}
        {num('speedKmh', 'Average speed (km/h)')}
        {num('roadFactor', 'Road km per straight-line km', 0.05)}
        {num('schoolDaysPerTerm', 'School days per term')}
        <div className="field" style={{ marginBottom: 10 }}>
          <label htmlFor="arrive">Buses arrive at school</label>
          <input
            id="arrive"
            type="time"
            value={`${String(Math.floor(t.settings.arriveMin / 60)).padStart(2, '0')}:${String(t.settings.arriveMin % 60).padStart(2, '0')}`}
            onChange={(e) => {
              const [h, m] = e.target.value.split(':').map(Number);
              if (!Number.isNaN(h) && !Number.isNaN(m)) actions.updateSettings({ arriveMin: h * 60 + m });
            }}
          />
        </div>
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
