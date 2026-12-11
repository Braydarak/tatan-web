"use client";

import * as React from "react";
import {
  BarChart3,
  Eye,
  MousePointerClick,
  Users,
  Zap,
  Route,
  Layers,
  Repeat,
  LogOut,
} from "lucide-react";
import { apiAnalytics, type AnalyticsData } from "@/lib/tatan-api";

function cx(...classes: Array<string | undefined | null | false>) {
  return classes.filter(Boolean).join(" ");
}

const RANGES = [
  { value: 7, label: "7 días" },
  { value: 30, label: "30 días" },
  { value: 90, label: "90 días" },
];

/** Nombres legibles para los eventos de negocio. */
const EVENT_LABELS: Record<string, string> = {
  add_to_cart: "Agregó al carrito",
  remove_from_cart: "Quitó del carrito",
  begin_checkout: "Inició checkout",
  purchase: "Compra realizada",
  contact: "Contacto enviado",
  view_product: "Vio un producto",
};

function nf(n: number): string {
  return new Intl.NumberFormat("es-AR").format(n);
}

function StatCard({
  label,
  value,
  Icon,
  tone = "neutral",
}: {
  label: string;
  value: string;
  Icon: React.ElementType;
  tone?: "neutral" | "primary" | "green" | "amber";
}) {
  const tones = {
    neutral: "bg-white border-black/5 text-zinc-900",
    primary: "bg-tatan-primario1/15 border-tatan-primario1/20 text-zinc-900",
    green: "bg-emerald-50 border-emerald-100 text-emerald-900",
    amber: "bg-amber-50 border-amber-100 text-amber-900",
  } as const;
  return (
    <div
      className={cx(
        "rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]",
        tones[tone],
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">
          {label}
        </p>
        <Icon className="h-4 w-4 opacity-60" strokeWidth={2} />
      </div>
      <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight">
        {value}
      </p>
    </div>
  );
}

function Card({
  title,
  icon: Icon,
  total,
  children,
}: {
  title: string;
  icon?: React.ElementType;
  /** Total que representa el gráfico (se muestra a la derecha del título). */
  total?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {Icon ? <Icon className="h-4 w-4 text-zinc-500" strokeWidth={2} /> : null}
          <h2 className="text-sm font-bold tracking-tight text-zinc-900">
            {title}
          </h2>
        </div>
        {total != null ? (
          <span className="shrink-0 text-xs font-bold tabular-nums text-zinc-500">
            {total}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** Lista ranked con barra proporcional. */
function RankedList({
  rows,
  empty,
}: {
  rows: Array<{ label: string; value: number }>;
  empty: string;
}) {
  if (!rows.length) {
    return <p className="text-sm text-zinc-500">{empty}</p>;
  }
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-medium text-zinc-800" title={r.label}>
              {r.label}
            </span>
            <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-900">
              {nf(r.value)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-zinc-800"
              style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Fecha ISO (YYYY-MM-DD) → "DD/MM". */
function dm(iso: string): string {
  const [, m, d] = iso.split("-");
  return d && m ? `${d}/${m}` : iso;
}

/** Gráfico de barras de visitas por día (una sola serie). */
function DailyChart({ data }: { data: AnalyticsData["byDay"] }) {
  if (!data.length) {
    return (
      <p className="py-8 text-center text-sm text-zinc-500">
        Todavía no hay visitas en este período.
      </p>
    );
  }
  const max = Math.max(...data.map((d) => d.visits), 1);
  const n = data.length;
  const mid = Math.floor((n - 1) / 2);

  return (
    <div>
      <div className="mb-2 text-[11px] font-medium text-zinc-400">
        Pico: {nf(max)} visitas/día
      </div>
      {/* Barras: finas, punta redondeada, ancladas a la base, una sola serie */}
      <div className="flex h-40 items-end gap-[2px] border-b border-zinc-100">
        {data.map((d) => (
          <div
            key={d.date}
            className="group relative flex h-full min-w-0 flex-1 items-end"
            title={`${dm(d.date)} · ${nf(d.visits)} visitas · ${nf(d.visitors)} visitantes · ${nf(d.pageviews)} vistas`}
          >
            <div
              className="w-full rounded-t-[3px] bg-zinc-800 transition-colors group-hover:bg-zinc-900"
              style={{ height: `${Math.max(2, (d.visits / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      {/* Eje X: solo inicio / medio / fin para no amontonar fechas */}
      <div className="mt-1.5 flex justify-between text-[11px] text-zinc-400">
        <span>{dm(data[0].date)}</span>
        {n > 2 ? <span>{dm(data[mid].date)}</span> : null}
        <span>{dm(data[n - 1].date)}</span>
      </div>
    </div>
  );
}

export default function Estadisticas() {
  const [range, setRange] = React.useState(30);
  const [data, setData] = React.useState<AnalyticsData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const d = await apiAnalytics(range);
        if (alive) setData(d);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Error al cargar");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [range]);

  const s = data?.summary;

  return (
    <div className="space-y-5">
      {/* Selector de período */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-500">
          {data
            ? `Desde el ${data.since}`
            : "Cargando datos de la web…"}
        </p>
        <div className="inline-flex rounded-xl border border-black/5 bg-white p-1 shadow-sm">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRange(r.value)}
              className={cx(
                "rounded-lg px-3 py-1.5 text-xs font-bold transition",
                range === r.value
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-zinc-100",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Visitantes" value={s ? nf(s.visitors) : "—"} Icon={Users} tone="primary" />
        <StatCard label="Visitas" value={s ? nf(s.visits) : "—"} Icon={Route} />
        <StatCard label="Páginas vistas" value={s ? nf(s.pageviews) : "—"} Icon={Eye} />
        <StatCard label="Clics" value={s ? nf(s.clicks) : "—"} Icon={MousePointerClick} />
        <StatCard label="Acciones" value={s ? nf(s.events) : "—"} Icon={Zap} tone="green" />
      </div>

      {/* Visitas por día */}
      <Card
        title="Visitas por día"
        icon={BarChart3}
        total={s ? `${nf(s.visits)} visitas · ${nf(s.visitors)} visitantes` : undefined}
      >
        {data ? <DailyChart data={data.byDay} /> : <div className="h-40" />}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title="Páginas más vistas"
          icon={Eye}
          total={s ? `${nf(s.pageviews)} vistas` : undefined}
        >
          <RankedList
            rows={(data?.topPages ?? []).map((p) => ({ label: p.path, value: p.views }))}
            empty="Sin datos todavía."
          />
        </Card>

        <Card
          title="Dónde hicieron clic"
          icon={MousePointerClick}
          total={s ? `${nf(s.clicks)} clics` : undefined}
        >
          <RankedList
            rows={(data?.topClicks ?? []).map((c) => ({ label: c.name, value: c.count }))}
            empty="Sin clics registrados todavía."
          />
        </Card>

        <Card
          title="Acciones de negocio"
          icon={Zap}
          total={s ? `${nf(s.events)} acciones` : undefined}
        >
          <RankedList
            rows={(data?.events ?? []).map((e) => ({
              label: EVENT_LABELS[e.name] ?? e.name,
              value: e.count,
            }))}
            empty="Cuando la web registre acciones (carrito, checkout, compra) aparecerán acá."
          />
        </Card>

        <Card
          title="De dónde llegaron"
          icon={Route}
          total={
            data?.topReferrers?.length
              ? `${nf(data.topReferrers.reduce((a, r) => a + r.visits, 0))} llegadas`
              : undefined
          }
        >
          <RankedList
            rows={(data?.topReferrers ?? []).map((r) => ({ label: r.referrer, value: r.visits }))}
            empty="Sin referencias externas todavía (visitas directas)."
          />
        </Card>
      </div>

      {/* Calidad / comportamiento del tráfico (detalle al final) */}
      {(() => {
        const b = data?.behavior;
        const visits = s?.visits ?? 0;
        const visitors = s?.visitors ?? 0;
        const returning = b?.returningVisitors ?? 0;
        const nuevos = Math.max(0, visitors - returning);
        const pagesPerVisit = visits ? (s!.pageviews / visits).toFixed(1) : "—";
        const clicksPerVisit = visits ? (s!.clicks / visits).toFixed(1) : "—";
        const bouncePct = visits
          ? Math.round(((b?.bounceSessions ?? 0) / visits) * 100)
          : 0;
        const returningPct = visitors ? Math.round((returning / visitors) * 100) : 0;
        return (
          <Card title="Calidad del tráfico" icon={Users}>
            <p className="mb-4 -mt-1 text-xs leading-5 text-zinc-500">
              Qué tan comprometido viene el tráfico. Pocas páginas por visita y
              mucho “1 sola página” suele ser gente que llega de redes/publicidad,
              mira y se va.
            </p>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                label="Páginas por visita"
                value={data ? pagesPerVisit : "—"}
                Icon={Layers}
              />
              <StatCard
                label="Clics por visita"
                value={data ? clicksPerVisit : "—"}
                Icon={MousePointerClick}
              />
              <StatCard
                label="Recurrentes"
                value={data ? `${nf(returning)} · ${returningPct}%` : "—"}
                Icon={Repeat}
                tone="primary"
              />
              <StatCard
                label="1 sola página"
                value={data ? `${bouncePct}%` : "—"}
                Icon={LogOut}
                tone="amber"
              />
            </div>
            {data ? (
              <p className="mt-3 text-xs text-zinc-500">
                {nf(nuevos)} visitantes nuevos · {nf(returning)} recurrentes
                {" "}(volvieron al menos una vez en el período).
              </p>
            ) : null}
          </Card>
        );
      })()}

      {loading && !data ? (
        <p className="text-center text-sm text-zinc-400">Cargando…</p>
      ) : null}
    </div>
  );
}
