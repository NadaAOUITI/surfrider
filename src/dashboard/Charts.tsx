// Chart.js charts. Values are written on the bars and every chart has a data
// table, so nothing relies on colour alone.

import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
  type ChartOptions,
  type ChartType,
  type Plugin,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'
import { MONITORING_SEASON, monthSeasonCoverage, seasonLabel, type MonthCount } from '../lib/stats'
import { fmtMonth, fmtMonthLong } from './format'
import d from './dashboard.module.css'

declare module 'chart.js' {
  interface PluginOptionsByType<TType extends ChartType> {
    /** Per-category share of the monitoring season to shade, for the month chart. */
    seasonShade?: { coverage: ({ from: number; to: number } | null)[] } | false
    /** Format of the value written at the end of each bar. */
    valueLabels?: { format: (v: number) => string } | false
  }
}

const INK = '#0b2545'
const BAR = '#134074'
const SHADE = 'rgba(255, 200, 87, 0.4)'
const FONT = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"

const seasonShade: Plugin<'bar'> = {
  id: 'seasonShade',
  beforeDatasetsDraw(chart, _args, opts) {
    const coverage = (opts as { coverage?: ({ from: number; to: number } | null)[] }).coverage
    if (!coverage) return
    const { ctx, chartArea, scales } = chart
    const x = scales.x
    const n = coverage.length
    if (!n) return
    const w = (x.right - x.left) / n
    ctx.save()
    ctx.fillStyle = SHADE
    coverage.forEach((c, i) => {
      if (!c) return
      const left = x.left + i * w
      ctx.fillRect(left + c.from * w, chartArea.top, (c.to - c.from) * w, chartArea.bottom - chartArea.top)
    })
    ctx.restore()
  },
}

const valueLabels: Plugin<'bar'> = {
  id: 'valueLabels',
  afterDatasetsDraw(chart, _args, opts) {
    const format = (opts as { format?: (v: number) => string }).format
    if (!format) return
    const horizontal = chart.options.indexAxis === 'y'
    const { ctx } = chart
    ctx.save()
    ctx.fillStyle = INK
    ctx.font = `700 13px ${FONT}`
    chart.data.datasets.forEach((ds, di) => {
      chart.getDatasetMeta(di).data.forEach((bar, i) => {
        const v = ds.data[i] as number
        if (v == null) return
        const { x, y } = bar.getProps(['x', 'y'], true) as { x: number; y: number }
        if (horizontal) {
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(format(v), x + 6, y)
        } else {
          ctx.textAlign = 'center'
          ctx.textBaseline = 'bottom'
          if (v > 0) ctx.fillText(format(v), x, y - 4)
        }
      })
    })
    ctx.restore()
  },
}

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, seasonShade, valueLabels)
ChartJS.defaults.font.family = FONT
ChartJS.defaults.color = INK
ChartJS.defaults.font.size = 13

const axisTitle = (text: string) => ({ display: true, text, color: INK, font: { weight: 700 as const, size: 13 } })

function DataTable({ caption, head, rows }: { caption: string; head: [string, string]; rows: [string, string][] }) {
  return (
    <details className={d.dataTable}>
      <summary>Voir les données</summary>
      <table>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{head[0]}</th>
            <th scope="col">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([a, b]) => (
            <tr key={a}>
              <th scope="row">{a}</th>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

export function MonthChart({ months }: { months: MonthCount[] }) {
  const coverage = months.map((m) => monthSeasonCoverage(m.month, MONITORING_SEASON))
  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { top: 22 } },
    scales: {
      x: { grid: { display: false }, title: axisTitle('Mois'), ticks: { color: INK } },
      y: { beginAtZero: true, title: axisTitle('Nombre de sessions'), ticks: { precision: 0, color: INK } },
    },
    plugins: {
      seasonShade: { coverage },
      valueLabels: { format: String },
      tooltip: { callbacks: { title: (items) => fmtMonthLong(months[items[0].dataIndex].month) } },
    },
  }
  return (
    <figure className={d.chartCard}>
      <h3 className={d.chartTitle}>Sessions par mois</h3>
      <figcaption className={d.caption}>
        Nombre de sessions déclarées chaque mois. La zone jaune correspond à la saison de surveillance (
        {seasonLabel(MONITORING_SEASON)}) : une grande partie des sessions a lieu en dehors.
      </figcaption>
      <div className={d.chartBox} style={{ height: 300 }}>
        <Bar
          role="img"
          aria-label={`Sessions par mois : ${months.map((m) => `${fmtMonthLong(m.month)} ${m.count}`).join(', ')}`}
          data={{
            labels: months.map((m) => fmtMonth(m.month)),
            datasets: [{ label: 'Sessions', data: months.map((m) => m.count), backgroundColor: BAR, borderRadius: 4 }],
          }}
          options={options}
        />
      </div>
      <p className={d.chartLegend}>
        <span className={d.legendSwatch} style={{ background: SHADE }} aria-hidden="true" /> Saison de surveillance
      </p>
      <DataTable
        caption="Sessions par mois"
        head={['Mois', 'Sessions']}
        rows={months.map((m) => [fmtMonthLong(m.month), String(m.count)])}
      />
    </figure>
  )
}

/** Split a long label on spaces into lines of ~maxChars (Chart.js draws string[] as multi-line). */
function wrapLabel(label: string, maxChars = 16): string | string[] {
  if (label.length <= maxChars) return label
  const lines: string[] = []
  let line = ''
  for (const word of label.split(' ')) {
    if (line && (line + ' ' + word).length > maxChars) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) lines.push(line)
  return lines
}

export interface BarItem {
  label: string
  value: number
}

export function HBarChart({
  title,
  caption,
  items,
  valueTitle,
  categoryTitle,
  format = String,
  empty,
}: {
  title: string
  caption: string
  items: BarItem[]
  valueTitle: string
  categoryTitle: string
  format?: (v: number) => string
  empty: string
}) {
  // On phones the category title would eat the room needed by the labels;
  // the figure caption already says what the axis is.
  const narrow = typeof window !== 'undefined' && window.innerWidth < 600
  const options: ChartOptions<'bar'> = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { right: 56 } },
    scales: {
      x: { beginAtZero: true, title: axisTitle(valueTitle), ticks: { precision: 0, color: INK } },
      y: {
        grid: { display: false },
        title: { ...axisTitle(categoryTitle), display: !narrow },
        ticks: { color: INK, autoSkip: false },
      },
    },
    plugins: {
      valueLabels: { format },
      tooltip: { callbacks: { label: (ctx) => format(ctx.parsed.x ?? 0) } },
    },
  }
  return (
    <figure className={d.chartCard}>
      <h3 className={d.chartTitle}>{title}</h3>
      <figcaption className={d.caption}>{caption}</figcaption>
      {items.length === 0 ? (
        <p className={d.emptyChart}>{empty}</p>
      ) : (
        <>
          <div className={d.chartBox} style={{ height: 60 + items.length * (narrow ? 42 : 34) }}>
            <Bar
              role="img"
              aria-label={`${title} : ${items.map((i) => `${i.label} ${format(i.value)}`).join(', ')}`}
              data={{
                labels: items.map((i) => wrapLabel(i.label, narrow ? 14 : 22)),
                datasets: [{ label: valueTitle, data: items.map((i) => i.value), backgroundColor: BAR, borderRadius: 4 }],
              }}
              options={options}
            />
          </div>
          <DataTable caption={title} head={[categoryTitle, valueTitle]} rows={items.map((i) => [i.label, format(i.value)])} />
        </>
      )}
    </figure>
  )
}
