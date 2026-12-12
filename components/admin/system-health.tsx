import { judge, readSystemStats } from "@/lib/system-stats";
import { labServiceStats, remoteLabsConfigured } from "@/lib/remote-labs";

/**
 * The server's health on the admin overview: memory, swap, disk, CPU and remote lab slots, with
 * a plain verdict on whether it's time to upgrade. Figures are read live on each page load; the
 * lab service also emails the admins when something crosses a limit.
 */

function Meter({ label, percent, detail }: { label: string; percent: number; detail: string }) {
  const tone = percent >= 90 ? "bg-red-500" : percent >= 80 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="font-mono text-sm tabular-nums">{percent}%</dd>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-foreground/10" role="meter" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
      <dd className="mt-1 text-[0.6875rem] text-muted">{detail}</dd>
    </div>
  );
}

const mb = (value: number) => (value >= 1024 ? `${(value / 1024).toFixed(1)} GB` : `${Math.round(value)} MB`);

export async function SystemHealth() {
  const stats = readSystemStats();
  const service = remoteLabsConfigured() ? await labServiceStats() : null;
  const labs = service?.labs ?? null;
  const health = judge(stats, labs);
  const verdict =
    health.level === "upgrade"
      ? { text: "Time to upgrade", tone: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300" }
      : health.level === "watch"
        ? { text: "Keep an eye on it", tone: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200" }
        : { text: "Healthy", tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" };

  return (
    <section className="spot mt-8 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl">System health</h2>
          <p className="mt-1 text-sm text-muted">
            {stats.cpus} CPU core{stats.cpus === 1 ? "" : "s"} · {mb(stats.memTotalMb)} memory · {stats.diskTotalGb.toFixed(0)} GB disk · up {stats.uptimeHours >= 48 ? `${Math.floor(stats.uptimeHours / 24)} days` : `${Math.floor(stats.uptimeHours)} hours`}
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${verdict.tone}`}>{verdict.text}</span>
      </div>

      <dl className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        <Meter label="Memory" percent={health.memoryPercent} detail={`${mb(stats.memTotalMb - stats.memAvailableMb)} of ${mb(stats.memTotalMb)} used`} />
        <Meter label="Swap" percent={health.swapPercent} detail={stats.swapTotalMb ? `${mb(stats.swapUsedMb)} of ${mb(stats.swapTotalMb)} used` : "no swap"} />
        <Meter label="Disk" percent={health.diskPercent} detail={`${stats.diskUsedGb.toFixed(1)} of ${stats.diskTotalGb.toFixed(1)} GB used`} />
        <Meter label="CPU (5-minute load)" percent={Math.min(100, health.loadPercent)} detail={`load ${stats.load5.toFixed(2)} on ${stats.cpus} core${stats.cpus === 1 ? "" : "s"}`} />
        {labs ? (
          <Meter
            label="Remote lab slots"
            percent={labs.max ? Math.round((labs.running / labs.max) * 100) : 0}
            detail={`${labs.running} of ${labs.max} in use${labs.turnedAway24h ? ` · ${labs.turnedAway24h} turned away today` : ""}`}
          />
        ) : (
          <div className="min-w-0">
            <dt className="text-xs text-muted">Remote lab service</dt>
            <dd className="mt-1 text-sm">{remoteLabsConfigured() ? "Not responding" : "Not installed"}</dd>
            <dd className="mt-1 text-[0.6875rem] text-muted">{remoteLabsConfigured() ? "Check: journalctl -u certpath-labd -n 50" : "Install with deploy/labd-setup.sh"}</dd>
          </div>
        )}
      </dl>

      {health.problems.length > 0 && (
        <ul className="mt-5 space-y-1 text-sm">
          {health.problems.map((problem) => (
            <li key={problem} className="flex gap-2">
              <span aria-hidden className="text-amber-500">●</span>
              {problem}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">
        {service
          ? `Alerts are emailed to every admin when memory, disk, CPU or lab slots run short, or the site stops responding. Lab service using ${service.service.rssMb} MB${service.service.vpn ? ", VPN on" : ""}.`
          : "Alert emails start once the remote lab service is installed (it does the watching)."}
      </p>
    </section>
  );
}
