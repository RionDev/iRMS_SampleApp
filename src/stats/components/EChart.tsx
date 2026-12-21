import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import type { Theme } from '@common/styles/theme';

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  HeatmapChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

export interface ChartClickParams {
  name: string;
  dataIndex: number;
  data: unknown;
}

interface EChartProps {
  option: EChartsCoreOption;
  height: number;
  onClick?: (params: ChartClickParams) => void;
}

/** ECharts 캔버스 래퍼 — option 교체 시 전체 갱신(notMerge)으로 테마 전환에 대응 */
export function EChart({ option, height, onClick }: EChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const chart = echarts.init(container);
    chartRef.current = chart;
    const handleResize = () => chart.resize();
    window.addEventListener('resize', handleResize);
    // 카드 폭은 창 크기 말고도 바뀐다 (메뉴 접기 · 두 칸 배치)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    observer?.observe(container);
    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, true);
  }, [option]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !onClick) return undefined;
    const handler = (params: unknown) => onClick(params as ChartClickParams);
    chart.on('click', handler);
    return () => {
      chart.off('click', handler);
    };
  }, [onClick]);

  return (
    <div style={{ padding: '8px 12px 4px', cursor: onClick ? 'pointer' : undefined }}>
      <div ref={containerRef} style={{ width: '100%', height: `${height}px` }} />
    </div>
  );
}

/** 라이트/다크 공통 — theme 토큰 기반 ECharts 기본 옵션 조각 */
export function baseChartOption(theme: Theme): EChartsCoreOption {
  return {
    backgroundColor: 'transparent',
    textStyle: { color: theme.colors.textMuted, fontFamily: theme.fontFamily },
    tooltip: {
      trigger: 'axis',
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.border,
      textStyle: { color: theme.colors.text, fontSize: 12 },
    },
  };
}

export function axisStyle(theme: Theme) {
  return {
    axisLine: { lineStyle: { color: theme.colors.border } },
    axisTick: { lineStyle: { color: theme.colors.border } },
    axisLabel: { color: theme.colors.textMuted, fontSize: 11 },
    splitLine: { lineStyle: { color: theme.colors.border, opacity: 0.6 } },
  };
}
