import React, { useState, useEffect } from "react";
import api from "../services/api";
import type { Devedor, CalculationResult, BatchCalculationResult } from "../types";
import {
  Calculator,
  Search,
  Printer,
  Loader2,
  Coins,
  ChevronRight,
  User,
  Calendar,
  AlertTriangle,
  FileText,
  Receipt,
  CheckCircle2,
  TrendingUp
} from "lucide-react";

export const Calculadora: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"individual" | "devedor">("individual");
  const [ipcaAtual, setIpcaAtual] = useState<number | null>(null);
  
  // ── ESTADOS TAB SIMULAÇÃO INDIVIDUAL ─────────────────────────────────────────
  const [simValor, setSimValor] = useState("");
  const [simVenc, setSimVenc] = useState("");
  const [simIpca, setSimIpca] = useState("");
  const [simAjuizada, setSimAjuizada] = useState(false);
  const [simResult, setSimResult] = useState<CalculationResult | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  // ── ESTADOS TAB CÁLCULO DEVEDOR ──────────────────────────────────────────────
  const [devQuery, setDevQuery] = useState("");
  const [foundDevedores, setFoundDevedores] = useState<Devedor[]>([]);
  const [selectedDev, setSelectedDev] = useState<Devedor | null>(null);
  const [batchResult, setBatchResult] = useState<BatchCalculationResult | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [devSearchLoading, setDevSearchLoading] = useState(false);

  // Carrega IPCA Atualizado na inicialização
  useEffect(() => {
    const fetchIpca = async () => {
      try {
        const res = await api.get("/calculos/ipca-atual");
        if (res.data.ipca !== null) {
          setIpcaAtual(res.data.ipca);
          setSimIpca(String(res.data.ipca));
        } else {
          setSimIpca("4.83");
        }
      } catch (err) {
        console.error("Erro ao buscar IPCA", err);
        setSimIpca("4.83");
      }
    };
    fetchIpca();
  }, []);

  // Simular Cálculo Individual
  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(simValor);
    if (isNaN(val) || val <= 0) return alert("Informe um valor original válido.");
    if (!simVenc) return alert("Selecione a data de vencimento.");
    if (!simIpca) return alert("Informe a porcentagem do IPCA.");

    setSimLoading(true);
    setSimResult(null);
    try {
      const res = await api.post("/calculos/simular", {
        valor: val,
        data_vencimento: simVenc,
        ipca: parseFloat(simIpca),
        ajuizada: simAjuizada
      });
      setSimResult(res.data);
    } catch (err: any) {
      alert(err.response?.data?.msg || "Erro ao simular débito.");
    } finally {
      setSimLoading(false);
    }
  };

  // Buscar Devedores
  useEffect(() => {
    const searchDebtors = async () => {
      if (devQuery.trim().length < 2) {
        setFoundDevedores([]);
        return;
      }
      setDevSearchLoading(true);
      try {
        const res = await api.get(`/devedores?q=${encodeURIComponent(devQuery)}&per_page=6`);
        setFoundDevedores(res.data.items);
      } catch (err) {
        console.error(err);
      } finally {
        setDevSearchLoading(false);
      }
    };

    const delayDebounce = setTimeout(searchDebtors, 350);
    return () => clearTimeout(delayDebounce);
  }, [devQuery]);

  // Executar Cálculo em Lote
  const handleSelectDevedor = async (dev: Devedor) => {
    setSelectedDev(dev);
    setFoundDevedores([]);
    setDevQuery("");
    setBatchLoading(true);
    setBatchResult(null);
    
    try {
      const ipcaVal = ipcaAtual || 4.83;
      const res = await api.get(`/calculos/devedor/${dev.id}?ipca=${ipcaVal}`);
      setBatchResult(res.data);
    } catch (err: any) {
      alert(err.response?.data?.msg || "Erro ao calcular débitos do devedor.");
    } finally {
      setBatchLoading(false);
    }
  };

  const formatCurrency = (val: number) => {
    return val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  };

  const formatPercent = (val: number) => {
    return (val * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
  };

  const formatDate = (dStr?: string | null) => {
    if (!dStr) return "-";
    const parts = dStr.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dStr;
  };

  // Impressão da Memória de Cálculo consolidada em lote
  const handlePrintSettlement = () => {
    if (!batchResult || !selectedDev) return;
    
    const today = new Date().toLocaleString("pt-BR");
    let cdasRows = "";

    batchResult.detalhes.forEach((det) => {
      if (!det.calculado) {
        cdasRows += `
          <tr style="border-bottom: 1px solid #ccc; font-size: 11px; background: #fff8f8">
            <td style="padding: 8px">CDA ${det.cda_numero || "N/A"}</td>
            <td colspan="7" style="padding: 8px; color: red; font-style: italic">
              Não pôde ser calculada: ${det.msg || "Verifique as datas da CDA"}
            </td>
          </tr>
        `;
        return;
      }

      cdasRows += `
        <tr style="border-bottom: 1px solid #ccc; font-size: 11px">
          <td style="padding: 8px; font-weight: bold">${det.cda_numero}</td>
          <td style="padding: 8px">${formatCurrency(det.prin)}</td>
          <td style="padding: 8px">${formatCurrency(det.vlCor)} (${det.ipca_percent}%)</td>
          <td style="padding: 8px">${formatCurrency(det.vlCrig)}</td>
          <td style="padding: 8px">${formatCurrency(det.vlMul)} (${det.dias} dias)</td>
          <td style="padding: 8px">${formatCurrency(det.vlJur)} (${det.meses} meses)</td>
          <td style="padding: 8px">${det.vlHon > 0 ? formatCurrency(det.vlHon) : "0,00"}</td>
          <td style="padding: 8px; font-weight: bold">${formatCurrency(det.total)}</td>
        </tr>
      `;
    });

    const printWin = window.open("", "_blank", "width=800,height=700");
    if (!printWin) return;

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Memória de Cálculo - Dívida Ativa</title>
        <style>
          body { font-family: Arial, sans-serif; color: #000; padding: 20px; font-size: 12px; }
          .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 20px; }
          h1, h2 { margin: 4px 0; }
          .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          .meta-table td { padding: 6px; border: 1px solid #ccc; }
          .data-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          .data-table th { background: #eee; border: 1px solid #aaa; padding: 8px; font-weight: bold; }
          .data-table td { border: 1px solid #ccc; padding: 8px; text-align: center; }
          .totals { font-size: 14px; font-weight: bold; margin-top: 25px; text-align: right; background: #f9f9f9; padding: 10px; border: 1px solid #bbb; }
          footer { font-size: 10px; color: #666; text-align: center; margin-top: 40px; border-top: 1px dotted #ccc; padding-top: 6px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>PREFEITURA MUNICIPAL DE MAFRA / SC</h1>
          <h2>Secretaria de Fazenda e Arrecadação</h2>
          <h3>Demonstrativo de Atualização de Débito</h3>
        </div>

        <table class="meta-table">
          <tr>
            <td><b>Contribuinte/Devedor:</b> ${batchResult.devedor_nome}</td>
            <td><b>Código Cadastral:</b> ${selectedDev.codigo}</td>
          </tr>
          <tr>
            <td><b>CPF / CNPJ:</b> ${selectedDev.cpf_cnpj}</td>
            <td><b>Data da Emissão:</b> ${today}</td>
          </tr>
        </table>

        <h3>Certidões de Dívida Ativa Calculadas (IPCA 12m: ${ipcaAtual || "4.83"}%)</h3>
        <table class="data-table">
          <thead>
            <tr>
              <th>CDA</th>
              <th>Principal</th>
              <th>Monetário</th>
              <th>Corrigido</th>
              <th>Multa (0.33%)</th>
              <th>Juros (1%)</th>
              <th>Honorários</th>
              <th>Subtotal/Total</th>
            </tr>
          </thead>
          <tbody>
            ${cdasRows}
          </tbody>
        </table>

        <div class="totals">
          <div>Honorários Sucumbenciais / Advocatícios: ${formatCurrency(batchResult.total_honorarios)}</div>
          <div style="font-size: 16px; margin-top: 5px; color: #c00">TOTAL ATUALIZADO DO DÉBITO: ${formatCurrency(batchResult.total_geral)}</div>
        </div>

        <div style="margin-top: 40px; text-align: center">
          <p>Mafra/SC, _________ de ________________________ de ____________.</p>
          <br><br>
          <p>____________________________________________________________________</p>
          <p>Assinatura do Operador / Agente Tributário</p>
        </div>

        <footer>Memória de cálculo emitida eletronicamente. Fórmulas aplicadas: Correção IPCA12m, Multa de Mora diária limitada a 20%, Juros 1%/mês e Honorários 10% (CDAs Ajuizadas).</footer>
      </body>
      </html>
    `);

    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  // Impressão da simulação avulsa
  const handlePrintSimulation = () => {
    if (!simResult) return;
    
    const today = new Date().toLocaleString("pt-BR");
    const printWin = window.open("", "_blank", "width=800,height=700");
    if (!printWin) return;

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Simulação de Débito - Dívida Ativa</title>
        <style>
          body { font-family: Arial, sans-serif; color: #000; padding: 20px; font-size: 12px; }
          .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 20px; }
          h1, h2 { margin: 4px 0; }
          .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          .meta-table td { padding: 6px; border: 1px solid #ccc; }
          .data-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          .data-table th { background: #eee; border: 1px solid #aaa; padding: 8px; font-weight: bold; }
          .data-table td { border: 1px solid #ccc; padding: 8px; text-align: center; }
          .totals { font-size: 14px; font-weight: bold; margin-top: 25px; text-align: right; background: #f9f9f9; padding: 10px; border: 1px solid #bbb; }
          footer { font-size: 10px; color: #666; text-align: center; margin-top: 40px; border-top: 1px dotted #ccc; padding-top: 6px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>PREFEITURA MUNICIPAL DE MAFRA / SC</h1>
          <h2>Secretaria de Fazenda e Arrecadação</h2>
          <h3>Simulativo de Atualização de Débito</h3>
        </div>

        <table class="meta-table">
          <tr>
            <td><b>Tipo de Simulação:</b> Lançamento Manual Avulso</td>
            <td><b>Data da Emissão:</b> ${today}</td>
          </tr>
          <tr>
            <td><b>Vencimento do Débito:</b> ${formatDate(simVenc)}</td>
            <td><b>Atraso Acumulado:</b> ${simResult.dias} dias (${simResult.meses} meses)</td>
          </tr>
        </table>

        <h3>Memória de Cálculo</h3>
        <table class="data-table">
          <thead>
            <tr>
              <th>Descrição</th>
              <th>Alíquota / Fator</th>
              <th>Valor Base</th>
              <th>Valor Calculado</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="text-align: left;">Principal Original</td>
              <td>-</td>
              <td>-</td>
              <td>${formatCurrency(simResult.prin)}</td>
            </tr>
            <tr>
              <td style="text-align: left;">Atualização Monetária (IPCA)</td>
              <td>${simResult.ipca_percent}%</td>
              <td>${formatCurrency(simResult.prin)}</td>
              <td>+${formatCurrency(simResult.vlCor)}</td>
            </tr>
            <tr style="font-weight: bold; background-color: #fafafa;">
              <td style="text-align: left;">Subtotal Corrigido</td>
              <td>-</td>
              <td>-</td>
              <td>${formatCurrency(simResult.vlCrig)}</td>
            </tr>
            <tr>
              <td style="text-align: left;">Multa de Mora</td>
              <td>${formatPercent(simResult.pMul)} (0.33%/dia)</td>
              <td>${formatCurrency(simResult.vlCrig)}</td>
              <td>+${formatCurrency(simResult.vlMul)}</td>
            </tr>
            <tr>
              <td style="text-align: left;">Juros de Mora</td>
              <td>${simResult.meses}% (1%/mês)</td>
              <td>${formatCurrency(simResult.vlCrig)}</td>
              <td>+${formatCurrency(simResult.vlJur)}</td>
            </tr>
            <tr>
              <td style="text-align: left;">Honorários de Execução</td>
              <td>${simResult.vlHon > 0 ? "10%" : "0%"}</td>
              <td>${formatCurrency(simResult.sub)}</td>
              <td>+${formatCurrency(simResult.vlHon)}</td>
            </tr>
          </tbody>
        </table>

        <div class="totals">
          <div style="font-size: 16px; color: #c00">TOTAL GERAL ATUALIZADO: ${formatCurrency(simResult.total)}</div>
        </div>

        <div style="margin-top: 40px; text-align: center">
          <p>Mafra/SC, _________ de ________________________ de ____________.</p>
          <br><br>
          <p>____________________________________________________________________</p>
          <p>Assinatura do Operador / Agente Tributário</p>
        </div>

        <footer>Demonstrativo gerado de forma simulada. Fórmulas aplicadas: Correção IPCA, Multa de Mora diária limitada a 20%, Juros 1%/mês e Honorários 10% (se ajuizada).</footer>
      </body>
      </html>
    `);

    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-border/40 pb-5">
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <Calculator className="text-accent" size={24} />
            Calculadora de Liquidação
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Simule e atualize débitos inscritos em dívida ativa com juros, multas e correção monetária.
          </p>
        </div>
        
        {ipcaAtual !== null && (
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1.5 rounded-lg text-emerald-400 text-xs font-semibold shadow-glow animate-fade-in shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block" />
            IPCA 12m (IBGE): {ipcaAtual}%
          </div>
        )}
      </div>

      {/* Custom Shadcn-like Tab Bar */}
      <div className="flex p-1 bg-secondary/30 border border-border/55 rounded-lg max-w-md">
        <button
          onClick={() => setActiveTab("individual")}
          className={`flex-1 py-2 px-4 rounded-md font-semibold text-xs tracking-wider uppercase transition-all duration-200 flex items-center justify-center gap-1.5 ${
            activeTab === "individual"
              ? "bg-accent text-white shadow-glow"
              : "text-textSecondary hover:text-textPrimary hover:bg-secondary/40"
          }`}
        >
          <Coins size={14} />
          Simulador Avulso
        </button>
        <button
          onClick={() => setActiveTab("devedor")}
          className={`flex-1 py-2 px-4 rounded-md font-semibold text-xs tracking-wider uppercase transition-all duration-200 flex items-center justify-center gap-1.5 ${
            activeTab === "devedor"
              ? "bg-accent text-white shadow-glow"
              : "text-textSecondary hover:text-textPrimary hover:bg-secondary/40"
          }`}
        >
          <User size={14} />
          Cálculo Devedor
        </button>
      </div>

      {/* ── SEÇÃO 1: SIMULADOR INDIVIDUAL ────────────────────────────────────────── */}
      {activeTab === "individual" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-slide-up">
          {/* Parâmetros */}
          <form onSubmit={handleSimulate} className="lg:col-span-5 glass-panel glow-border p-6 rounded-xl space-y-4 shadow-large">
            <div>
              <h3 className="text-xs font-bold text-textPrimary uppercase tracking-widest border-b border-border/40 pb-2 flex items-center gap-1.5">
                <Coins size={14} className="text-accent" />
                Parâmetros do Débito
              </h3>
              <p className="text-[10px] text-muted-foreground mt-1">Insira os dados base para a simulação de correção do débito.</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Valor Original (R$) *</label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold">R$</div>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0,00"
                  value={simValor}
                  onChange={(e) => setSimValor(e.target.value)}
                  className="pl-9 text-xs"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Data do Vencimento *</label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                <input
                  type="date"
                  value={simVenc}
                  onChange={(e) => setSimVenc(e.target.value)}
                  className="pl-9 text-xs"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Fator IPCA Anual (%) *</label>
              <div className="relative">
                <TrendingUp className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Ex: 4.83"
                  value={simIpca}
                  onChange={(e) => setSimIpca(e.target.value)}
                  className="pl-9 pr-8 text-xs font-mono"
                  required
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold">%</span>
              </div>
              {ipcaAtual !== null && (
                <div className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                  <CheckCircle2 size={11} />
                  Usando taxa atual de {ipcaAtual}% do IBGE.
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 py-2 px-3 bg-secondary/20 border border-border/40 rounded-lg">
              <input
                type="checkbox"
                id="simAjuizada"
                checked={simAjuizada}
                onChange={(e) => setSimAjuizada(e.target.checked)}
                className="w-4 h-4 rounded text-accent bg-popover border-border/80 cursor-pointer focus:ring-accent"
              />
              <label htmlFor="simAjuizada" className="text-xs font-semibold text-textSecondary cursor-pointer select-none">
                Débito Ajuizado? (+10% Honorários)
              </label>
            </div>

            <button
              type="submit"
              disabled={simLoading}
              className="w-full bg-accent hover:bg-accent/90 text-white py-2.5 rounded-lg font-semibold text-xs transition-all duration-150 flex items-center justify-center gap-1.5 mt-2 shadow-sm shadow-accent/15 active:scale-[0.98]"
            >
              {simLoading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Calculando atualização...
                </>
              ) : (
                <>
                  <Calculator size={14} />
                  Calcular Débito
                </>
              )}
            </button>
          </form>

          {/* Resultado Detalhado */}
          <div className="lg:col-span-7 glass-panel glow-border rounded-xl shadow-large overflow-hidden min-h-[350px] flex flex-col">
            <div className="p-4 border-b border-border bg-secondary/25 font-bold text-textPrimary text-xs uppercase tracking-wider flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Receipt size={14} className="text-accent" />
                <span>Memória de Cálculo Simulada</span>
              </div>
              {simResult && (
                <button
                  onClick={handlePrintSimulation}
                  className="px-2.5 py-1 bg-secondary hover:bg-accent hover:text-white text-textPrimary text-[10px] font-bold rounded border border-border/60 transition-all flex items-center gap-1.5"
                >
                  <Printer size={12} />
                  Imprimir
                </button>
              )}
            </div>
            
            {simLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-textSecondary">
                <Loader2 className="animate-spin text-accent" size={28} />
                <span className="text-xs">Processando fórmulas matemáticas...</span>
              </div>
            ) : !simResult ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-textMuted text-xs space-y-3">
                <div className="p-4 bg-secondary/20 rounded-full text-muted-foreground">
                  <Calculator size={28} />
                </div>
                <span className="max-w-xs block leading-relaxed">
                  Aguardando parâmetros. Preencha os campos ao lado e clique em "Calcular Débito" para exibir a memória descritiva.
                </span>
              </div>
            ) : (
              <div className="p-6 space-y-5 animate-slide-up flex-1 flex flex-col justify-between">
                {/* Visual Cupom Fiscal Premium */}
                <div className="relative p-6 bg-secondary/15 border border-border/60 rounded-xl font-mono text-xs text-textSecondary space-y-4">
                  {/* Cabeçalho do demonstrativo */}
                  <div className="text-center pb-4 border-b border-dashed border-border/80 space-y-1">
                    <div className="font-sans font-bold text-sm text-textPrimary tracking-wide">PREFEITURA MUNICIPAL DE MAFRA</div>
                    <div className="text-[10px] text-textMuted uppercase font-sans">Secretaria de Fazenda e Arrecadação</div>
                    <div className="text-[10px] font-bold text-accent tracking-widest mt-2 uppercase font-sans">** DEMONSTRATIVO SIMULADO **</div>
                  </div>

                  {/* Informações base */}
                  <div className="grid grid-cols-2 gap-y-1 text-[11px] border-b border-dashed border-border/80 pb-3">
                    <div>Data Simulação:</div>
                    <div className="text-right text-textPrimary">{new Date().toLocaleDateString("pt-BR")}</div>
                    <div>Data Vencimento:</div>
                    <div className="text-right text-textPrimary">{formatDate(simVenc)}</div>
                    <div>Dias em Atraso:</div>
                    <div className="text-right text-textPrimary">{simResult.dias} dias</div>
                    <div>Meses de Juros:</div>
                    <div className="text-right text-textPrimary">{simResult.meses} meses</div>
                    <div>IPCA Reajuste:</div>
                    <div className="text-right text-textPrimary">{simResult.ipca_percent}%</div>
                  </div>

                  {/* Itens detalhados */}
                  <div className="space-y-2 border-b border-dashed border-border/80 pb-4">
                    <div className="flex justify-between">
                      <span>(+) VALOR PRINCIPAL ORIGINAL:</span>
                      <span className="text-textPrimary font-semibold">{formatCurrency(simResult.prin)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>(+) CORREÇÃO MONETÁRIA IPCA:</span>
                      <span className="text-textPrimary">{formatCurrency(simResult.vlCor)}</span>
                    </div>
                    <div className="flex justify-between text-textPrimary font-bold">
                      <span>(=) SUB-TOTAL CORRIGIDO:</span>
                      <span>{formatCurrency(simResult.vlCrig)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>(+) MULTA MORA ({formatPercent(simResult.pMul)}):</span>
                      <span className="text-textPrimary">{formatCurrency(simResult.vlMul)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>(+) JUROS MORA ({simResult.meses}%):</span>
                      <span className="text-textPrimary">{formatCurrency(simResult.vlJur)}</span>
                    </div>
                    {simResult.vlHon > 0 && (
                      <div className="flex justify-between">
                        <span>(+) HONORÁRIOS ADVOCATÍCIOS (10%):</span>
                        <span className="text-textPrimary">{formatCurrency(simResult.vlHon)}</span>
                      </div>
                    )}
                  </div>

                  {/* Total Consolidação */}
                  <div className="bg-secondary/40 border border-border/85 p-4 rounded-lg flex justify-between items-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-xl pointer-events-none" />
                    <div>
                      <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider font-sans">VALOR TOTAL ATUALIZADO</div>
                      <div className="text-xl font-bold text-emerald-400 mt-0.5">{formatCurrency(simResult.total)}</div>
                    </div>
                    <div className="text-right text-[10px] text-muted-foreground font-sans">
                      <div>Calculado conforme</div>
                      <div>Lei Orgânica Tributária</div>
                    </div>
                  </div>
                </div>

                <div className="text-[10px] text-muted-foreground text-center italic mt-2">
                  * Este documento é apenas uma simulação sem valor fiscal ou efeito de quitação imediata de CDAs ativas.
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SEÇÃO 2: CÁLCULO POR DEVEDOR ──────────────────────────────────────────── */}
      {activeTab === "devedor" && (
        <div className="space-y-5 animate-slide-up">
          {/* Caixa de Pesquisa do Devedor */}
          <div className="glass-panel glow-border p-5 rounded-xl shadow-large relative">
            <h3 className="text-xs font-bold text-textPrimary uppercase tracking-widest mb-3 flex items-center gap-1.5">
              <Search size={14} className="text-accent" />
              Pesquisar Devedor
            </h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={15} />
              <input
                type="search"
                placeholder="Busque por Nome, Razão Social, CPF/CNPJ ou código cadastral do devedor..."
                value={devQuery}
                onChange={(e) => setDevQuery(e.target.value)}
                className="pl-9 text-xs"
              />
              {devSearchLoading && (
                <Loader2 className="animate-spin text-accent absolute right-3 top-1/2 -translate-y-1/2" size={15} />
              )}
            </div>

            {/* Resultados Flutuantes */}
            {foundDevedores.length > 0 && (
              <div className="absolute left-5 right-5 mt-1.5 bg-popover/95 backdrop-blur-md border border-border/80 rounded-lg shadow-large overflow-hidden z-50 divide-y divide-border/60 animate-slide-up">
                {foundDevedores.map((dev) => (
                  <div
                    key={dev.id}
                    onClick={() => handleSelectDevedor(dev)}
                    className="p-3.5 hover:bg-secondary/45 hover:border-l-2 hover:border-accent cursor-pointer flex justify-between items-center text-xs transition-all duration-150"
                  >
                    <div>
                      <strong className="text-textPrimary text-xs font-semibold">{dev.nome_razao}</strong>
                      <div className="text-[10px] text-muted-foreground font-mono mt-0.5">Código: {dev.codigo} | CPF/CNPJ: {dev.cpf_cnpj}</div>
                    </div>
                    <div className="flex items-center gap-1.5 text-textSecondary text-[11px] font-semibold">
                      <span>Selecionar</span>
                      <ChevronRight size={14} className="text-muted-foreground" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Resultado em Lote */}
          {selectedDev && (
            <div className="glass-panel border-border/75 rounded-xl shadow-large overflow-hidden">
              {/* Header Devedor */}
              <div className="p-5 border-b border-border/60 bg-secondary/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-start gap-2.5">
                  <div className="p-2.5 bg-accent/15 border border-accent/25 rounded-xl text-accent shadow-glow">
                    <User size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground text-sm tracking-tight">{selectedDev.nome_razao}</h3>
                    <span className="text-[10px] text-muted-foreground font-mono block mt-0.5">
                      Código: {selectedDev.codigo} | Doc: {selectedDev.cpf_cnpj}
                    </span>
                  </div>
                </div>
                
                {batchResult && (
                  <button
                    onClick={handlePrintSettlement}
                    className="w-full sm:w-auto px-4 py-2 bg-accent hover:bg-accent/90 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all duration-150 shadow-sm shadow-accent/15 active:scale-[0.98]"
                  >
                    <Printer size={13} />
                    Imprimir Demonstrativo
                  </button>
                )}
              </div>

              {batchLoading ? (
                <div className="p-24 flex flex-col items-center justify-center gap-2.5 text-textSecondary">
                  <Loader2 className="animate-spin text-accent" size={32} />
                  <span className="text-xs font-semibold">Efetuando cálculo indexado de todas as CDAs...</span>
                </div>
              ) : batchResult ? (
                <div className="p-6 space-y-6">
                  {/* Totais Gerais Consolidados */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-popover/35 border border-border/50 p-4 rounded-xl relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/5 rounded-full blur-lg" />
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Total Geral Consolidado</span>
                      <div className="text-xl font-bold text-emerald-400 mt-1 font-mono">
                        {formatCurrency(batchResult.total_geral)}
                      </div>
                    </div>
                    
                    <div className="bg-popover/35 border border-border/50 p-4 rounded-xl relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-16 h-16 bg-accent/5 rounded-full blur-lg" />
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Honorários Advocatícios (10%)</span>
                      <div className="text-xl font-bold text-accent mt-1 font-mono">
                        {formatCurrency(batchResult.total_honorarios)}
                      </div>
                    </div>
                    
                    <div className="bg-popover/35 border border-border/50 p-4 rounded-xl relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-16 h-16 bg-purple-500/5 rounded-full blur-lg" />
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">CDAs Processadas</span>
                      <div className="text-xl font-bold text-textPrimary mt-1 font-sans">
                        {batchResult.detalhes.filter(d => d.calculado).length} de {batchResult.detalhes.length}
                      </div>
                    </div>
                  </div>

                  {/* Lista de Cálculos */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-textSecondary uppercase tracking-widest border-b border-border/40 pb-2">
                      Detalhamento de Atualização das Certidões
                    </h4>
                    
                    <div className="space-y-3.5">
                      {batchResult.detalhes.map((det, idx) => {
                        if (!det.calculado) {
                          return (
                            <div key={idx} className="p-4 bg-destructive/10 border border-destructive/20 rounded-xl flex items-start gap-3 text-xs text-destructive-foreground">
                              <AlertTriangle className="text-destructive shrink-0 mt-0.5" size={16} />
                              <div className="space-y-0.5">
                                <span className="font-mono font-bold text-textPrimary block text-xs">CDA {det.cda_numero}</span>
                                <p className="text-[11px] text-textSecondary leading-relaxed">
                                  Falha no cálculo: {det.msg || "Verifique as datas da CDA."}
                                </p>
                                <span className="block text-[10px] text-muted-foreground font-mono mt-1">
                                  Saldo original em aberto registrado: {formatCurrency(det.saldo_devedor || 0)}
                                </span>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div key={idx} className="bg-popover/35 border border-border/50 p-5 rounded-xl space-y-4 transition-all duration-150 hover:bg-popover/50">
                            {/* Titulo CDA */}
                            <div className="flex justify-between items-center text-xs border-b border-border/30 pb-2.5">
                              <div className="flex items-center gap-2">
                                <FileText size={14} className="text-accent" />
                                <span className="font-mono font-bold text-textPrimary text-sm">CDA {det.cda_numero}</span>
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                                  det.ajuiz
                                    ? "bg-red-500/10 text-red-400 border-red-500/20"
                                    : "bg-orange-500/10 text-orange-400 border-orange-500/20"
                                }`}>
                                  {det.ajuiz ? "Ajuizada" : "Protestada"}
                                </span>
                              </div>
                              <span className="font-bold text-emerald-400 text-sm font-mono">
                                {formatCurrency(det.total)}
                              </span>
                            </div>

                            {/* Detalhamento de valores */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                              <div className="space-y-0.5">
                                <span className="text-[9px] text-muted-foreground uppercase font-semibold block tracking-wider">Principal Corrigido</span>
                                <span className="font-mono font-bold text-textPrimary text-xs block">{formatCurrency(det.vlCrig)}</span>
                                <span className="text-[9px] text-muted-foreground font-mono block">orig: {formatCurrency(det.prin)} (+{det.ipca_percent}%)</span>
                              </div>
                              <div className="space-y-0.5">
                                <span className="text-[9px] text-muted-foreground uppercase font-semibold block tracking-wider">Multa de Mora</span>
                                <span className="font-mono font-bold text-textPrimary text-xs block">{formatCurrency(det.vlMul)}</span>
                                <span className="text-[9px] text-muted-foreground font-mono block">({det.dias} dias atraso | 0.33% d)</span>
                              </div>
                              <div className="space-y-0.5">
                                <span className="text-[9px] text-muted-foreground uppercase font-semibold block tracking-wider">Juros de Mora</span>
                                <span className="font-mono font-bold text-textPrimary text-xs block">{formatCurrency(det.vlJur)}</span>
                                <span className="text-[9px] text-muted-foreground font-mono block">({det.meses} meses | 1.0% m)</span>
                              </div>
                              <div className="space-y-0.5">
                                <span className="text-[9px] text-muted-foreground uppercase font-semibold block tracking-wider">Honorários</span>
                                <span className="font-mono font-bold text-textPrimary text-xs block">
                                  {det.vlHon > 0 ? formatCurrency(det.vlHon) : "R$ 0,00"}
                                </span>
                                <span className="text-[9px] text-muted-foreground font-mono block">
                                  {det.ajuiz ? "10% de execução" : "0% (não ajuizada)"}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-12 text-center text-textMuted text-xs">
                  Sem dados calculados. Pesquise e selecione um devedor acima.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
