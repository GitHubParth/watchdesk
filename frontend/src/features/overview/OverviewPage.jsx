import { useMemo } from 'react';
import LineChart from '../../components/charts/LineChart.jsx';
import HealthStrip from '../../components/charts/HealthStrip.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { fmtCompact, fmtMoney, shortDate } from '../../utils/format.js';
import AlertBanner from './AlertBanner.jsx';
import ServiceContextStrip from './ServiceContextStrip.jsx';
import KpiStrip from './KpiStrip.jsx';
import ServicesTable from './ServicesTable.jsx';
import TriagePanel from './TriagePanel.jsx';
import DataHygieneCard from './DataHygieneCard.jsx';

export default function OverviewPage({
  data,
  metric,
  onMetricChange,
  activeService,
  onSelectService,
  onClearService,
  onNavigateView,
}) {
  const { meta, kpis, comparison, insights, services, timeSeries, healthMatrix, dates, dataQuality } = data;
  const primaryInsight = insights.find((i) => i.severity === 'critical' || i.severity === 'warning');
  const isSingleService = meta.activeService !== 'all' && services.length === 1;
  const focusedSvc = isSingleService ? services[0] : null;
  const isSelectedCrit = isSingleService && focusedSvc?.trend.status === 'critical';

  const scopedIssues = dataQuality.scopedIssues || [];
  const hasNegCost = scopedIssues.some((i) => i.type === 'negative_cost');
  const nullLatItems = scopedIssues.filter((i) => i.type === 'missing_latency');

  const chartScope = meta.activeService === 'all' ? 'Fleet' : meta.activeService;
  const chartTitle =
    metric === 'errorRate'
      ? `${chartScope} daily error rate`
      : metric === 'avgP95'
        ? `${chartScope} daily avg p95 latency`
        : metric === 'costUsd'
          ? `${chartScope} daily spend`
          : `${chartScope} daily requests`;

  const chartFormatter =
    metric === 'errorRate'
      ? (v) => `${v.toFixed(2)}%`
      : metric === 'avgP95'
        ? (v) => `${Math.round(v)} ms`
        : metric === 'costUsd'
          ? (v) => fmtMoney(v, 0)
          : (v) => fmtCompact(v);

  const chartCaption = (() => {
    if (metric === 'errorRate') {
      return 'Weighted errors ÷ requests. Missing rows stay gapped rather than zeroed.';
    }
    if (metric === 'avgP95') {
      if (nullLatItems.length === 0) return 'Mean of valid daily p95 readings in this window.';
      const list = nullLatItems.map((i) => `${i.service} ${shortDate(i.date)}`).join(', ');
      return `Mean of valid p95 readings · ${nullLatItems.length} null excluded (${list}).`;
    }
    if (metric === 'costUsd') {
      const negItems = scopedIssues.filter((i) => i.type === 'negative_cost');
      if (negItems.length === 0) return 'Sum of valid daily USD spend in this window.';
      const list = negItems.map((i) => `${i.service} ${shortDate(i.date)}`).join(', ');
      return `Sum of valid USD spend · ${negItems.length} negative cost excluded (${list}).`;
    }
    return 'Total daily requests. Regular weekend dips appear every Sat–Sun.';
  })();

  const baselineRef = useMemo(() => {
    if (metric === 'errorRate' && isSingleService && focusedSvc?.trend.refErrRate != null) {
      return {
        value: focusedSvc.trend.refErrRate,
        label: `early baseline ${focusedSvc.trend.refErrRate.toFixed(2)}%`,
      };
    }
    if (metric === 'avgP95' && isSingleService && focusedSvc?.trend.refP95 != null) {
      return {
        value: focusedSvc.trend.refP95,
        label: `early baseline ${focusedSvc.trend.refP95} ms`,
      };
    }
    if (metric === 'errorRate' && comparison?.baseline.errorRate != null && !isSingleService) {
      return {
        value: comparison.baseline.errorRate,
        label: `baseline ${comparison.baseline.errorRate.toFixed(2)}% (${comparison.baselineLabel})`,
      };
    }
    return null;
  }, [metric, isSingleService, focusedSvc, comparison]);

  const criticalSvc = services.find((s) => s.trend.status === 'critical');
  const onsetIdx =
    (metric === 'errorRate' || metric === 'avgP95') && criticalSvc?.trend.onsetDate
      ? timeSeries.findIndex((p) => p.date === criticalSvc.trend.onsetDate)
      : -1;
  const annotation =
    onsetIdx >= 0
      ? {
          index: onsetIdx,
          label: `${criticalSvc.service} onset (${shortDate(criticalSvc.trend.onsetDate)})`,
          color: '#c4242a',
        }
      : null;

  const summaryLabel = (() => {
    if (isSelectedCrit && metric === 'errorRate') {
      return `Up ${focusedSvc.trend.latestErrorRatio.toFixed(1)}× from early baseline (${focusedSvc.trend.refErrRate}% → ${focusedSvc.trend.latestErrRate}% on ${shortDate(focusedSvc.trend.latestDate)}).`;
    }
    if (isSelectedCrit && metric === 'avgP95') {
      return `Up ${focusedSvc.trend.latestLatencyRatio.toFixed(1)}× from early baseline (${focusedSvc.trend.refP95} ms → ${focusedSvc.trend.latestP95} ms on ${shortDate(focusedSvc.trend.latestDate)}).`;
    }
    if (!isSingleService && criticalSvc && metric === 'errorRate') {
      return `Flat through ${shortDate(criticalSvc.trend.onsetDate)}, then pulled sharply upward by ${criticalSvc.service}.`;
    }
    return '';
  })();

  const strokeColor =
    (metric === 'errorRate' || metric === 'avgP95') && isSelectedCrit ? '#c4242a' : '#1b6c80';

  return (
    <>
      {focusedSvc ? (
        <ServiceContextStrip service={focusedSvc} onClear={onClearService} />
      ) : (
        <AlertBanner
          insight={primaryInsight}
          concentration={meta.latestErrorConcentration}
          serviceCount={services.length}
          range={meta.activeRange}
          onInspect={(svc) => onSelectService(svc, { forceSelect: true })}
        />
      )}

      {services.length === 0 ? (
        <EmptyState message="No records match these filters. Try clearing your search or widening the date range." />
      ) : (
        <>
          <section className="tray" aria-label="Usage metrics and trends">
            <KpiStrip
              kpis={kpis}
              comparison={comparison}
              metric={metric}
              onMetricChange={onMetricChange}
              isSelectedCrit={isSelectedCrit}
              hasNegCost={hasNegCost}
              nullLatCount={nullLatItems.length}
            />

            <div className="tray-body">
              <div className="panel">
                <div className="panel-head">
                  <h2>{chartTitle}</h2>
                  <span className="panel-meta">
                    {shortDate(meta.activeRange.from)}–{shortDate(meta.activeRange.to)}
                  </span>
                </div>
                <LineChart
                  points={timeSeries}
                  metric={metric}
                  formatValue={chartFormatter}
                  strokeColor={strokeColor}
                  annotation={annotation}
                  baseline={baselineRef}
                  summaryLabel={summaryLabel}
                />
                <div className="chart-note">
                  <span>{chartCaption}</span>
                  {comparison && (
                    <span className="panel-meta">Baseline: {comparison.baselineLabel}</span>
                  )}
                </div>
              </div>

              <div className="panel">
                <div className="panel-head">
                  <h2>Service health strip</h2>
                  <span className="panel-meta">Click any row to isolate</span>
                </div>
                <HealthStrip
                  healthMatrix={healthMatrix}
                  dates={dates}
                  activeService={activeService}
                  onSelectService={onSelectService}
                />
              </div>
            </div>
          </section>

          <section className="lower-grid">
            <ServicesTable
              services={services}
              totalServices={meta.totalServices}
              activeService={activeService}
              onSelectService={onSelectService}
            />
            <div className="stack">
              <TriagePanel
                insights={insights}
                activeService={meta.activeService}
                onSelectService={onSelectService}
                onNavigateView={onNavigateView}
              />
              <DataHygieneCard
                dataQuality={dataQuality}
                onOpenAudit={() => onNavigateView('quality')}
              />
            </div>
          </section>
        </>
      )}
    </>
  );
}
