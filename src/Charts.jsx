import React, { useEffect, useRef } from 'react';
import { BarController, BarElement, CategoryScale, Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import { BarChart3, ChartNoAxesColumn, Pin, TrendingUp } from 'lucide-react';
import { displayPeriod, formatNumber } from './analysis';
Chart.register(BarController, BarElement, CategoryScale, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip);

const accent = '#a396ed';
const panel = '#101114';
const grid = 'rgba(255, 255, 255, 0.08)';
const label = '#8a8f98';
const mono = { family: 'JetBrains Mono Variable, monospace', size: 10 };
const seriesColors = ['#9384df', '#7d70c2', '#6b5da8', '#5d528f', '#514777'];

export function ChartCard({ title, description, entries, kind, money, onSelect, type, onType, onPin }) {
  const canvas = useRef(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const isTrend = kind === 'trend';
  const line = isTrend && type !== 'bar';
  const labels = entries.map(item => isTrend ? displayPeriod(item.label) : item.label);
  const labelsKey = JSON.stringify(labels);
  const valuesKey = JSON.stringify(entries.map(item => item.value));

  useEffect(() => {
    if (!canvas.current) return;
    const context = canvas.current.getContext('2d');
    const chart = new Chart(context, {
      type: line ? 'line' : 'bar',
      data: {
        labels: JSON.parse(labelsKey),
        datasets: [{
          data: JSON.parse(valuesKey),
          borderColor: accent,
          borderWidth: line ? 1.5 : 0,
          backgroundColor: line ? 'rgba(148, 127, 235, 0.08)' : seriesColors,
          fill: line,
          tension: .22,
          pointRadius: 3,
          pointHoverRadius: 6,
          pointHitRadius: 16,
          pointBorderColor: accent,
          pointBackgroundColor: panel,
          borderRadius: 2,
          borderSkipped: false,
          maxBarThickness: isTrend ? 34 : 18,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: isTrend ? 'x' : 'y',
        interaction: { mode: 'nearest', intersect: false },
        animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 150 },
        layout: { padding: { top: 5, left: 1, right: 8 } },
        onHover: event => { if (event.native?.target) event.native.target.style.cursor = 'pointer'; },
        onClick: (_event, points) => { if (points.length) selectRef.current(points[0].index); },
        plugins: {
          legend: { display: false },
          tooltip: { displayColors: false, padding: 7, backgroundColor: '#161b22', borderColor: '#30363d', borderWidth: 1, titleColor: '#f7f8f8', bodyColor: '#f7f8f8', bodyFont: mono, cornerRadius: 4, callbacks: { label: context => formatNumber(context.raw, money) } },
        },
        scales: {
          x: {
            beginAtZero: !isTrend,
            border: { display: false },
            grid: { display: !isTrend, color: grid, drawTicks: false },
            ticks: { color: label, padding: 7, maxTicksLimit: isTrend ? 8 : 4, font: mono, ...(!isTrend && { callback: value => formatNumber(value, money, true) }) },
          },
          y: {
            beginAtZero: isTrend,
            border: { display: false },
            grid: { display: isTrend, color: grid, drawTicks: false },
            ticks: { color: label, padding: 7, maxTicksLimit: isTrend ? 5 : 8, font: mono, ...(isTrend && { callback: value => formatNumber(value, money, true) }) },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [isTrend, labelsKey, line, money, valuesKey]);

  return <section className="chart-card" data-pin-kind={onPin ? kind : undefined}>
    <div className="chart-heading">
      <div><h3>{title}</h3><p>{description}</p></div>
      <div className="chart-actions">{onPin && <button className="icon-button pin-button" aria-label={`Pin ${title}`} title="Pin chart" onClick={onPin}><Pin size={13} /></button>}{isTrend && onType && <div className="chart-switch" aria-label="Chart style">
        <button className={line ? 'selected' : ''} aria-label="Line chart" title="Line chart" aria-pressed={line} onClick={() => onType('line')}><TrendingUp size={14} /></button>
        <button className={!line ? 'selected' : ''} aria-label="Bar chart" title="Bar chart" aria-pressed={!line} onClick={() => onType('bar')}><ChartNoAxesColumn size={14} /></button>
      </div>}</div>
    </div>
    {entries.length ? <>
      <div className="chart-canvas"><canvas ref={canvas} aria-label={title} role="img" /></div>
      <div className="chart-selection" aria-label={`Explore ${title.toLowerCase()}`}>{entries.slice(0, 12).map((entry, index) => <button key={entry.label} title={`${labels[index]} · ${formatNumber(entry.value, money)}`} onClick={() => onSelect(index)}>{labels[index]}</button>)}</div>
    </> : <div className="chart-empty"><BarChart3 size={22} /> No values for this view</div>}
  </section>;
}
