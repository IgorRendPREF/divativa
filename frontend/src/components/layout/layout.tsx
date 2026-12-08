import React, { useState, useEffect } from "react";
import { Outlet, useLocation, Link } from "react-router-dom";
import { useAuth } from "../../context/auth-context";
import api from "../../services/api";
import {
  FileText,
  BarChart3,
  Users,
  AlertTriangle,
  Zap,
  Scale,
  Calendar,
  CheckCircle,
  FileMinus,
  Calculator,
  LogOut,
  FileSpreadsheet,
  PlusCircle,
  Menu,
  X,
  ChevronDown,
  History,
  UserCheck,
  Settings,
  Search
} from "lucide-react";
import { SpotlightSearch } from "./SpotlightSearch";
import brasaoLogo from "../../assets/brasao.png";

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  
  // Contadores dinâmicos de status das CDAs vindos do backend
  const [counts, setCounts] = useState({
    all: 0,
    paraProtesto: 0,
    protestada: 0,
    ajuizada: 0,
    parcelada: 0,
    quitada: 0,
    cancelada: 0,
    riscoPrescricao: 0
  });

  const [spotlightOpen, setSpotlightOpen] = useState(false);

  const fetchStats = async () => {
    try {
      const res = await api.get("/cdas/stats");
      const { totals, distribution } = res.data;
      
      // Mapeia distribuição de status
      const distMap: Record<string, number> = {};
      distribution.forEach((d: any) => {
        distMap[d.status] = d.count;
      });

      setCounts({
        all: totals.devedores_count || 0,
        paraProtesto: distMap["Para Protesto"] || 0,
        protestada: distMap["Protestada"] || 0,
        ajuizada: distMap["Ajuizada"] || 0,
        parcelada: distMap["Parcelada"] || 0,
        quitada: distMap["Quitada"] || 0,
        cancelada: (distMap["Remissão"] || 0) + (distMap["Prescrição"] || 0),
        riscoPrescricao: totals.risco_prescricao_count || 0
      });
    } catch (error) {
      console.error("Erro ao buscar estatísticas dos status", error);
    }
  };

  useEffect(() => {
    fetchStats();
    // Atualiza a cada 30 segundos
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSpotlightOpen(prev => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  const handleExport = async (type: 'excel' | 'pdf') => {
    try {
      const searchParams = new URLSearchParams(location.search);
      const q = searchParams.get("q") || "";
      const status = searchParams.get("status") || "";
      
      const queryParams = new URLSearchParams();
      if (q) queryParams.append("q", q);
      if (status) queryParams.append("status", status);
      
      const url = `/export/${type}?${queryParams.toString()}`;
      const response = await api.get(url, { responseType: 'blob' });
      
      const blob = new Blob([response.data], {
        type: type === 'excel'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/pdf'
      });
      
      const downloadName = type === 'excel' ? 'relatorio_divida_ativa.xlsx' : 'relatorio_divida_ativa.pdf';
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error(err);
      alert(`Erro ao exportar ${type === 'excel' ? 'Excel' : 'PDF'}`);
    }
  };

  const menuItems = [
    { label: "Painel Geral", path: "/dashboard", icon: <BarChart3 size={16} /> },
    { label: "Cadastro Geral", path: "/devedores", icon: <Users size={16} />, count: counts.all },
  ];

  const statusItems = [
    { label: "Para Protesto", statusFilter: "0", icon: <AlertTriangle size={15} className="text-status-protesto" />, count: counts.paraProtesto },
    { label: "Protestadas", statusFilter: "1", icon: <Zap size={15} className="text-status-protestada" />, count: counts.protestada },
    { label: "Ajuizadas", statusFilter: "2", icon: <Scale size={15} className="text-status-ajuizada" />, count: counts.ajuizada },
    { label: "Parceladas", statusFilter: "3", icon: <Calendar size={15} className="text-status-parcelada" />, count: counts.parcelada },
    { label: "Quitadas", statusFilter: "4q", icon: <CheckCircle size={15} className="text-status-quitada" />, count: counts.quitada },
    { label: "Canceladas", statusFilter: "4r4p", icon: <FileMinus size={15} className="text-status-remissao" />, count: counts.cancelada },
    { label: "Risco de Prescrição", statusFilter: "risco", icon: <AlertTriangle size={15} className="text-red-500 animate-pulse" />, count: counts.riscoPrescricao },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-card/40 backdrop-blur-md border-r border-border/50 w-64 select-none">
      {/* Header Logo */}
      <div className="flex items-center gap-3 px-6 py-6 border-b border-border/50">
        <div className="text-accent flex items-center justify-center p-1 bg-accent/5 border border-accent/15 rounded-lg shadow-glow w-10 h-10 overflow-hidden">
          <img src={brasaoLogo} alt="Brasão Mafra" className="w-full h-full object-contain" />
        </div>
        <div className="flex flex-col">
          <span className="font-bold text-foreground text-sm tracking-tight">Dívida Ativa</span>
          <span className="text-[10px] text-textMuted uppercase tracking-wider font-semibold">Prefeitura Municipal</span>
        </div>
      </div>


      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-6 px-4 space-y-6">
        {/* Principal */}
        <div className="space-y-1">
          <div className="text-[10px] font-bold text-textMuted uppercase tracking-widest px-3 mb-2.5">Menu</div>
          {menuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 py-2.5 px-3 rounded-lg transition-all duration-200 font-medium text-xs ${
                location.pathname === item.path
                  ? "bg-secondary text-foreground border-l-2 border-accent shadow-sm"
                  : "text-textSecondary hover:bg-secondary/45 hover:text-foreground"
              }`}
            >
              {item.icon}
              <span className="flex-1">{item.label}</span>
              {item.count !== undefined && (
                <span className="text-[10px] font-mono font-bold bg-border/60 text-textSecondary px-2 py-0.5 rounded-full border border-border/20">
                  {item.count}
                </span>
              )}
            </Link>
          ))}
        </div>

        {/* Status Filters */}
        <div className="space-y-1">
          <div className="text-[10px] font-bold text-textMuted uppercase tracking-widest px-3 mb-2.5">Filtro por CDA</div>
          {statusItems.map((item) => {
            const queryPath = `/devedores?status=${item.statusFilter}`;
            const isActive = location.pathname === "/devedores" && new URLSearchParams(location.search).get("status") === item.statusFilter;

            return (
              <Link
                key={item.statusFilter}
                to={queryPath}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 py-2 px-3 rounded-lg transition-all duration-200 font-medium text-xs ${
                  isActive
                    ? "bg-secondary text-foreground border-l-2 border-accent shadow-sm"
                    : "text-textSecondary hover:bg-secondary/45 hover:text-foreground"
                }`}
              >
                {item.icon}
                <span className="flex-1 truncate">{item.label}</span>
                <span className="text-[10px] font-mono font-bold bg-border/60 text-textSecondary px-2 py-0.5 rounded-full border border-border/20">
                  {item.count}
                </span>
              </Link>
            );
          })}
        </div>

        {/* Ferramentas */}
        <div className="space-y-1">
          <div className="text-[10px] font-bold text-textMuted uppercase tracking-widest px-3 mb-2.5">Módulos</div>
          <Link
            to="/calculadora"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 py-2.5 px-3 rounded-lg transition-all duration-200 font-medium text-xs ${
              location.pathname === "/calculadora"
                ? "bg-secondary text-foreground border-l-2 border-accent shadow-sm"
                : "text-textSecondary hover:bg-secondary/45 hover:text-foreground"
            }`}
          >
            <Calculator size={16} className="text-accent" />
            <span>Calculadora Legal</span>
          </Link>

          {(user?.role === 'admin' || user?.role === 'divida_ativa') && (
            <>
              <Link
                to="/audit-logs"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 py-2.5 px-3 rounded-lg transition-all duration-200 font-medium text-xs ${
                  location.pathname === "/audit-logs"
                    ? "bg-secondary text-foreground border-l-2 border-accent shadow-sm"
                    : "text-textSecondary hover:bg-secondary/45 hover:text-foreground"
                }`}
              >
                <History size={16} className="text-orange-400" />
                <span>Auditoria</span>
              </Link>

              <Link
                to="/config"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 py-2.5 px-3 rounded-lg transition-all duration-200 font-medium text-xs ${
                  location.pathname === "/config"
                    ? "bg-secondary text-foreground border-l-2 border-accent shadow-sm"
                    : "text-textSecondary hover:bg-secondary/45 hover:text-foreground"
                }`}
              >
                <Settings size={16} className="text-blue-400" />
                <span>Ajustes IPCA</span>
              </Link>
            </>
          )}

          {user?.role === 'admin' && (
            <Link
              to="/users"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 py-2.5 px-3 rounded-lg transition-all duration-200 font-medium text-xs ${
                location.pathname === "/users"
                  ? "bg-secondary text-foreground border-l-2 border-accent shadow-sm"
                  : "text-textSecondary hover:bg-secondary/45 hover:text-foreground"
              }`}
            >
              <UserCheck size={16} className="text-indigo-400" />
              <span>Usuários</span>
            </Link>
          )}
        </div>
      </div>

      {/* User Footer info */}
      <div className="p-4 border-t border-border/50 flex items-center gap-3 bg-secondary/20 backdrop-blur-xs">
        <div className="w-9 h-9 rounded-lg bg-accent/15 border border-accent/20 text-accent flex items-center justify-center font-bold text-xs shadow-sm">
          {user?.name?.[0].toUpperCase() || "?"}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-foreground truncate">{user?.name || "Operador"}</div>
          <div className="text-[10px] text-textMuted truncate flex items-center gap-1.5">
            {user?.role === 'admin' && <span className="bg-red-500/10 text-red-400 px-1 py-0.5 rounded text-[8px] font-bold border border-red-500/20">Admin</span>}
            {user?.role === 'divida_ativa' && <span className="bg-blue-500/10 text-blue-400 px-1 py-0.5 rounded text-[8px] font-bold border border-blue-500/20">Operador</span>}
            {user?.role === 'viewer' && <span className="bg-green-500/10 text-green-400 px-1 py-0.5 rounded text-[8px] font-bold border border-green-500/20">Leitor</span>}
            <span className="truncate">{user?.email || "Sem e-mail"}</span>
          </div>
        </div>
        <button
          onClick={logout}
          title="Sair do sistema"
          className="text-textMuted hover:text-red-400 p-2 rounded-md hover:bg-secondary/60 transition-all duration-150 active:scale-95"
        >
          <LogOut size={15} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex flex-col h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Sidebar Mobile Dialog */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden bg-background/80 backdrop-blur-md animate-fade-in">
          <div className="h-full flex flex-col shadow-large relative z-10 animate-slide-up">
            {sidebarContent}
          </div>
          <div className="flex-1" onClick={() => setMobileOpen(false)} />
          <button 
            onClick={() => setMobileOpen(false)}
            className="p-2 text-textSecondary absolute right-4 top-4 hover:bg-secondary/60 hover:text-foreground rounded-lg transition-colors border border-border/30"
          >
            <X size={20} />
          </button>
        </div>
      )}

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-card/45 backdrop-blur-md border-b border-border/50 px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-2 text-textSecondary hover:text-foreground hover:bg-secondary/60 rounded-lg transition-colors border border-border/20"
            >
              <Menu size={18} />
            </button>
            <span className="font-semibold text-sm text-foreground flex items-center gap-2 tracking-tight">
              {location.pathname === "/dashboard" && <>📈 Painel de Controle</>}
              {location.pathname === "/devedores" && <>👥 Devedores e CDAs</>}
              {location.pathname === "/calculadora" && <>💼 Calculadora e Demonstrativo</>}
              {location.pathname === "/config" && <>⚙️ Ajustes de Correção (IPCA)</>}
            </span>
            
            {/* Spotlight search button */}
            <button
              onClick={() => setSpotlightOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 ml-4 text-xs text-muted-foreground bg-secondary/35 border border-border/60 hover:border-border hover:bg-secondary/60 hover:text-foreground rounded-lg transition-all select-none cursor-pointer"
            >
              <Search size={13} />
              <span>Busca rápida...</span>
              <kbd className="font-mono text-[9px] bg-card px-1 py-0.2 rounded border border-border/60 ml-2">Ctrl + K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Dropdown de Exportação */}
            <div className="relative">
              <button
                onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
                title="Exportar dados"
                className="px-3 py-2 text-xs border border-border/60 bg-secondary/30 text-textSecondary hover:bg-secondary hover:text-foreground font-medium rounded-lg flex items-center gap-2 transition-all duration-150 active:scale-[0.97]"
              >
                <FileSpreadsheet size={13} className="text-green-400" />
                <span className="hidden sm:inline">Exportar</span>
                <ChevronDown size={12} className={`transition-transform duration-200 ${exportDropdownOpen ? 'rotate-180' : ''}`} />
              </button>
              
              {exportDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setExportDropdownOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-44 bg-card border border-border/80 rounded-lg shadow-large z-50 overflow-hidden py-1 animate-fade-in">
                    <button
                      onClick={() => {
                        setExportDropdownOpen(false);
                        handleExport('excel');
                      }}
                      className="w-full text-left px-4 py-2 text-xs text-textSecondary hover:text-foreground hover:bg-secondary/60 flex items-center gap-2.5 transition-colors"
                    >
                      <FileSpreadsheet size={14} className="text-green-400" />
                      <span>Planilha Excel (.xlsx)</span>
                    </button>
                    <button
                      onClick={() => {
                        setExportDropdownOpen(false);
                        handleExport('pdf');
                      }}
                      className="w-full text-left px-4 py-2 text-xs text-textSecondary hover:text-foreground hover:bg-secondary/60 flex items-center gap-2.5 transition-colors"
                    >
                      <FileText size={14} className="text-blue-400" />
                      <span>Relatório PDF (.pdf)</span>
                    </button>
                  </div>
                </>
              )}
            </div>
            
            {user?.role !== 'viewer' && (
              <Link
                to="/devedores?novo=true"
                className="px-3 py-2 text-xs bg-accent hover:bg-accent/90 text-white font-medium rounded-lg flex items-center gap-2 transition-all duration-150 shadow-sm shadow-accent/10 hover:shadow-accent/20 active:scale-[0.97]"
              >
                <PlusCircle size={14} />
                <span>Novo Devedor</span>
              </Link>
            )}
          </div>
        </header>

        {/* Content View */}
        <main className="flex-1 p-6 overflow-y-auto">
          <div className="max-w-7xl mx-auto w-full">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Spotlight Search Overlay */}
      <SpotlightSearch isOpen={spotlightOpen} onClose={() => setSpotlightOpen(false)} />
    </div>
  );
};
