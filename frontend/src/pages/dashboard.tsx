import React, { useState, useEffect } from "react";
import api from "../services/api";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend
} from "recharts";
import { 
  Coins,
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileWarning,
  CalendarRange
} from "lucide-react";

interface Totals {
  original: number;
  baixado: number;
  saldo: number;
  devedores_count: number;
  cdas_count: number;
}

interface DistributionItem {
  status: string;
  count: number;
  original_value: number;
  saldo_value: number;
}

export const Dashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [totals, setTotals] = useState<Totals>({
    original: 0,
    baixado: 0,
    saldo: 0,
    devedores_count: 0,
    cdas_count: 0,
  });
  const [distribution, setDistribution] = useState<DistributionItem[]>([]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const res = await api.get("/cdas/stats");
        setTotals(res.data.totals);
        setDistribution(res.data.distribution);
      } catch (err) {
        console.error("Erro ao carregar dados do dashboard", err);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboardData();
  }, []);

  const formatCurrency = (val: number) => {
    return val.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <div className="h-6 w-48 bg-muted-foreground/15 rounded-md" />
            <div className="h-3 w-80 bg-muted-foreground/10 rounded-md" />
          </div>
          <div className="h-5 w-32 bg-muted-foreground/10 rounded-full" />
        </div>

        {/* KPI Cards Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="glass-panel border border-border/40 rounded-xl p-5 space-y-3 bg-popover/10">
              <div className="flex justify-between">
                <div className="h-3 w-20 bg-muted-foreground/15 rounded-md" />
                <div className="w-4 h-4 bg-muted-foreground/15 rounded-full" />
              </div>
              <div className="h-6 w-32 bg-muted-foreground/20 rounded-md" />
              <div className="h-3 w-28 bg-muted-foreground/10 rounded-md" />
            </div>
          ))}
        </div>

        {/* Saldos Consolidados Skeleton */}
        <div className="glass-panel border border-border/40 rounded-xl p-5 space-y-4 bg-popover/10">
          <div className="h-3.5 w-48 bg-muted-foreground/15 rounded-md" />
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
            {[...Array(7)].map((_, i) => (
              <div key={i} className="bg-popover/20 border border-border/30 rounded-lg p-3 space-y-2">
                <div className="h-2.5 w-16 bg-muted-foreground/15 rounded-md" />
                <div className="h-4 w-20 bg-muted-foreground/20 rounded-md" />
                <div className="h-2.5 w-14 bg-muted-foreground/10 rounded-md" />
              </div>
            ))}
          </div>
        </div>

        {/* Charts Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-panel border border-border/40 rounded-xl p-5 space-y-4 bg-popover/10">
            <div className="h-3.5 w-56 bg-muted-foreground/15 rounded-md" />
            <div className="h-64 flex items-center justify-center">
              <div className="w-40 h-40 rounded-full border-[16px] border-muted-foreground/5 flex items-center justify-center" />
            </div>
          </div>
          <div className="glass-panel border border-border/40 rounded-xl p-5 space-y-4 bg-popover/10">
            <div className="h-3.5 w-56 bg-muted-foreground/15 rounded-md" />
            <div className="h-64 flex items-end justify-between px-6 pt-10 pb-4 border border-border/20 rounded-lg bg-background/10">
              {[60, 40, 80, 50, 90, 30, 70].map((h, i) => (
                <div key={i} style={{ height: `${h}%` }} className="w-8 bg-muted-foreground/10 rounded-t-md" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Cores personalizadas mapeadas para cada status (Shadcn-like HSL tones)
  const STATUS_COLORS: Record<string, string> = {
    "Para Protesto": "#fbbf24", // amber-400
    "Protestada": "#f97316", // orange-500
    "Ajuizada": "#ef4444", // red-500
    "Parcelada": "#3b82f6", // blue-500
    "Quitada": "#10b981", // emerald-500
    "Remissão": "#6b7280", // gray-500
    "Prescrição": "#a855f7", // purple-500
  };

  // Prepara dados para os gráficos
  const chartData = distribution.map((item) => ({
    name: item.status,
    value: item.original_value,
    count: item.count,
    saldo: item.saldo_value,
  }));

  // Filtra itens com valor maior que 0 para o gráfico de pizza
  const pieData = chartData.filter((item) => item.value > 0);

  const getStatusOriginalValue = (statusName: string) => {
    return distribution.find(d => d.status === statusName)?.original_value || 0;
  };

  const getStatusSaldoValue = (statusName: string) => {
    return distribution.find(d => d.status === statusName)?.saldo_value || 0;
  };

  const getStatusCount = (statusName: string) => {
    return distribution.find(d => d.status === statusName)?.count || 0;
  };

  // Custom Glass Tooltip for Recharts
  const CustomRechartsTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="glass-panel p-3.5 rounded-xl border border-border/90 shadow-xl text-xs space-y-1.5 min-w-[200px]">
          <div className="flex items-center gap-2 mb-1">
            <span 
              className="w-2 h-2 rounded-full inline-block" 
              style={{ backgroundColor: STATUS_COLORS[data.name] || "#fff" }} 
            />
            <span className="font-bold text-foreground">{data.name}</span>
          </div>
          <div className="text-textSecondary space-y-0.5 font-sans">
            <p className="flex justify-between gap-4">
              <span>Original:</span>
              <strong className="text-foreground font-mono">{formatCurrency(data.value)}</strong>
            </p>
            <p className="flex justify-between gap-4">
              <span>Saldo:</span>
              <strong className="text-foreground font-mono">{formatCurrency(data.saldo)}</strong>
            </p>
            <p className="flex justify-between gap-4">
              <span>Quantidade:</span>
              <strong className="text-accent font-mono font-semibold">{data.count} CDAs</strong>
            </p>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-tight">Painel Geral</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Consolidado das Certidões de Dívida Ativa cadastradas no município.</p>
        </div>
      </div>

      {/* Grid de Cards de Estatísticas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Card 1: Total Original */}
        <div className="glass-panel glow-border rounded-xl p-5 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg group">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-blue-500/60" />
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Total Original</span>
            <Coins className="text-blue-400/80 group-hover:scale-110 transition-transform duration-200" size={16} />
          </div>
          <div className="text-lg font-bold text-foreground mt-2 font-sans tracking-tight truncate">
            {formatCurrency(totals.original)}
          </div>
          <div className="text-[10px] text-muted-foreground mt-2 font-semibold">
            {totals.cdas_count} CDAs &bull; {totals.devedores_count} Devedores
          </div>
        </div>

        {/* Card 2: Saldo Aberto */}
        <div className="glass-panel glow-border rounded-xl p-5 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg group">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-amber-500/60" />
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Saldo em Aberto</span>
            <AlertCircle className="text-amber-400/80 group-hover:scale-110 transition-transform duration-200" size={16} />
          </div>
          <div className="text-lg font-bold text-amber-400 mt-2 font-sans tracking-tight truncate">
            {formatCurrency(totals.saldo)}
          </div>
          <div className="text-[10px] text-muted-foreground mt-2 font-semibold">
            Aguardando quitação líquida
          </div>
        </div>

        {/* Card 3: Total Baixado */}
        <div className="glass-panel glow-border rounded-xl p-5 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg group">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-emerald-500/60" />
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Total Baixado</span>
            <CheckCircle2 className="text-emerald-400/80 group-hover:scale-110 transition-transform duration-200" size={16} />
          </div>
          <div className="text-lg font-bold text-emerald-400 mt-2 font-sans tracking-tight truncate">
            {formatCurrency(totals.baixado)}
          </div>
          <div className="text-[10px] text-muted-foreground mt-2 font-semibold">
            Liquidados e extintos
          </div>
        </div>

        {/* Card 4: Protestado */}
        <div className="glass-panel glow-border rounded-xl p-5 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg group">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-orange-500/60" />
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Total Protestado</span>
            <FileSpreadsheet className="text-orange-400/80 group-hover:scale-110 transition-transform duration-200" size={16} />
          </div>
          <div className="text-lg font-bold text-orange-400 mt-2 font-sans tracking-tight truncate">
            {formatCurrency(getStatusOriginalValue("Protestada"))}
          </div>
          <div className="text-[10px] text-muted-foreground mt-2 font-semibold">
            {getStatusCount("Protestada")} CDAs no Cartório
          </div>
        </div>

        {/* Card 5: Ajuizado */}
        <div className="glass-panel glow-border rounded-xl p-5 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg group">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-red-500/60" />
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Total Ajuizado</span>
            <FileWarning className="text-red-400/80 group-hover:scale-110 transition-transform duration-200" size={16} />
          </div>
          <div className="text-lg font-bold text-red-400 mt-2 font-sans tracking-tight truncate">
            {formatCurrency(getStatusOriginalValue("Ajuizada"))}
          </div>
          <div className="text-[10px] text-muted-foreground mt-2 font-semibold">
            {getStatusCount("Ajuizada")} CDAs em Execução Fiscal
          </div>
        </div>

        {/* Card 6: Parcelado */}
        <div className="glass-panel glow-border rounded-xl p-5 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg group">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-indigo-500/60" />
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Total Parcelado</span>
            <CalendarRange className="text-indigo-400/80 group-hover:scale-110 transition-transform duration-200" size={16} />
          </div>
          <div className="text-lg font-bold text-indigo-400 mt-2 font-sans tracking-tight truncate">
            {formatCurrency(getStatusOriginalValue("Parcelada"))}
          </div>
          <div className="text-[10px] text-muted-foreground mt-2 font-semibold">
            {getStatusCount("Parcelada")} acordos ativos
          </div>
        </div>
      </div>

      {/* Grid Secundário: Detalhamento de Saldos por Status */}
      <div className="glass-panel glow-border rounded-xl p-5 space-y-4">
        <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Saldos Consolidados & Metas de Cobrança</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
          <div className="bg-popover/40 border border-border/50 rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase">Para Protesto</span>
            </div>
            <div className="text-sm font-bold text-foreground mt-1.5 font-mono">{formatCurrency(getStatusSaldoValue("Para Protesto"))}</div>
            <div className="text-[9px] text-muted-foreground mt-0.5 font-medium">{getStatusCount("Para Protesto")} CDAs pendentes</div>
          </div>
          
          <div className="bg-popover/40 border border-border/50 rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase">Protestadas</span>
            </div>
            <div className="text-sm font-bold text-foreground mt-1.5 font-mono">{formatCurrency(getStatusSaldoValue("Protestada"))}</div>
            <div className="text-[9px] text-muted-foreground mt-0.5 font-medium">Orig: {formatCurrency(getStatusOriginalValue("Protestada"))}</div>
          </div>

          <div className="bg-popover/40 border border-border/50 rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase">Ajuizadas</span>
            </div>
            <div className="text-sm font-bold text-foreground mt-1.5 font-mono">{formatCurrency(getStatusSaldoValue("Ajuizada"))}</div>
            <div className="text-[9px] text-muted-foreground mt-0.5 font-medium">Orig: {formatCurrency(getStatusOriginalValue("Ajuizada"))}</div>
          </div>

          <div className="bg-popover/40 border border-border/50 rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase">Parceladas</span>
            </div>
            <div className="text-sm font-bold text-foreground mt-1.5 font-mono">{formatCurrency(getStatusSaldoValue("Parcelada"))}</div>
            <div className="text-[9px] text-muted-foreground mt-0.5 font-medium">Orig: {formatCurrency(getStatusOriginalValue("Parcelada"))}</div>
          </div>

          <div className="bg-popover/40 border border-border/50 rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase">Quitadas</span>
            </div>
            <div className="text-sm font-bold text-emerald-400 mt-1.5 font-mono">{formatCurrency(getStatusOriginalValue("Quitada"))}</div>
            <div className="text-[9px] text-muted-foreground mt-0.5 font-medium">{getStatusCount("Quitada")} baixadas 100%</div>
          </div>

          <div className="bg-popover/40 border border-border/50 rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-gray-500" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase">Remissão</span>
            </div>
            <div className="text-sm font-bold text-muted-foreground mt-1.5 font-mono">{formatCurrency(getStatusOriginalValue("Remissão"))}</div>
            <div className="text-[9px] text-muted-foreground mt-0.5 font-medium">{getStatusCount("Remissão")} perdoadas</div>
          </div>

          <div className="bg-popover/40 border border-border/50 rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase">Prescrição</span>
            </div>
            <div className="text-sm font-bold text-purple-400 mt-1.5 font-mono">{formatCurrency(getStatusOriginalValue("Prescrição"))}</div>
            <div className="text-[9px] text-muted-foreground mt-0.5 font-medium">{getStatusCount("Prescrição")} CDAs extintas</div>
          </div>
        </div>
      </div>

      {/* Gráficos Recharts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Doughnut */}
        <div className="glass-panel glow-border rounded-xl p-5 shadow-lg">
          <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-4">Distribuição por Status (Valor Original)</h3>
          <div className="h-64 flex items-center justify-center">
            {pieData.length === 0 ? (
              <span className="text-muted-foreground text-xs font-medium">Sem dados para renderizar o gráfico.</span>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={95}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.name] || "#ccc"} className="outline-none stroke-background stroke-2" />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomRechartsTooltip />} />
                  <Legend
                    verticalAlign="bottom"
                    iconSize={8}
                    iconType="circle"
                    wrapperStyle={{ fontSize: "10px", color: "var(--muted-foreground)", paddingTop: "15px" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Gráfico 2: Bar */}
        <div className="glass-panel glow-border rounded-xl p-5 shadow-lg">
          <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-4">Valor por Status (Comparativo R$)</h3>
          <div className="h-64">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-xs font-medium">Sem dados de comparação.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <XAxis 
                    dataKey="name" 
                    tick={{ fill: "rgba(255, 255, 255, 0.4)", fontSize: 9 }}
                    axisLine={{ stroke: "rgba(255, 255, 255, 0.08)" }}
                    tickLine={false}
                  />
                  <YAxis 
                    tick={{ fill: "rgba(255, 255, 255, 0.4)", fontSize: 9 }}
                    axisLine={{ stroke: "rgba(255, 255, 255, 0.08)" }}
                    tickLine={false}
                    tickFormatter={(tick) => `R$${Number(tick / 1000).toFixed(0)}k`}
                  />
                  <Tooltip content={<CustomRechartsTooltip />} />
                  <Bar dataKey="value" radius={[5, 5, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.name] || "#ccc"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

