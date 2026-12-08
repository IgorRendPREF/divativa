import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/auth-context";
import api from "../../services/api";
import { 
  Search, 
  ArrowRight, 
  Command,
  FileText, 
  BarChart3, 
  Users, 
  Calculator, 
  History, 
  Settings, 
  UserCheck 
} from "lucide-react";

interface SpotlightSearchProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SearchItem {
  type: "action" | "devedor";
  label: string;
  sublabel?: string;
  path: string;
  icon: React.ReactNode;
  id?: number;
}

export const SpotlightSearch: React.FC<SpotlightSearchProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // List of constant action items
  const getActionItems = (): SearchItem[] => {
    const items: SearchItem[] = [
      {
        type: "action",
        label: "Painel Geral",
        sublabel: "Visualizar gráficos e resumos estatísticos",
        path: "/dashboard",
        icon: <BarChart3 size={16} className="text-blue-400" />
      },
      {
        type: "action",
        label: "Cadastro Geral",
        sublabel: "Listagem de devedores e consulta de CDAs",
        path: "/devedores",
        icon: <Users size={16} className="text-emerald-400" />
      },
      {
        type: "action",
        label: "Calculadora Legal",
        sublabel: "Simulador de cálculo de atualização monetária",
        path: "/calculadora",
        icon: <Calculator size={16} className="text-purple-400" />
      }
    ];

    if (user?.role === "admin" || user?.role === "divida_ativa") {
      items.push({
        type: "action",
        label: "Auditoria",
        sublabel: "Histórico de logs de ações do sistema",
        path: "/audit-logs",
        icon: <History size={16} className="text-orange-400" />
      });
      items.push({
        type: "action",
        label: "Ajustes IPCA",
        sublabel: "Configurar taxa de correção monetária",
        path: "/config",
        icon: <Settings size={16} className="text-blue-400" />
      });
    }

    if (user?.role === "admin") {
      items.push({
        type: "action",
        label: "Usuários",
        sublabel: "Gerenciamento de contas e permissões",
        path: "/users",
        icon: <UserCheck size={16} className="text-indigo-400" />
      });
    }

    return items;
  };

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setResults(getActionItems());
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Handle devedores search
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(getActionItems());
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get(`/devedores?q=${encodeURIComponent(query)}&per_page=6`);
        const devedores = res.data.items || [];
        
        const devedoresItems: SearchItem[] = devedores.map((d: any) => ({
          type: "devedor",
          label: d.nome_razao,
          sublabel: `Código: ${d.codigo} | CPF/CNPJ: ${d.cpf_cnpj}`,
          path: `/devedores?select=${d.id}`,
          icon: <FileText size={16} className="text-gray-400" />,
          id: d.id
        }));

        // Combine actions filtered by query + devedores search
        const actionsFiltered = getActionItems().filter(item => 
          item.label.toLowerCase().includes(query.toLowerCase())
        );

        setResults([...actionsFiltered, ...devedoresItems]);
        setSelectedIndex(0);
      } catch (err) {
        console.error("Erro na busca de devedores", err);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [query]);

  // Keyboard navigation inside spotlight
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % Math.max(results.length, 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + results.length) % Math.max(results.length, 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (results[selectedIndex]) {
          handleSelect(results[selectedIndex]);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, results, selectedIndex]);

  const handleSelect = (item: SearchItem) => {
    navigate(item.path);
    onClose();
  };

  // Close when clicking outside modal
  const handleOverlayClick = (e: React.MouseEvent) => {
    if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-sm px-4 animate-fade-in"
      onClick={handleOverlayClick}
    >
      <div 
        ref={containerRef}
        className="w-full max-w-xl bg-[#0b0c10]/90 border border-border/80 rounded-xl shadow-2xl glass-panel overflow-hidden flex flex-col max-h-[60vh] animate-slide-up"
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border/50 bg-secondary/15">
          <Search size={18} className="text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Digite para buscar devedores ou comandos..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent border-none p-0 text-sm text-foreground outline-none placeholder:text-muted-foreground/60 focus:ring-0 focus:border-none"
            style={{ boxShadow: 'none' }}
          />
          <div className="flex items-center gap-1 bg-secondary/80 border border-border/40 px-2 py-0.5 rounded text-[10px] text-muted-foreground font-mono select-none">
            <span className="text-[8px]">ESC</span>
          </div>
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              <span className="inline-block animate-spin rounded-full h-4 w-4 border-2 border-accent border-t-transparent mr-2 align-middle"></span>
              Buscando devedores...
            </div>
          ) : results.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              Nenhum resultado encontrado.
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={`${item.type}-${item.path}-${idx}`}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-lg cursor-pointer transition-all duration-150 ${
                    isSelected 
                      ? "bg-secondary text-foreground border-l-2 border-accent" 
                      : "text-textSecondary hover:bg-secondary/40 hover:text-foreground"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 rounded-md ${isSelected ? "bg-accent/10 border border-accent/20" : "bg-secondary/20"}`}>
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      {item.sublabel && (
                        <div className="text-[10px] text-muted-foreground truncate mt-0.5">{item.sublabel}</div>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <div className="flex items-center gap-1 text-[10px] text-accent animate-fade-in">
                      <span>Ir</span>
                      <ArrowRight size={10} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Shortcut Guide */}
        <div className="px-4 py-2 bg-secondary/10 border-t border-border/30 text-[10px] text-muted-foreground flex items-center justify-between select-none">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="font-mono bg-secondary/40 border border-border/40 px-1 py-0.2 rounded text-[8px]">↑↓</span> Navegar
            </span>
            <span className="flex items-center gap-1">
              <span className="font-mono bg-secondary/40 border border-border/40 px-1.5 py-0.2 rounded text-[8px]">Enter</span> Selecionar
            </span>
          </div>
          <div className="flex items-center gap-1 font-semibold text-[9px] text-accent">
            <Command size={10} />
            <span>Spotlight</span>
          </div>
        </div>
      </div>
    </div>
  );
};
