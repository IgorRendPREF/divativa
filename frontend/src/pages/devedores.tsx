import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/auth-context";
import type { Devedor, CDA, Baixa, CDAStatusType, TipoBaixaType } from "../types";
import {
  Search,
  Eye,
  Edit2,
  Trash2,
  Printer,
  X,
  PlusCircle,
  ArrowRight,
  Calendar,
  FileText,
  User
} from "lucide-react";

export const Devedores: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  
  // ── ESTADOS PRINCIPAIS ────────────────────────────────────────────────────────
  const [devedores, setDevedores] = useState<Devedor[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage] = useState(25);
  const [sortCol, setSortCol] = useState<string>("nome_razao");
  const [sortDir, setSortDir] = useState<1 | -1>(1);

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dtInicio, setDtInicio] = useState("");
  const [dtFim, setDtFim] = useState("");

  // Modais
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedDevedor, setSelectedDevedor] = useState<Devedor | null>(null);
  
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);

  // Estados do Formulário
  const [fCodigo, setFCodigo] = useState("");
  const [fCpfCnpj, setFCpfCnpj] = useState("");
  const [fNomeRazao, setFNomeRazao] = useState("");
  const [fObservacoes, setFObservacoes] = useState("");
  const [fCDAs, setFCDAs] = useState<CDA[]>([]);

  // CDA em edição temporária (na barra de inclusão do formulário)
  const [nCNum, setNCNum] = useState("");
  const [nCVal, setNCVal] = useState("");

  // Refs para Foco Automático
  const codigoInputRef = useRef<HTMLInputElement>(null);

  // Validação Matemática de CPF/CNPJ (Módulo 11)
  const isValidCPF = (cpf: string): boolean => {
    const clean = cpf.replace(/\D/g, "");
    if (clean.length !== 11 || /^(\d)\1{10}$/.test(clean)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += parseInt(clean[i]) * (10 - i);
    let check = 11 - (sum % 11);
    if (check === 10 || check === 11) check = 0;
    if (check !== parseInt(clean[9])) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(clean[i]) * (11 - i);
    check = 11 - (sum % 11);
    if (check === 10 || check === 11) check = 0;
    if (check !== parseInt(clean[10])) return false;
    return true;
  };

  const isValidCNPJ = (cnpj: string): boolean => {
    const clean = cnpj.replace(/\D/g, "");
    if (clean.length !== 14 || /^(\d)\1{13}$/.test(clean)) return false;
    let length = clean.length - 2;
    let numbers = clean.substring(0, length);
    const digits = clean.substring(length);
    let sum = 0;
    let pos = length - 7;
    for (let i = length; i >= 1; i--) {
      sum += parseInt(numbers[length - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    let check = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (check !== parseInt(digits[0])) return false;
    length = length + 1;
    numbers = clean.substring(0, length);
    sum = 0;
    pos = length - 7;
    for (let i = length; i >= 1; i--) {
      sum += parseInt(numbers[length - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    check = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (check !== parseInt(digits[1])) return false;
    return true;
  };

  const isDocValid = (val: string): boolean => {
    const clean = val.replace(/\D/g, "");
    if (clean.length === 0) return true;
    if (clean.length === 11) return isValidCPF(clean);
    if (clean.length === 14) return isValidCNPJ(clean);
    return false;
  };

  const formatAndSetCpfCnpj = (value: string) => {
    const clean = value.replace(/\D/g, "");
    if (clean.length <= 11) {
      const masked = clean
        .replace(/(\d{3})(\d)/, "$1.$2")
        .replace(/(\d{3})(\d)/, "$1.$2")
        .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
      setFCpfCnpj(masked);
    } else {
      const masked = clean
        .substring(0, 14)
        .replace(/^(\d{2})(\d)/, "$1.$2")
        .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
        .replace(/\.(\d{3})(\d)/, ".$1/$2")
        .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
      setFCpfCnpj(masked);
    }
  };

  // Efeito de Foco Automático no formulário
  useEffect(() => {
    if (formModalOpen) {
      const timer = setTimeout(() => {
        codigoInputRef.current?.focus();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [formModalOpen]);

  // Efeito para fechar modais com Escape (Esc)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetailModalOpen(false);
        setFormModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  // ── MAPAS DE CORES & STATUS (Premium HSL/Tailwind Tones) ───────────────────────────
  const STATUS_LABELS: Record<string, string> = {
    "Para Protesto": "Para Protesto",
    "Protestada": "Protestada",
    "Ajuizada": "Ajuizada",
    "Parcelada": "Parcelada",
    "Quitada": "Quitada",
    "Remissão": "Remissão",
    "Prescrição": "Prescrição"
  };

  const STATUS_BADGES: Record<string, string> = {
    "Para Protesto": "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    "Protestada": "bg-orange-500/10 text-orange-400 border-orange-500/20",
    "Ajuizada": "bg-red-500/10 text-red-400 border-red-500/20",
    "Parcelada": "bg-blue-500/10 text-blue-400 border-blue-500/20",
    "Quitada": "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    "Remissão": "bg-gray-500/10 text-gray-400 border-gray-500/20",
    "Prescrição": "bg-purple-500/10 text-purple-400 border-purple-500/20"
  };

  const STATUS_DOTS: Record<string, string> = {
    "Para Protesto": "bg-yellow-400",
    "Protestada": "bg-orange-400",
    "Ajuizada": "bg-red-400",
    "Parcelada": "bg-blue-400",
    "Quitada": "bg-emerald-400",
    "Remissão": "bg-neutral-400",
    "Prescrição": "bg-purple-400"
  };

  // ── BUSCA DE DADOS ────────────────────────────────────────────────────────────
  const fetchDevedores = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append("q", searchQuery);
      if (statusFilter) params.append("status", statusFilter);
      if (dtInicio) params.append("dt_inicio", dtInicio);
      if (dtFim) params.append("dt_fim", dtFim);
      params.append("page", String(page));
      params.append("per_page", String(perPage));

      const res = await api.get(`/devedores?${params.toString()}`);
      setDevedores(res.data.items);
      setTotal(res.data.total);
    } catch (err) {
      console.error("Erro ao carregar devedores", err);
    } finally {
      setLoading(false);
    }
  };

  // Observa URL e parâmetros de busca
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const filter = params.get("status");
    const isNew = params.get("novo");
    const selectIdStr = params.get("select");

    if (filter) {
      setStatusFilter(filter);
    } else {
      setStatusFilter("");
    }

    if (isNew === "true" && user?.role !== "viewer") {
      handleOpenNewForm();
    }

    if (selectIdStr) {
      const selectId = parseInt(selectIdStr, 10);
      if (!isNaN(selectId)) {
        api.get(`/devedores/${selectId}`)
          .then(res => {
            setSelectedDevedor(res.data);
            setDetailModalOpen(true);
          })
          .catch(err => {
            console.error("Erro ao carregar devedor selecionado", err);
          });
      }
    }
    
    setPage(1);
  }, [location.search, user?.role]);

  // Atualiza listagem sempre que filtros ou paginação mudarem
  useEffect(() => {
    fetchDevedores();
  }, [page, perPage, searchQuery, statusFilter, dtInicio, dtFim]);

  // ── CÁLCULO DE SALDOS LOCAL ───────────────────────────────────────────────────
  const getCdaBaixasTotal = (cda: CDA) => {
    return (cda.baixas || []).reduce((acc, b) => acc + Number(b.valor), 0);
  };

  const getCdaSaldo = (cda: CDA) => {
    return Math.max(0, Number(cda.valor_original) - getCdaBaixasTotal(cda));
  };

  const getDevedorOriginalTotal = (dev: Devedor) => {
    return dev.cdas.reduce((acc, cda) => acc + Number(cda.valor_original), 0);
  };

  const getDevedorSaldoTotal = (dev: Devedor) => {
    return dev.cdas.reduce((acc, cda) => acc + getCdaSaldo(cda), 0);
  };

  const getSldColor = (dev: Devedor) => {
    const activeCdas = dev.cdas.filter(c => getCdaSaldo(c) > 0);
    const target = activeCdas.length > 0 ? activeCdas[0] : dev.cdas[0];
    if (!target) return "text-foreground";
    
    const colors: Record<string, string> = {
      "Para Protesto": "text-yellow-400",
      "Protestada": "text-orange-400",
      "Ajuizada": "text-red-400",
      "Parcelada": "text-blue-400",
      "Quitada": "text-emerald-405 text-emerald-400",
      "Remissão": "text-muted-foreground",
      "Prescrição": "text-purple-400"
    };
    return colors[target.status] || "text-foreground";
  };

  const formatCurrency = (val: number) => {
    return val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  };

  const formatDate = (dStr?: string | null) => {
    if (!dStr) return "-";
    const parts = dStr.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dStr;
  };

  // Formatador CPF/CNPJ
  const formatDoc = (val: string) => {
    const clean = val.replace(/\D/g, "");
    if (clean.length === 11) {
      return clean.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    }
    if (clean.length === 14) {
      return clean.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
    }
    return val;
  };

  // ── DETALHES ──────────────────────────────────────────────────────────────────
  const handleOpenDetail = (dev: Devedor) => {
    setSelectedDevedor(dev);
    setDetailModalOpen(true);
  };

  const handleCloseDetail = () => {
    setSelectedDevedor(null);
    setDetailModalOpen(false);
    const params = new URLSearchParams(location.search);
    params.delete("select");
    const search = params.toString();
    navigate(location.pathname + (search ? `?${search}` : ""), { replace: true });
  };

  // Excluir Devedor
  const handleDeleteDevedor = async (id: number) => {
    if (user?.role === "viewer") return;
    if (!window.confirm("Deseja realmente excluir este devedor e todos os seus débitos associados?")) return;
    try {
      await api.delete(`/devedores/${id}`);
      alert("Devedor excluído com sucesso.");
      handleCloseDetail();
      fetchDevedores();
    } catch (err) {
      alert("Erro ao excluir devedor.");
    }
  };

  // Ficha de Impressão
  const handlePrintFicha = (dev: Devedor) => {
    const origTotal = getDevedorOriginalTotal(dev);
    const saldoTotal = getDevedorSaldoTotal(dev);
    const today = new Date().toLocaleString("pt-BR");

    let cdasHtml = "";
    dev.cdas.forEach((c) => {
      const tb = getCdaBaixasTotal(c);
      const sl = getCdaSaldo(c);
      
      let baixasRow = "";
      if (c.baixas && c.baixas.length > 0) {
        baixasRow = `<p style="font-size: 11px; margin: 4px 0"><b>Baixas:</b> `;
        c.baixas.forEach((b, idx) => {
          if (idx > 0) baixasRow += " | ";
          baixasRow += `${b.tipo} de ${formatCurrency(b.valor)} em ${formatDate(b.data_baixa)} ${b.observacoes ? `- ${b.observacoes}` : ""}`;
        });
        baixasRow += `</p>`;
      }

      let logsRow = "";
      if (c.logs && c.logs.length > 0) {
        logsRow = `<div style="font-size: 11px; border-top: 1px dashed #eee; padding-top: 6px; margin-top: 6px"><b>Histórico:</b><br>`;
        c.logs.forEach((l) => {
          const changeDt = new Date(l.data_alteracao).toLocaleString("pt-BR");
          logsRow += `${changeDt} - ${l.status_anterior ? `${l.status_anterior} -> ` : ""}<b>${l.status_novo}</b> ${l.observacao ? `- ${l.observacao}` : ""}<br>`;
        });
        logsRow += `</div>`;
      }

      cdasHtml += `
        <div style="border: 1px solid #000; margin-bottom: 12px; border-radius: 4px; overflow: hidden">
          <div style="background: #1a4d8f; color: #fff; padding: 6px 12px; display: flex; justify-content: space-between; font-weight: bold; font-size: 12px">
            <span>CDA: ${c.numero}</span>
            <span>Status: ${c.status}</span>
          </div>
          <div style="padding: 10px 12px">
            <table style="width: 100%; border-collapse: collapse; font-size: 12px">
              <tr>
                <td><b>Valor Original:</b> ${formatCurrency(c.valor_original)}</td>
                ${tb > 0 ? `<td><b>Total Baixado:</b> ${formatCurrency(tb)}</td>` : ""}
                <td><b>Saldo Atual:</b> <b style="color: ${sl === 0 ? "green" : "red"}">${sl === 0 ? "ZERADO" : formatCurrency(sl)}</b></td>
              </tr>
              <tr>
                ${c.dt_protesto ? `<td><b>Protesto:</b> ${formatDate(c.dt_protesto)}</td>` : ""}
                ${c.dt_ajuizamento ? `<td><b>Ajuizamento:</b> ${formatDate(c.dt_ajuizamento)}</td>` : ""}
                ${c.dt_parcelamento ? `<td><b>Parcelamento:</b> ${formatDate(c.dt_parcelamento)}</td>` : ""}
                ${c.dt_arquivamento ? `<td><b>Arquivamento:</b> ${formatDate(c.dt_arquivamento)}</td>` : ""}
              </tr>
            </table>
            ${baixasRow}
            ${logsRow}
          </div>
        </div>
      `;
    });

    const printWin = window.open("", "_blank", "width=800,height=700");
    if (!printWin) return;

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Ficha do Devedor - Mafra/SC</title>
        <style>
          body { font-family: Arial, sans-serif; color: #000; padding: 20px; max-width: 800px; margin: 0 auto; line-height: 1.4; }
          h1, h2 { text-align: center; margin: 5px 0; font-weight: bold; }
          p.sub { text-align: center; font-size: 12px; color: #555; margin-bottom: 20px; }
          table.meta { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 15px; }
          table.meta td { border: 1px solid #000; padding: 8px 12px; }
          footer { margin-top: 35px; border-top: 1px dashed #000; padding-top: 10px; font-size: 11px; color: #555; text-align: center; }
        </style>
      </head>
      <body>
        <h1 style="font-size: 18px;">PREFEITURA MUNICIPAL DE MAFRA/SC</h1>
        <h2 style="font-size: 16px;">Controle de Dívida Ativa - Secretaria de Fazenda</h2>
        <p class="sub">Ficha Espelho de Devedor - Emitida em ${today}</p>
        
        <table class="meta">
          <tr>
            <td><b>Código:</b><br>${dev.codigo}</td>
            <td><b>CPF/CNPJ:</b><br>${formatDoc(dev.cpf_cnpj)}</td>
            <td colspan="2"><b>Nome / Razão Social:</b><br>${dev.nome_razao}</td>
          </tr>
          <tr>
            <td colspan="2"><b>Valor Consolidado Original:</b> ${formatCurrency(origTotal)}</td>
            <td colspan="2"><b>Saldo Remanescente Total:</b> <b style="font-size: 13px;">${formatCurrency(saldoTotal)}</b></td>
          </tr>
          ${dev.observacoes ? `<tr><td colspan="4"><b>Observações Gerais:</b><br>${dev.observacoes}</td></tr>` : ""}
        </table>
        
        <h3 style="margin-top: 20px; border-bottom: 1.5px solid #000; padding-bottom: 6px; font-size: 14px;">Certidões de Dívida Ativa (CDAs)</h3>
        ${cdasHtml}
        
        <footer>Sistema de Controle de Dívida Ativa - Prefeitura de Mafra/SC</footer>
      </body>
      </html>
    `);

    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  // ── FORMULÁRIO OPERAÇÕES ─────────────────────────────────────────────────────
  const handleOpenNewForm = () => {
    if (user?.role === "viewer") return;
    setEditId(null);
    setFCodigo("");
    setFCpfCnpj("");
    setFNomeRazao("");
    setFObservacoes("");
    setFCDAs([]);
    setNCNum("");
    setNCVal("");
    setFormModalOpen(true);
  };

  const handleOpenEditForm = (dev: Devedor) => {
    if (user?.role === "viewer") return;
    setEditId(dev.id || null);
    setFCodigo(dev.codigo);
    setFCpfCnpj(dev.cpf_cnpj);
    setFNomeRazao(dev.nome_razao);
    setFObservacoes(dev.observacoes || "");
    
    // Clona CDAs e Baixas para edição segura
    const clonedCDAs = dev.cdas.map((c) => ({
      ...c,
      baixas: c.baixas ? c.baixas.map(b => ({ ...b })) : []
    }));
    
    setFCDAs(clonedCDAs);
    setNCNum("");
    setNCVal("");
    setFormModalOpen(true);
  };

  const handleCloseForm = () => {
    setFormModalOpen(false);
    const params = new URLSearchParams(location.search);
    params.delete("novo");
    const search = params.toString();
    navigate(location.pathname + (search ? `?${search}` : ""), { replace: true });
  };

  // CDAs internas no Formulário
  const handleAddCDA = () => {
    const val = parseFloat(nCVal);
    if (!nCNum.trim()) return alert("Informe o número da CDA.");
    if (isNaN(val) || val <= 0) return alert("Informe um valor original válido.");

    if (fCDAs.some(c => c.numero === nCNum)) {
      return alert("Já existe uma CDA com este número na lista.");
    }

    const newCDA: CDA = {
      numero: nCNum.trim(),
      valor_original: val,
      status: "Para Protesto",
      dt_protesto: "",
      dt_ajuizamento: "",
      dt_parcelamento: "",
      dt_arquivamento: "",
      baixas: []
    };

    setFCDAs([...fCDAs, newCDA]);
    setNCNum("");
    setNCVal("");
  };

  const handleRemoveCDA = (index: number) => {
    setFCDAs(fCDAs.filter((_, idx) => idx !== index));
  };

  const handleCDAFieldChange = (index: number, field: keyof CDA, value: any) => {
    const updated = [...fCDAs];
    updated[index] = { ...updated[index], [field]: value };
    setFCDAs(updated);
  };

  // Registrar Baixa interna
  const handleAddBaixaToCDA = (cdaIdx: number) => {
    const updated = [...fCDAs];
    if (!updated[cdaIdx].baixas) updated[cdaIdx].baixas = [];
    
    const newBaixa: Baixa = {
      tipo: "Quitação",
      valor: 0,
      data_baixa: new Date().toISOString().split("T")[0],
      observacoes: ""
    };
    
    updated[cdaIdx].baixas!.push(newBaixa);
    setFCDAs(updated);
  };

  const handleRemoveBaixaFromCDA = (cdaIdx: number, baixaIdx: number) => {
    const updated = [...fCDAs];
    updated[cdaIdx].baixas = updated[cdaIdx].baixas!.filter((_, idx) => idx !== baixaIdx);
    setFCDAs(updated);
  };

  const handleBaixaFieldChange = (cdaIdx: number, baixaIdx: number, field: keyof Baixa, value: any) => {
    const updated = [...fCDAs];
    updated[cdaIdx].baixas![baixaIdx] = { ...updated[cdaIdx].baixas![baixaIdx], [field]: value };
    setFCDAs(updated);
  };

  // Salvar Devedor (POST / PUT)
  const handleSaveDevedor = async () => {
    if (!fCodigo.trim() || !fCpfCnpj.trim() || !fNomeRazao.trim()) {
      return alert("Por favor, preencha o código, CPF/CNPJ e Nome.");
    }
    if (!isDocValid(fCpfCnpj)) {
      return alert("Por favor, informe um CPF/CNPJ válido.");
    }

    const payload = {
      codigo: fCodigo.trim(),
      cpf_cnpj: fCpfCnpj.trim(),
      nome_razao: fNomeRazao.trim(),
      observacoes: fObservacoes.trim(),
      cdas: fCDAs.map((c) => ({
        id: c.id,
        numero: c.numero,
        valor_original: Number(c.valor_original),
        status: c.status,
        dt_protesto: c.dt_protesto || null,
        dt_ajuizamento: c.dt_ajuizamento || null,
        dt_parcelamento: c.dt_parcelamento || null,
        dt_arquivamento: c.dt_arquivamento || null,
        baixas: (c.baixas || []).map((b) => ({
          id: b.id,
          tipo: b.tipo,
          valor: Number(b.valor),
          data_baixa: b.data_baixa,
          observacoes: b.observacoes || null
        }))
      }))
    };

    setLoading(true);
    try {
      if (editId) {
        await api.put(`/devedores/${editId}`, payload);
        alert("Devedor atualizado com sucesso!");
      } else {
        await api.post("/devedores", payload);
        alert("Devedor cadastrado com sucesso!");
      }
      handleCloseForm();
      fetchDevedores();
    } catch (err: any) {
      alert(err.response?.data?.msg || "Erro ao salvar devedor.");
    } finally {
      setLoading(false);
    }
  };

  // Ordenação
  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir(sortDir === 1 ? -1 : 1);
    } else {
      setSortCol(col);
      setSortDir(1);
    }
    setPage(1);
  };

  const getSortedDevedores = () => {
    return [...devedores].sort((a, b) => {
      let va: any = a[sortCol as keyof Devedor] || "";
      let vb: any = b[sortCol as keyof Devedor] || "";

      if (sortCol === "orig") {
        va = getDevedorOriginalTotal(a);
        vb = getDevedorOriginalTotal(b);
      } else if (sortCol === "saldo") {
        va = getDevedorSaldoTotal(a);
        vb = getDevedorSaldoTotal(b);
      } else if (typeof va === "string") {
        va = va.toLowerCase();
        vb = vb.toLowerCase();
      }

      if (va < vb) return -1 * sortDir;
      if (va > vb) return 1 * sortDir;
      return 0;
    });
  };

  const renderTimeline = (cda: CDA) => {
    const steps = [
      { label: "Protesto", date: cda.dt_protesto, icon: "⚡", cl: "bg-orange-500/80" },
      { label: "Ajuizamento", date: cda.dt_ajuizamento, icon: "⚖️", cl: "bg-red-500/80" },
      { label: "Parcelamento", date: cda.dt_parcelamento, icon: "📋", cl: "bg-blue-500/80" },
      { label: "Arquivamento", date: cda.dt_arquivamento, icon: "📁", cl: "bg-gray-500/80" }
    ];
    const activeSteps = steps.filter(s => s.date);
    if (activeSteps.length === 0) return null;

    return (
      <div className="mt-3 overflow-x-auto pb-1 flex gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-[320px]">
          <div className="flex flex-col items-center min-w-[70px]">
            <div className="w-6 h-6 rounded-full bg-accent border-2 border-accent text-white flex items-center justify-center text-[10px]">📝</div>
            <div className="text-[9px] text-muted-foreground mt-1 font-semibold">Dívida</div>
          </div>
          {activeSteps.map((step, idx) => (
            <React.Fragment key={idx}>
              <ArrowRight size={14} className="text-muted-foreground/45 flex-shrink-0" />
              <div className="flex flex-col items-center min-w-[75px]">
                <div className={`w-6 h-6 rounded-full text-white flex items-center justify-center text-[10px] ${step.cl}`}>
                  {step.icon}
                </div>
                <div className="text-[9px] text-foreground mt-1 font-semibold truncate max-w-[75px]">{step.label}</div>
                <div className="text-[8px] text-muted-foreground font-mono font-semibold mt-0.5">{formatDate(step.date)}</div>
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  };

  const sortedDevedoresList = getSortedDevedores();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-tight">Cadastro de Devedores</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Gerencie os devedores e suas respectivas Certidões de Dívida Ativa (CDAs).</p>
        </div>
        <button
          onClick={handleOpenNewForm}
          className="bg-accent hover:bg-accent/90 text-white py-2 px-4 rounded-lg font-semibold text-xs transition-all duration-150 flex items-center gap-1.5 active:scale-[0.98] shadow-sm shadow-accent/15 shrink-0"
        >
          <PlusCircle size={15} />
          Cadastrar Devedor
        </button>
      </div>

      {/* Barra de Filtros (Glass) */}
      <div className="flex flex-wrap gap-3 items-center glass-panel glow-border p-4 rounded-xl shadow-md">
        {/* Busca */}
        <div className="flex-1 min-w-[280px] relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60" size={15} />
          <input
            type="search"
            placeholder="Nome, CPF/CNPJ, código ou CDA..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            className="pl-10 text-xs py-2.5"
          />
        </div>

        {/* Status Dropdown */}
        <div className="w-52">
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="text-xs py-2.5"
          >
            <option value="">Todos os status</option>
            <option value="risco">⚠️ Risco de Prescrição</option>
            <option value="0">Para Protesto</option>
            <option value="1">Protestadas</option>
            <option value="2">Ajuizadas</option>
            <option value="3">Parceladas</option>
            <option value="4q">Quitadas</option>
            <option value="4r">Remissão</option>
            <option value="4p">Prescrição</option>
          </select>
        </div>

        {/* Datas */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex items-center">
            <Calendar className="absolute left-3 text-muted-foreground/50 pointer-events-none" size={13} />
            <input
              type="date"
              value={dtInicio}
              onChange={(e) => { setDtInicio(e.target.value); setPage(1); }}
              className="w-36 text-xs pl-8 py-2"
            />
          </div>
          <span className="text-muted-foreground/50 text-xs">até</span>
          <div className="relative flex items-center">
            <Calendar className="absolute left-3 text-muted-foreground/50 pointer-events-none" size={13} />
            <input
              type="date"
              value={dtFim}
              onChange={(e) => { setDtFim(e.target.value); setPage(1); }}
              className="w-36 text-xs pl-8 py-2"
            />
          </div>
          {(dtInicio || dtFim) && (
            <button
              onClick={() => { setDtInicio(""); setDtFim(""); setPage(1); }}
              className="text-xs text-red-400 hover:text-red-300 font-semibold hover:underline"
            >
              Limpar
            </button>
          )}
        </div>
      </div>

      {/* Tabela de Devedores (Glass/Premium) */}
      <div className="glass-panel glow-border rounded-xl shadow-lg overflow-hidden">
        {loading ? (
          <div className="animate-pulse space-y-4 p-5">
            {/* Table Header Row Skeleton */}
            <div className="hidden md:grid grid-cols-7 gap-4 pb-3 border-b border-border/40">
              <div className="h-3 w-16 bg-muted-foreground/20 rounded-md" />
              <div className="h-3 w-24 bg-muted-foreground/20 rounded-md" />
              <div className="h-3 w-40 bg-muted-foreground/20 rounded-md" />
              <div className="h-3 w-28 bg-muted-foreground/20 rounded-md" />
              <div className="h-3 w-20 bg-muted-foreground/20 rounded-md" />
              <div className="h-3 w-20 bg-muted-foreground/20 rounded-md" />
              <div className="h-3 w-12 bg-muted-foreground/20 rounded-md justify-self-center" />
            </div>
            {/* Table Rows Skeleton */}
            {[...Array(5)].map((_, i) => (
              <div key={i} className="hidden md:grid grid-cols-7 gap-4 py-3.5 border-b border-border/10 items-center">
                <div className="h-3.5 w-16 bg-muted-foreground/15 rounded-md" />
                <div className="h-3.5 w-24 bg-muted-foreground/10 rounded-md" />
                <div className="h-3.5 w-44 bg-muted-foreground/15 rounded-md" />
                <div className="flex gap-1.5">
                  <div className="h-5 w-14 bg-muted-foreground/10 rounded-md" />
                  <div className="h-5 w-14 bg-muted-foreground/10 rounded-md" />
                </div>
                <div className="h-3.5 w-20 bg-muted-foreground/10 rounded-md justify-self-end" />
                <div className="h-3.5 w-20 bg-muted-foreground/15 rounded-md justify-self-end" />
                <div className="h-7 w-16 bg-muted-foreground/10 rounded-lg justify-self-center" />
              </div>
            ))}
            {/* Mobile Cards Skeleton */}
            <div className="grid grid-cols-1 gap-4 md:hidden">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="glass-panel border border-border/40 rounded-xl p-4 space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3 w-16 bg-muted-foreground/15 rounded-md" />
                      <div className="h-4 w-3/4 bg-muted-foreground/20 rounded-md" />
                      <div className="h-3 w-24 bg-muted-foreground/10 rounded-md" />
                    </div>
                    <div className="h-7 w-7 bg-muted-foreground/10 rounded-lg" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-2.5 bg-background/20 rounded-lg border border-border/10">
                    <div className="space-y-1">
                      <div className="h-2 w-12 bg-muted-foreground/10 rounded-md" />
                      <div className="h-3.5 w-20 bg-muted-foreground/15 rounded-md" />
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 w-12 bg-muted-foreground/10 rounded-md" />
                      <div className="h-3.5 w-20 bg-muted-foreground/15 rounded-md" />
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <div className="h-4 w-16 bg-muted-foreground/10 rounded-md" />
                    <div className="h-4 w-16 bg-muted-foreground/10 rounded-md" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : sortedDevedoresList.length === 0 ? (
          <div className="p-24 text-center text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            Nenhum registro de devedor encontrado.
          </div>
        ) : (
          <>
            {/* Desktop View Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="premium-table">
                <thead>
                  <tr>
                    <th onClick={() => handleSort("codigo")} className="cursor-pointer hover:text-foreground">
                      Código {sortCol === "codigo" && (sortDir === 1 ? "▲" : "▼")}
                    </th>
                    <th onClick={() => handleSort("cpf_cnpj")} className="cursor-pointer hover:text-foreground">
                      CPF/CNPJ {sortCol === "cpf_cnpj" && (sortDir === 1 ? "▲" : "▼")}
                    </th>
                    <th onClick={() => handleSort("nome_razao")} className="cursor-pointer hover:text-foreground">
                      Nome / Razão Social {sortCol === "nome_razao" && (sortDir === 1 ? "▲" : "▼")}
                    </th>
                    <th>CDAs e Status</th>
                    {statusFilter === "1" && (
                      <th>Data de Protesto</th>
                    )}
                    <th onClick={() => handleSort("orig")} className="text-right cursor-pointer hover:text-foreground">
                      Valor Original {sortCol === "orig" && (sortDir === 1 ? "▲" : "▼")}
                    </th>
                    <th onClick={() => handleSort("saldo")} className="text-right cursor-pointer hover:text-foreground">
                      Saldo Devedor {sortCol === "saldo" && (sortDir === 1 ? "▲" : "▼")}
                    </th>
                    <th className="text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="text-xs">
                  {sortedDevedoresList.map((dev) => {
                    const orig = getDevedorOriginalTotal(dev);
                    const saldo = getDevedorSaldoTotal(dev);
                    const color = getSldColor(dev);

                    return (
                      <tr key={dev.id}>
                        <td className="font-semibold text-foreground">{dev.codigo}</td>
                        <td className="font-mono text-muted-foreground font-semibold">{formatDoc(dev.cpf_cnpj)}</td>
                        <td className="text-foreground font-semibold">{dev.nome_razao}</td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            {dev.cdas.map((c, i) => {
                              const cdaSaldo = getCdaSaldo(c);
                              const hasBaixas = (c.baixas || []).length > 0 && cdaSaldo < c.valor_original;

                              const isRisco = c.status_prescricao === "risco";
                              return (
                                <div
                                  key={i}
                                  className={`group relative flex items-center gap-1.5 px-2 py-0.5 border rounded bg-popover/40 text-[9px] font-mono font-bold select-none cursor-default ${
                                    isRisco ? "animate-pulse-red border-red-500/80 bg-red-950/15" : "border-border/80"
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOTS[c.status] || "bg-foreground"}`} />
                                  <span className="text-foreground">{c.numero}</span>
                                  <span className="opacity-60 text-[8px] uppercase">{STATUS_LABELS[c.status]?.substring(0, 3)}</span>
                                  {hasBaixas && <span className="text-amber-400 text-[8px] font-extrabold">&bull; B</span>}
                                  
                                  {/* Tooltip (Glass) */}
                                  <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-3 glass-panel border border-border/90 rounded-lg shadow-xl text-[10px] text-foreground z-50 pointer-events-none space-y-1">
                                    <div className="font-bold border-b border-border/40 pb-1 mb-1 font-mono">{c.numero}</div>
                                    <div className="flex justify-between"><span>Status:</span> <strong className="text-accent">{c.status}</strong></div>
                                    <div className="flex justify-between"><span>Original:</span> <strong className="font-mono">{formatCurrency(c.valor_original)}</strong></div>
                                    {cdaSaldo < c.valor_original && (
                                      <div className="flex justify-between"><span>Saldo:</span> <strong className="font-mono text-emerald-400">{formatCurrency(cdaSaldo)}</strong></div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        {statusFilter === "1" && (
                          <td className="text-foreground font-semibold">
                            {formatDate(dev.cdas.find(c => c.status === "Protestada")?.dt_protesto)}
                          </td>
                        )}
                        <td className="text-right text-muted-foreground font-mono font-medium">{formatCurrency(orig)}</td>
                        <td className={`text-right font-bold font-mono ${color}`}>{formatCurrency(saldo)}</td>
                        <td className="flex justify-center gap-1.5">
                          <button
                            onClick={() => handleOpenDetail(dev)}
                            title="Visualizar ficha"
                            className="p-1.5 border border-border/50 hover:border-accent bg-popover/20 hover:bg-accent/10 text-muted-foreground hover:text-accent rounded-lg transition-colors"
                          >
                            <Eye size={13} />
                          </button>
                          {user?.role !== "viewer" && (
                            <button
                              onClick={() => handleOpenEditForm(dev)}
                              title="Editar"
                              className="p-1.5 border border-border/50 hover:border-blue-400 bg-popover/20 hover:bg-blue-400/10 text-muted-foreground hover:text-blue-400 rounded-lg transition-colors"
                            >
                              <Edit2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile View Cards */}
            <div className="grid grid-cols-1 gap-4 md:hidden p-4">
              {sortedDevedoresList.map((dev) => {
                const orig = getDevedorOriginalTotal(dev);
                const saldo = getDevedorSaldoTotal(dev);
                const color = getSldColor(dev);

                return (
                  <div key={dev.id} className="glass-panel border border-border/50 rounded-xl p-4 space-y-3 relative overflow-hidden bg-popover/10">
                    <div className="flex justify-between items-start">
                      <div className="max-w-[75%]">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Cód. {dev.codigo}</span>
                        <h4 className="font-bold text-foreground text-sm mt-0.5 truncate">{dev.nome_razao}</h4>
                        <span className="text-[10px] text-muted-foreground/80 font-mono mt-0.5 block">{formatDoc(dev.cpf_cnpj)}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => handleOpenDetail(dev)}
                          title="Visualizar ficha"
                          className="p-1.5 border border-border/50 hover:border-accent bg-popover/20 hover:bg-accent/10 text-muted-foreground hover:text-accent rounded-lg transition-colors"
                        >
                          <Eye size={14} />
                        </button>
                        {user?.role !== "viewer" && (
                          <button
                            onClick={() => handleOpenEditForm(dev)}
                            title="Editar"
                            className="p-1.5 border border-border/50 hover:border-blue-400 bg-popover/20 hover:bg-blue-400/10 text-muted-foreground hover:text-blue-400 rounded-lg transition-colors"
                          >
                            <Edit2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2 text-xs bg-background/30 p-2.5 rounded-lg border border-border/20">
                      <div>
                        <span className="text-[9px] text-muted-foreground uppercase font-semibold">Valor Original</span>
                        <p className="font-mono text-muted-foreground mt-0.5">{formatCurrency(orig)}</p>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground uppercase font-semibold">Saldo Devedor</span>
                        <p className={`font-mono font-bold mt-0.5 ${color}`}>{formatCurrency(saldo)}</p>
                      </div>
                      {statusFilter === "1" && (
                        <div className="col-span-2 border-t border-border/20 pt-1.5 mt-1">
                          <span className="text-[9px] text-muted-foreground uppercase font-semibold">Data de Protesto</span>
                          <p className="font-semibold text-foreground mt-0.5">
                            {formatDate(dev.cdas.find(c => c.status === "Protestada")?.dt_protesto)}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {dev.cdas.map((c, i) => {
                        const cdaSaldo = getCdaSaldo(c);
                        const isRisco = c.status_prescricao === "risco";
                        return (
                          <span
                            key={i}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 border border-border rounded bg-popover/40 text-[9px] font-mono font-bold ${
                              isRisco ? "animate-pulse-red border-red-500/80 bg-red-950/15" : "border-border"
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOTS[c.status] || "bg-foreground"}`} />
                            <span>{c.numero}</span>
                            <span className="opacity-70 text-[8px]">({formatCurrency(cdaSaldo)})</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Paginação */}
        <div className="p-4 border-t border-border/40 flex items-center justify-between text-xs text-muted-foreground bg-secondary/15 backdrop-blur-xs font-semibold">
          <div>
            Exibindo de {((page - 1) * perPage) + 1} a {Math.min(page * perPage, total)} de {total} devedores.
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 border border-border rounded-lg bg-card/45 hover:bg-secondary/45 text-muted-foreground disabled:opacity-40 disabled:pointer-events-none transition-all active:scale-[0.97]"
            >
              Anterior
            </button>
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={page * perPage >= total}
              className="px-3 py-1.5 border border-border rounded-lg bg-card/45 hover:bg-secondary/45 text-muted-foreground disabled:opacity-40 disabled:pointer-events-none transition-all active:scale-[0.97]"
            >
              Próximo
            </button>
          </div>
        </div>
      </div>

      {/* ── MODAL DETALHE (INSPEÇÃO) ────────────────────────────────────────────────── */}
      {detailModalOpen && selectedDevedor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="glass-panel glow-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col animate-slide-up">
            {/* Header */}
            <div className="p-4 border-b border-border/60 flex justify-between items-center bg-secondary/25">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-accent/10 border border-accent/20 rounded-md text-accent">
                  <User size={16} />
                </div>
                <h2 className="font-bold text-foreground truncate text-sm sm:text-base">{selectedDevedor.nome_razao}</h2>
              </div>
              <button onClick={handleCloseDetail} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/60 transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 custom-scrollbar">
              {/* Informações Gerais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 bg-popover/35 border border-border/50 p-4 rounded-xl">
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Código</div>
                  <div className="text-xs font-bold text-foreground mt-1">{selectedDevedor.codigo}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">CPF / CNPJ</div>
                  <div className="text-xs font-mono font-bold text-foreground mt-1">{formatDoc(selectedDevedor.cpf_cnpj)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Original Total</div>
                  <div className="text-xs font-bold text-muted-foreground mt-1 font-mono">
                    {formatCurrency(getDevedorOriginalTotal(selectedDevedor))}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Saldo Devedor</div>
                  <div className="text-xs font-bold text-amber-400 mt-1 font-mono">
                    {formatCurrency(getDevedorSaldoTotal(selectedDevedor))}
                  </div>
                </div>
                {selectedDevedor.observacoes && (
                  <div className="col-span-full border-t border-border/30 pt-3 mt-1">
                    <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Observações Gerais</div>
                    <div className="text-xs text-muted-foreground mt-1.5 leading-relaxed whitespace-pre-wrap font-medium">{selectedDevedor.observacoes}</div>
                  </div>
                )}
              </div>

              {/* Lista de CDAs */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest border-b border-border/40 pb-2">Certidões de Dívida Ativa (CDAs)</h3>
                
                {selectedDevedor.cdas.map((cda) => {
                  const saldo = getCdaSaldo(cda);
                  const totalBaixado = getCdaBaixasTotal(cda);

                  const isRisco = cda.status_prescricao === "risco";
                  return (
                    <div key={cda.id} className={`bg-popover/15 border p-4 rounded-xl space-y-4 glow-border ${
                      isRisco ? "animate-pulse-red border-red-500/80 bg-red-950/5" : "border-border/50"
                    }`}>
                      {/* CDA Header */}
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <div className="p-1 bg-border/40 rounded text-muted-foreground font-mono text-[9px] font-bold">CDA</div>
                          <span className="font-mono text-xs font-bold text-foreground">{cda.numero}</span>
                        </div>
                        <span className={`px-2.5 py-0.5 border text-[10px] font-bold rounded-full uppercase tracking-wider ${STATUS_BADGES[cda.status]}`}>
                          {cda.status}
                        </span>
                      </div>

                      {/* Valores */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-background/30 p-3 rounded-lg border border-border/30">
                        <div>
                          <span className="text-[9px] font-bold text-muted-foreground uppercase">Valor Original</span>
                          <div className="font-semibold text-foreground font-mono mt-0.5">{formatCurrency(cda.valor_original)}</div>
                        </div>
                        {totalBaixado > 0 && (
                          <div>
                            <span className="text-[9px] font-bold text-muted-foreground uppercase">Total Baixado</span>
                            <div className="font-semibold text-amber-500 font-mono mt-0.5">{formatCurrency(totalBaixado)}</div>
                          </div>
                        )}
                        <div>
                          <span className="text-[9px] font-bold text-muted-foreground uppercase">Saldo Atual</span>
                          <div className={`font-bold font-mono mt-0.5 ${saldo === 0 ? "text-emerald-400" : "text-red-400"}`}>
                            {saldo === 0 ? "ZERADO" : formatCurrency(saldo)}
                          </div>
                        </div>
                      </div>

                      {/* Linha do Tempo */}
                      {renderTimeline(cda)}

                      {/* Baixas */}
                      {cda.baixas && cda.baixas.length > 0 && (
                        <div className="border-t border-border/30 pt-3 space-y-2">
                          <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Baixas Registradas</span>
                          <div className="space-y-1.5">
                            {cda.baixas.map((b, bIdx) => (
                              <div key={bIdx} className="bg-popover/40 border border-border/30 px-3 py-2 rounded-lg flex justify-between items-center text-xs">
                                <div className="space-y-0.5">
                                  <span className="font-bold text-foreground">{b.tipo}</span>
                                  {b.observacoes && <span className="text-muted-foreground text-[10px] block font-medium">Motivo: {b.observacoes}</span>}
                                </div>
                                <div className="text-right">
                                  <span className="font-mono font-bold text-amber-400">{formatCurrency(b.valor)}</span>
                                  <div className="text-[9px] text-muted-foreground mt-0.5 font-semibold">{formatDate(b.data_baixa)}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Histórico - Linha do Tempo Vertical */}
                      {cda.logs && cda.logs.length > 0 && (
                        <div className="border-t border-border/30 pt-4">
                          <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block mb-3">Histórico de Transições</span>
                          <div className="relative pl-6 border-l border-border/40 ml-3 space-y-4 max-h-[220px] overflow-y-auto pr-1">
                            {cda.logs.map((log, lIdx) => {
                              const dotColor = STATUS_DOTS[log.status_novo] || "bg-muted-foreground";
                              return (
                                <div key={lIdx} className="relative">
                                  {/* Timeline dot container with status indicators */}
                                  <span className={`absolute -left-[33px] top-1.5 w-4.5 h-4.5 rounded-full border-2 border-[#18181b] flex items-center justify-center ${dotColor} text-[8px] text-[#09090b] shadow-sm font-bold z-10`}>
                                    {log.status_novo === "Para Protesto" && "⌛"}
                                    {log.status_novo === "Protestada" && "⚡"}
                                    {log.status_novo === "Ajuizada" && "⚖️"}
                                    {log.status_novo === "Parcelada" && "📋"}
                                    {log.status_novo === "Quitada" && "✓"}
                                    {log.status_novo === "Remissão" && "🎁"}
                                    {log.status_novo === "Prescrição" && "⏳"}
                                    {!["Para Protesto", "Protestada", "Ajuizada", "Parcelada", "Quitada", "Remissão", "Prescrição"].includes(log.status_novo) && "•"}
                                  </span>
                                  
                                  {/* Glass card content */}
                                  <div className="bg-popover/30 border border-border/20 p-2.5 rounded-lg text-xs space-y-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-semibold text-foreground">
                                        {log.status_anterior ? `${log.status_anterior} ➜ ` : ""}
                                        <span className="text-accent underline decoration-accent/30 decoration-2 underline-offset-2">{log.status_novo}</span>
                                      </span>
                                      <span className="text-[9px] text-muted-foreground/60 font-mono font-medium">
                                        {new Date(log.data_alteracao).toLocaleString("pt-BR")}
                                      </span>
                                    </div>
                                    {log.observacao && (
                                      <p className="text-muted-foreground text-[10px] bg-background/20 px-2 py-1 rounded border border-border/10 italic font-medium mt-0.5">
                                        "{log.observacao}"
                                      </p>
                                    )}
                                    <div className="text-[8px] text-muted-foreground/50 font-semibold tracking-wide uppercase mt-1">
                                      Operador: {log.user_email || `ID #${log.user_id}`}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-border/60 flex justify-between bg-secondary/25">
              {user?.role !== "viewer" ? (
                <button
                  onClick={() => handleDeleteDevedor(selectedDevedor.id!)}
                  className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white text-xs font-semibold rounded-lg border border-red-500/25 transition-all active:scale-95"
                >
                  Excluir Cadastro
                </button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => handlePrintFicha(selectedDevedor)}
                  className="px-3 py-1.5 border border-border/60 hover:bg-secondary text-muted-foreground hover:text-foreground text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <Printer size={13} />
                  Imprimir Ficha
                </button>
                {user?.role !== "viewer" && (
                  <button
                    onClick={() => { handleCloseDetail(); handleOpenEditForm(selectedDevedor); }}
                    className="px-3 py-1.5 bg-accent hover:bg-accent/90 text-white text-xs font-semibold rounded-lg transition-all active:scale-[0.98] shadow-sm shadow-accent/15"
                  >
                    Editar Dados
                  </button>
                )}
                <button
                  onClick={handleCloseDetail}
                  className="px-3 py-1.5 border border-border/60 bg-secondary/30 text-muted-foreground hover:bg-secondary hover:text-foreground text-xs font-semibold rounded-lg transition-all active:scale-[0.98]"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL CADASTRO / EDIÇÃO ────────────────────────────────────────────────── */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="glass-panel glow-border rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col animate-slide-up overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b border-border/60 flex justify-between items-center bg-secondary/25">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-accent/10 border border-accent/20 rounded-md text-accent">
                  <FileText size={16} />
                </div>
                <h2 className="font-bold text-foreground text-sm sm:text-base">{editId ? "Editar Devedor / Cadastrar CDA" : "Novo Cadastro de Devedor"}</h2>
              </div>
              <button onClick={handleCloseForm} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/60 transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 custom-scrollbar">
              {/* Campos Principais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-popover/25 border border-border/40 p-4 rounded-xl">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Código único *</label>
                  <input
                    ref={codigoInputRef}
                    type="text"
                    value={fCodigo}
                    onChange={(e) => setFCodigo(e.target.value)}
                    placeholder="Ex: 2026001"
                    className="text-xs"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">CPF / CNPJ *</label>
                  <input
                    type="text"
                    value={fCpfCnpj}
                    onChange={(e) => formatAndSetCpfCnpj(e.target.value)}
                    placeholder="Ex: 000.000.000-00"
                    className={`text-xs ${!isDocValid(fCpfCnpj) && fCpfCnpj.replace(/\D/g, "").length > 0 ? "border-red-500/70 focus:border-red-500 focus:ring-red-500/20 text-red-200" : ""}`}
                    required
                  />
                  {!isDocValid(fCpfCnpj) && fCpfCnpj.replace(/\D/g, "").length > 0 && (
                    <span className="text-[10px] text-red-400 font-semibold block mt-0.5 animate-pulse">Documento inválido (Módulo 11)</span>
                  )}
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Nome / Razão Social *</label>
                  <input
                    type="text"
                    value={fNomeRazao}
                    onChange={(e) => setFNomeRazao(e.target.value)}
                    placeholder="Nome completo do devedor ou Razão Social"
                    className="text-xs"
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Observações do Cadastro</label>
                  <textarea
                    value={fObservacoes}
                    onChange={(e) => setFObservacoes(e.target.value)}
                    placeholder="Anote números de processos judiciais vinculados, links ou logs..."
                    className="min-h-[60px] resize-y text-xs py-2 px-3"
                  />
                </div>
              </div>

              {/* Seção CDAs */}
              <div className="space-y-4">
                <div className="text-xs font-bold text-muted-foreground uppercase tracking-widest border-b border-border/40 pb-2">
                  Certidões de Dívida Ativa Vinculadas
                </div>
                
                {/* Lista de CDAs no Formulário */}
                <div className="space-y-4">
                  {fCDAs.length === 0 ? (
                    <div className="p-8 border border-dashed border-border/60 rounded-xl text-center text-muted-foreground text-xs font-semibold uppercase tracking-wider">
                      Nenhuma CDA adicionada ainda.
                    </div>
                  ) : (
                    fCDAs.map((cda, idx) => (
                      <div key={idx} className="bg-popover/10 border border-border/50 p-4 rounded-xl space-y-4 glow-border">
                        <div className="flex justify-between items-center">
                          <span className="font-mono text-xs font-bold text-foreground">CDA #{idx + 1}: {cda.numero || "Nova CDA"}</span>
                          <button
                            onClick={() => handleRemoveCDA(idx)}
                            className="text-red-400 hover:text-red-300 text-xs flex items-center gap-1 font-semibold hover:underline"
                          >
                            <Trash2 size={12} /> Remover CDA
                          </button>
                        </div>

                        {/* Campos da CDA */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-[9px] text-muted-foreground uppercase font-bold">Número CDA</label>
                            <input
                              type="text"
                              value={cda.numero}
                              onChange={(e) => handleCDAFieldChange(idx, "numero", e.target.value)}
                              className="text-xs font-mono"
                              placeholder="001/2026"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] text-muted-foreground uppercase font-bold">Valor Original (R$)</label>
                            <input
                              type="number"
                              value={cda.valor_original}
                              onChange={(e) => handleCDAFieldChange(idx, "valor_original", parseFloat(e.target.value) || 0)}
                              className="text-xs"
                              placeholder="0,00"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] text-muted-foreground uppercase font-bold">Status CDA</label>
                            <select
                              value={cda.status}
                              onChange={(e) => handleCDAFieldChange(idx, "status", e.target.value as CDAStatusType)}
                              className="text-xs"
                            >
                              <option value="Para Protesto">Para Protesto</option>
                              <option value="Protestada">Protestada</option>
                              <option value="Ajuizada">Ajuizada</option>
                              <option value="Parcelada">Parcelada</option>
                              <option value="Quitada">Quitada</option>
                              <option value="Remissão">Remissão</option>
                              <option value="Prescrição">Prescrição</option>
                            </select>
                          </div>
                        </div>

                        {/* Datas com base no Status */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          {["Protestada", "Ajuizada", "Parcelada", "Quitada", "Remissão", "Prescrição"].includes(cda.status) && (
                            <div className="space-y-1">
                              <label className="text-[9px] text-muted-foreground uppercase">Dt. Protesto</label>
                              <input
                                type="date"
                                value={cda.dt_protesto || ""}
                                onChange={(e) => handleCDAFieldChange(idx, "dt_protesto", e.target.value)}
                                className="text-xs"
                              />
                            </div>
                          )}
                          {["Ajuizada", "Quitada", "Remissão", "Prescrição"].includes(cda.status) && (
                            <div className="space-y-1">
                              <label className="text-[9px] text-muted-foreground uppercase">Dt. Ajuizamento</label>
                              <input
                                type="date"
                                value={cda.dt_ajuizamento || ""}
                                onChange={(e) => handleCDAFieldChange(idx, "dt_ajuizamento", e.target.value)}
                                className="text-xs"
                              />
                            </div>
                          )}
                          {cda.status === "Parcelada" && (
                            <div className="space-y-1">
                              <label className="text-[9px] text-muted-foreground uppercase">Dt. Parcelamento</label>
                              <input
                                type="date"
                                value={cda.dt_parcelamento || ""}
                                onChange={(e) => handleCDAFieldChange(idx, "dt_parcelamento", e.target.value)}
                                className="text-xs"
                              />
                            </div>
                          )}
                          {["Quitada", "Remissão", "Prescrição"].includes(cda.status) && (
                            <div className="space-y-1">
                              <label className="text-[9px] text-muted-foreground uppercase">Dt. Arquivamento</label>
                              <input
                                type="date"
                                value={cda.dt_arquivamento || ""}
                                onChange={(e) => handleCDAFieldChange(idx, "dt_arquivamento", e.target.value)}
                                className="text-xs"
                              />
                            </div>
                          )}
                        </div>

                        {/* Baixas da CDA */}
                        <div className="border-t border-border/40 pt-3 space-y-3">
                          <div className="flex justify-between items-center">
                            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Baixas / Amortizações</span>
                            <button
                              type="button"
                              onClick={() => handleAddBaixaToCDA(idx)}
                              className="text-[10px] text-accent hover:text-accent/90 hover:underline flex items-center gap-1 font-semibold"
                            >
                              + Registrar Baixa
                            </button>
                          </div>
                          
                          {(cda.baixas || []).map((b, bIdx) => (
                            <div key={bIdx} className="bg-background/40 border border-border/30 rounded-lg p-3 space-y-2">
                              <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                                <span>Amortização #{bIdx + 1}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveBaixaFromCDA(idx, bIdx)}
                                  className="text-red-400 hover:text-red-300 font-semibold hover:underline"
                                >
                                  Remover
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="space-y-1">
                                  <label className="text-[8px] text-muted-foreground uppercase font-bold">Tipo</label>
                                  <select
                                    value={b.tipo}
                                    onChange={(e) => handleBaixaFieldChange(idx, bIdx, "tipo", e.target.value as TipoBaixaType)}
                                    className="py-1 text-xs"
                                  >
                                    <option value="Quitação">Quitação</option>
                                    <option value="Remissão">Remissão</option>
                                    <option value="Prescrição">Prescrição</option>
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] text-muted-foreground uppercase font-bold">Valor (R$)</label>
                                  <input
                                    type="number"
                                    value={b.valor}
                                    onChange={(e) => handleBaixaFieldChange(idx, bIdx, "valor", parseFloat(e.target.value) || 0)}
                                    className="py-1 text-xs"
                                    placeholder="0,00"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] text-muted-foreground uppercase font-bold">Data Baixa</label>
                                  <input
                                    type="date"
                                    value={b.data_baixa}
                                    onChange={(e) => handleBaixaFieldChange(idx, bIdx, "data_baixa", e.target.value)}
                                    className="py-1 text-xs"
                                  />
                                </div>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] text-muted-foreground uppercase font-bold">Observações / Motivo Legal</label>
                                <input
                                  type="text"
                                  value={b.observacoes || ""}
                                  onChange={(e) => handleBaixaFieldChange(idx, bIdx, "observacoes", e.target.value)}
                                  placeholder="Ex: Lei Municipal 1234/2026..."
                                  className="py-1.5 text-xs"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Bloco de Inclusão Rápida de nova CDA (Glass Card) */}
                <div className="bg-[#181b22]/40 border border-dashed border-border/80 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Novo Número CDA</label>
                    <input
                      type="text"
                      value={nCNum}
                      onChange={(e) => setNCNum(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCDA();
                        }
                      }}
                      placeholder="Ex: 102/2026"
                      className="text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Valor Original (R$)</label>
                    <input
                      type="number"
                      value={nCVal}
                      onChange={(e) => setNCVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCDA();
                        }
                      }}
                      placeholder="0,00"
                      className="text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCDA}
                    className="py-2.5 bg-secondary hover:bg-secondary/70 border border-border/60 text-foreground rounded-lg text-xs font-semibold transition-all active:scale-95 flex items-center justify-center gap-1.5 w-full"
                  >
                    <PlusCircle size={14} className="text-accent" />
                    <span>Incluir na Lista</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-border/60 flex justify-end gap-2 bg-secondary/25">
              <button
                onClick={handleCloseForm}
                className="px-4 py-2 border border-border/60 bg-secondary/30 hover:bg-secondary text-muted-foreground hover:text-foreground text-xs font-semibold rounded-lg transition-all active:scale-[0.98]"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveDevedor}
                disabled={!fCodigo.trim() || !fCpfCnpj.trim() || !fNomeRazao.trim() || !isDocValid(fCpfCnpj)}
                className="px-4 py-2 bg-accent hover:bg-accent/90 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all active:scale-[0.98] shadow-sm shadow-accent/15 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Salvar Cadastro
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
