import React, { useState, useEffect } from "react";
import api from "../services/api";
import type { IPCAStatus, IPCAConfigLog } from "../types";
import {
  Settings,
  RefreshCw,
  Edit3,
  Calendar,
  AlertCircle,
  Database,
  CheckCircle2,
  TrendingUp,
  Clock,
  ArrowRight
} from "lucide-react";

export const ConfigPage: React.FC = () => {
  const [ipcaStatus, setIpcaStatus] = useState<IPCAStatus | null>(null);
  const [logs, setLogs] = useState<IPCAConfigLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [updatingManual, setUpdatingManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Campos do formulário manual
  const [ipcaManual, setIpcaManual] = useState("");
  const [periodoManual, setPeriodoManual] = useState("");
  const [showManualForm, setShowManualForm] = useState(false);

  const fetchConfigAndLogs = async () => {
    setError(null);
    try {
      const [statusRes, logsRes] = await Promise.all([
        api.get("/calculos/ipca-atual"),
        api.get("/calculos/ipca-config/historico")
      ]);
      setIpcaStatus(statusRes.data);
      setLogs(logsRes.data);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.msg || "Erro ao carregar configurações de IPCA.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigAndLogs();
  }, []);

  const handleSyncIBGE = async () => {
    setSyncing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post("/calculos/ipca-config/atualizar");
      setIpcaStatus(res.data);
      setSuccess("Taxa IPCA sincronizada com a API do IBGE com sucesso!");
      
      // Atualiza os logs
      const logsRes = await api.get("/calculos/ipca-config/historico");
      setLogs(logsRes.data);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.msg || "Falha ao sincronizar IPCA com o IBGE.");
    } finally {
      setSyncing(false);
    }
  };

  const handleManualOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipcaManual || !periodoManual) {
      setError("Por favor, preencha todos os campos do ajuste manual.");
      return;
    }

    const ipcaValue = parseFloat(ipcaManual);
    if (isNaN(ipcaValue) || ipcaValue < 0) {
      setError("Por favor, insira um valor percentual de IPCA válido.");
      return;
    }

    setUpdatingManual(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post("/calculos/ipca-config/manual", {
        ipca: ipcaValue,
        periodo: periodoManual
      });
      setIpcaStatus(res.data);
      setSuccess("Ajuste manual de IPCA aplicado com sucesso!");
      setIpcaManual("");
      setPeriodoManual("");
      setShowManualForm(false);

      // Atualiza os logs
      const logsRes = await api.get("/calculos/ipca-config/historico");
      setLogs(logsRes.data);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.msg || "Falha ao aplicar sobreposição manual de IPCA.");
    } finally {
      setUpdatingManual(false);
    }
  };

  const isManualRate = (periodo?: string) => {
    if (!periodo) return false;
    const lower = periodo.toLowerCase();
    return lower.includes("manual") || lower.includes("sobrepos") || lower.includes("padrão");
  };

  return (
    <div className="space-y-6 select-none animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
          <Settings className="text-blue-400" size={22} />
          Configurações de IPCA (Correção Monetária)
        </h1>
        <p className="text-xs text-textSecondary">
          Gerencie o índice acumulado do IPCA de 12 meses usado para atualizar o saldo devedor das CDAs ativas do município.
        </p>
      </div>

      {/* Alertas */}
      {error && (
        <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 text-xs flex items-center gap-3">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl border border-green-500/20 bg-green-500/5 text-green-400 text-xs flex items-center gap-3">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Card Esquerda - Status IPCA Ativo */}
          <div className="lg:col-span-1 bg-card/45 backdrop-blur-md border border-border/50 rounded-xl p-6 flex flex-col justify-between shadow-sm relative overflow-hidden group">
            {/* Glow decorativo de background */}
            <div className="absolute -right-16 -top-16 w-36 h-36 bg-blue-500/5 rounded-full blur-3xl group-hover:bg-blue-500/10 transition-all duration-300 pointer-events-none"></div>
            
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-textMuted uppercase tracking-widest">Taxa de Correção Ativa</span>
                {isManualRate(ipcaStatus?.periodo) ? (
                  <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase">
                    Ajuste Manual
                  </span>
                ) : (
                  <span className="bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase">
                    Sincronizado (IBGE)
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-foreground tracking-tight">
                  {ipcaStatus?.ipca?.toFixed(2) ?? "4.83"}%
                </span>
                <span className="text-xs text-textSecondary font-medium">acumulado 12 meses</span>
              </div>

              <div className="space-y-3 pt-4 border-t border-border/30 text-xs">
                <div className="flex justify-between">
                  <span className="text-textSecondary flex items-center gap-1.5">
                    <Calendar size={13} className="text-textMuted" />
                    Período Ref.:
                  </span>
                  <span className="font-semibold text-foreground font-mono">
                    {ipcaStatus?.periodo || "Não disponível"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-textSecondary flex items-center gap-1.5">
                    <Clock size={13} className="text-textMuted" />
                    Última Atualização:
                  </span>
                  <span className="text-textSecondary font-mono">
                    {ipcaStatus?.atualizado_em
                      ? new Date(ipcaStatus.atualizado_em).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      : "Nunca atualizado"}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-6 text-[10px] text-textMuted leading-relaxed">
              * Esse percentual é aplicado automaticamente sobre o principal corrigido em todas as simulações e cálculos de CDAs vigentes no sistema.
            </div>
          </div>

          {/* Card Direita - Operações de Configuração */}
          <div className="lg:col-span-2 space-y-6">
            {/* Ações Rápidas */}
            <div className="bg-card/45 backdrop-blur-md border border-border/50 rounded-xl p-6 shadow-sm">
              <h2 className="text-xs font-bold text-textMuted uppercase tracking-widest mb-4">Ações do Servidor de Atualização</h2>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Botão de Sincronização Automática */}
                <div className="border border-border/40 bg-secondary/15 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-border/80 transition-colors">
                  <div>
                    <h3 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Database size={14} className="text-blue-400" />
                      Sincronização IBGE
                    </h3>
                    <p className="text-[11px] text-textSecondary mt-1 leading-relaxed">
                      Consulta a API oficial do IBGE e atualiza a taxa baseada na série de variação acumulada de 12 meses.
                    </p>
                  </div>
                  
                  <button
                    onClick={handleSyncIBGE}
                    disabled={syncing || updatingManual}
                    className="w-full mt-2 py-2 px-3 bg-secondary text-foreground hover:bg-secondary/80 border border-border/50 text-xs font-medium rounded-lg flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={`${syncing ? "animate-spin text-accent" : "text-textSecondary"}`} />
                    {syncing ? "Sincronizando..." : "Sincronizar Taxa Agora"}
                  </button>
                </div>

                {/* Botão de Edição Manual */}
                <div className="border border-border/40 bg-secondary/15 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-border/80 transition-colors">
                  <div>
                    <h3 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Edit3 size={14} className="text-amber-400" />
                      Sobreposição Manual
                    </h3>
                    <p className="text-[11px] text-textSecondary mt-1 leading-relaxed">
                      Força um valor personalizado e um identificador de período. Útil em auditorias judiciais ou taxas de contingência.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setShowManualForm(!showManualForm);
                      setIpcaManual(ipcaStatus?.ipca?.toString() || "");
                      setPeriodoManual(ipcaStatus?.periodo || "");
                    }}
                    disabled={syncing}
                    className={`w-full mt-2 py-2 px-3 text-xs font-medium rounded-lg flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] border ${
                      showManualForm
                        ? "bg-accent/10 border-accent/30 text-accent hover:bg-accent/15"
                        : "bg-secondary text-foreground hover:bg-secondary/80 border-border/50"
                    }`}
                  >
                    <Edit3 size={13} />
                    {showManualForm ? "Fechar Painel Manual" : "Alterar Taxa Manualmente"}
                  </button>
                </div>
              </div>

              {/* Formulário de Sobreposição Manual */}
              {showManualForm && (
                <form onSubmit={handleManualOverride} className="mt-6 pt-6 border-t border-border/40 space-y-4 animate-slide-up">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="ipca-manual-input" className="text-[10px] font-bold text-textMuted uppercase tracking-wider">
                        IPCA Acumulado 12 Meses (%)
                      </label>
                      <div className="relative">
                        <TrendingUp size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
                        <input
                          id="ipca-manual-input"
                          type="number"
                          step="0.0001"
                          min="0"
                          value={ipcaManual}
                          onChange={(e) => setIpcaManual(e.target.value)}
                          placeholder="Ex: 5.25"
                          className="w-full pl-9 pr-4 py-2 bg-secondary/30 border border-border/50 rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="periodo-manual-input" className="text-[10px] font-bold text-textMuted uppercase tracking-wider">
                        Período de Referência (Mês/Ano ou Descrição)
                      </label>
                      <div className="relative">
                        <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
                        <input
                          id="periodo-manual-input"
                          type="text"
                          value={periodoManual}
                          onChange={(e) => setPeriodoManual(e.target.value)}
                          placeholder="Ex: 05/2026 ou Ajuste Especial"
                          className="w-full pl-9 pr-4 py-2 bg-secondary/30 border border-border/50 rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowManualForm(false)}
                      className="px-4 py-2 bg-secondary/40 hover:bg-secondary/60 text-textSecondary border border-border/30 text-xs font-medium rounded-lg transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={updatingManual}
                      className="px-4 py-2 bg-accent hover:bg-accent/90 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-all duration-150 active:scale-[0.97]"
                    >
                      {updatingManual ? "Aplicando..." : "Salvar Sobreposição"}
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Seção Histórico de Atualizações */}
      <div className="bg-card/45 backdrop-blur-md border border-border/50 rounded-xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-border/50 bg-secondary/10 flex items-center justify-between">
          <h2 className="text-xs font-bold text-textMuted uppercase tracking-widest flex items-center gap-2">
            <Clock size={14} className="text-blue-400" />
            Histórico de Atualizações do IPCA
          </h2>
        </div>

        {logs.length === 0 ? (
          <div className="px-6 py-12 text-center text-textSecondary text-xs">
            Nenhuma atualização registrada no histórico.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border/40 text-textMuted bg-secondary/5 font-semibold">
                  <th className="px-6 py-3 font-semibold w-52">Data / Hora</th>
                  <th className="px-6 py-3 font-semibold w-40">Taxa Aplicada (%)</th>
                  <th className="px-6 py-3 font-semibold w-44">Período de Referência</th>
                  <th className="px-6 py-3 font-semibold w-40">Tipo de Ajuste</th>
                  <th className="px-6 py-3 font-semibold text-right">CDAs Ativas Recalculadas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/20">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-secondary/15 transition-colors">
                    {/* Data/Hora */}
                    <td className="px-6 py-3.5 text-textSecondary font-mono whitespace-nowrap">
                      {log.calculado_em
                        ? new Date(log.calculado_em).toLocaleString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit"
                          })
                        : "Não registrada"}
                    </td>

                    {/* Taxa Aplicada */}
                    <td className="px-6 py-3.5 font-bold text-foreground font-mono">
                      {log.ipca.toFixed(4)}%
                    </td>

                    {/* Período de Referência */}
                    <td className="px-6 py-3.5 text-textSecondary font-semibold">
                      {log.periodo_ref}
                    </td>

                    {/* Tipo de Ajuste */}
                    <td className="px-6 py-3.5">
                      {isManualRate(log.periodo_ref) ? (
                        <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2.5 py-0.5 rounded-full text-[9px] font-bold tracking-wide uppercase">
                          Manual
                        </span>
                      ) : (
                        <span className="bg-green-500/10 text-green-400 border border-green-500/20 px-2.5 py-0.5 rounded-full text-[9px] font-bold tracking-wide uppercase">
                          Automático
                        </span>
                      )}
                    </td>

                    {/* CDAs Ativas Recalculadas */}
                    <td className="px-6 py-3.5 text-right font-mono font-semibold text-foreground">
                      {log.cdas_atualizadas}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
