import React, { useState, useEffect } from "react";
import api from "../services/api";
import type { AuditLog } from "../types";
import {
  History,
  Search,
  Filter,
  User,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Edit2
} from "lucide-react";

const DiffView: React.FC<{ diff: any }> = ({ diff }) => {
  if (!diff || typeof diff !== 'object') {
    return <span className="text-textMuted italic text-[10px]">Nenhuma alteração de dados registrada.</span>;
  }

  const formatVal = (v: any): string => {
    if (v === null || v === undefined) return "nulo";
    if (typeof v === "boolean") return v ? "Sim" : "Não";
    if (typeof v === "object") return JSON.stringify(v);
    return String(v);
  };

  const renderChanges = (obj: any, path: string = ""): React.ReactNode => {
    if (obj && typeof obj === 'object' && 'before' in obj && 'after' in obj) {
      return (
        <div key={path} className="flex flex-wrap items-center gap-1.5 py-1 px-2 hover:bg-secondary/20 rounded">
          <span className="text-textSecondary font-semibold min-w-[120px]">{path}:</span>
          <span className="line-through text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20 text-[10px]">
            {formatVal(obj.before)}
          </span>
          <span className="text-textMuted text-[10px]">&rarr;</span>
          <span className="text-green-400 bg-green-500/10 px-1.5 py-0.5 rounded border border-green-500/20 text-[10px] font-bold">
            {formatVal(obj.after)}
          </span>
        </div>
      );
    }

    if (obj && typeof obj === 'object' && ('added' in obj || 'removed' in obj || 'updated' in obj)) {
      return (
        <div key={path} className="space-y-3 border-l-2 border-border pl-3 mt-1.5 w-full">
          {path && <div className="text-[10px] font-bold text-accent uppercase tracking-wider">{path}</div>}
          
          {obj.added && obj.added.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[9px] text-green-400 font-bold uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full" /> Adicionado(s)
              </div>
              {obj.added.map((item: any, i: number) => (
                <div key={i} className="bg-green-950/15 border border-green-500/25 p-2 rounded-lg text-[10px] space-y-1">
                  {Object.entries(item).map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <span className="text-green-400 font-medium">{k}:</span>
                      <span className="text-green-200">{formatVal(v)}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {obj.removed && obj.removed.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[9px] text-red-400 font-bold uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" /> Removido(s)
              </div>
              {obj.removed.map((item: any, i: number) => (
                <div key={i} className="bg-red-950/15 border border-red-500/25 p-2 rounded-lg text-[10px] space-y-1 opacity-80">
                  {Object.entries(item).map(([k, v]) => (
                    <div key={k} className="flex gap-2 line-through">
                      <span className="text-red-400 font-medium">{k}:</span>
                      <span className="text-red-300">{formatVal(v)}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {obj.updated && obj.updated.length > 0 && (
            <div className="space-y-2">
              <div className="text-[9px] text-blue-400 font-bold uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full" /> Atualizado(s)
              </div>
              {obj.updated.map((item: any, i: number) => (
                <div key={i} className="bg-blue-950/10 border border-blue-500/20 p-2.5 rounded-lg text-[10px] space-y-2">
                  <div className="text-[9px] font-bold text-blue-300 border-b border-blue-500/20 pb-1 flex justify-between">
                    <span>Item ID: {item.id || item.numero || i}</span>
                    {item.numero && <span>Nº {item.numero}</span>}
                  </div>
                  <div className="space-y-1">
                    {renderChanges(item.changes)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (typeof obj === 'object') {
      return (
        <div className="space-y-1.5 w-full">
          {Object.entries(obj).map(([key, val]) => {
            const nestedPath = path ? `${path} ➔ ${key}` : key;
            
            if (val && typeof val === 'object' && ('before' in val || 'after' in val || 'added' in val || 'removed' in val || 'updated' in val)) {
              return renderChanges(val, nestedPath);
            }
            
            return (
              <div key={key} className="border-l border-border/40 pl-2.5 py-1">
                <span className="text-textSecondary font-semibold text-[10px] uppercase tracking-wider block mb-1">{key}</span>
                {renderChanges(val, "")}
              </div>
            );
          })}
        </div>
      );
    }

    return null;
  };

  return <div className="space-y-1.5 w-full">{renderChanges(diff)}</div>;
};

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState("");
  const [actionFilter, setActionFilter] = useState("all");

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/audit-logs");
      setLogs(res.data);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.msg || "Erro ao carregar logs de auditoria.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  // Determinar cores/ícones baseado no tipo de ação
  const getActionBadge = (action: string) => {
    const actionLower = action.toLowerCase();
    
    if (actionLower.includes("criar") || actionLower.includes("cadastrar") || actionLower.includes("adicionar")) {
      return (
        <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase">
          Criar
        </span>
      );
    }
    
    if (actionLower.includes("deletar") || actionLower.includes("excluir") || actionLower.includes("remover") || actionLower.includes("recusar")) {
      return (
        <span className="bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase">
          Excluir
        </span>
      );
    }

    if (actionLower.includes("editar") || actionLower.includes("atualizar") || actionLower.includes("alterar") || actionLower.includes("perfil")) {
      return (
        <span className="bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase">
          Editar
        </span>
      );
    }

    if (actionLower.includes("baixa")) {
      return (
        <span className="bg-purple-500/10 text-purple-400 border border-purple-500/20 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase">
          Baixa
        </span>
      );
    }

    if (actionLower.includes("aprovar") || actionLower.includes("autorizar")) {
      return (
        <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase">
          Aprovar
        </span>
      );
    }

    return (
      <span className="bg-secondary text-textSecondary border border-border px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase">
        Outro
      </span>
    );
  };

  const getActionCategory = (action: string): string => {
    const actionLower = action.toLowerCase();
    if (actionLower.includes("criar") || actionLower.includes("cadastrar") || actionLower.includes("adicionar")) return "create";
    if (actionLower.includes("deletar") || actionLower.includes("excluir") || actionLower.includes("remover") || actionLower.includes("recusar")) return "delete";
    if (actionLower.includes("editar") || actionLower.includes("atualizar") || actionLower.includes("alterar") || actionLower.includes("perfil")) return "update";
    if (actionLower.includes("baixa")) return "baixa";
    if (actionLower.includes("aprovar") || actionLower.includes("autorizar")) return "approve";
    return "other";
  };

  // Filtragem dos logs
  const filteredLogs = logs.filter(log => {
    const matchesSearch = 
      log.user_email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.description && log.description.toLowerCase().includes(searchTerm.toLowerCase()));

    const category = getActionCategory(log.action);
    const matchesAction = actionFilter === "all" || category === actionFilter;

    return matchesSearch && matchesAction;
  });

  return (
    <div className="space-y-6 select-none animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
          <History className="text-orange-400" size={22} />
          Logs de Auditoria
        </h1>
        <p className="text-xs text-textSecondary">
          Histórico completo de ações operacionais e de segurança realizadas no sistema.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 text-xs flex items-center gap-3">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Barra de Filtros */}
      <div className="flex flex-col sm:flex-row gap-3 bg-card/45 backdrop-blur-md p-4 border border-border/50 rounded-xl">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-textMuted" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por usuário, ação ou detalhe..."
            className="w-full pl-10 pr-4 py-2 bg-secondary/35 border border-border/50 rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-textMuted/65 transition-colors"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-textMuted hover:text-foreground text-xs"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-48">
          <Filter size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-textMuted" />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full pl-10 pr-8 py-2 bg-secondary/35 border border-border/50 rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent appearance-none transition-colors"
          >
            <option value="all">Todas as ações</option>
            <option value="create">Criação</option>
            <option value="update">Edição / Alteração</option>
            <option value="delete">Exclusão</option>
            <option value="approve">Aprovação de Usuário</option>
            <option value="baixa">Baixas de CDAs</option>
            <option value="other">Outros</option>
          </select>
          <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-textMuted border-l border-border/30 pl-2">
            ▼
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent"></div>
        </div>
      ) : (
        <div className="bg-card/45 backdrop-blur-md border border-border/50 rounded-xl overflow-hidden shadow-sm">
          {filteredLogs.length === 0 ? (
            <div className="px-6 py-12 text-center text-textSecondary text-xs">
              Nenhum registro de auditoria correspondente aos filtros.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border/40 text-textMuted bg-secondary/5 font-semibold">
                    <th className="px-6 py-3 font-semibold w-40">Data e Hora</th>
                    <th className="px-6 py-3 font-semibold w-44">Usuário</th>
                    <th className="px-6 py-3 font-semibold w-40">Tipo</th>
                    <th className="px-6 py-3 font-semibold w-48">Ação</th>
                    <th className="px-6 py-3 font-semibold">Detalhamento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {filteredLogs.map(log => {
                    const isExpanded = expandedLogId === log.id;
                    const hasDiff = !!log.diff_payload && Object.keys(log.diff_payload).length > 0;
                    return (
                      <React.Fragment key={log.id}>
                        <tr 
                          onClick={() => hasDiff && setExpandedLogId(isExpanded ? null : log.id)}
                          className={`hover:bg-secondary/15 transition-colors group ${
                            hasDiff ? "cursor-pointer" : ""
                          } ${isExpanded ? "bg-secondary/10" : ""}`}
                        >
                          {/* Timestamp */}
                          <td className="px-6 py-3.5 text-textSecondary font-mono whitespace-nowrap">
                            <span className="flex items-center gap-1.5 text-[11px]">
                              <Clock size={12} className="text-textMuted" />
                              {new Date(log.timestamp).toLocaleDateString("pt-BR", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              })}{" "}
                              {new Date(log.timestamp).toLocaleTimeString("pt-BR", {
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit"
                              })}
                            </span>
                          </td>

                          {/* Usuário */}
                          <td className="px-6 py-3.5 font-medium text-foreground truncate max-w-[176px]">
                            <span className="flex items-center gap-1.5">
                              <User size={13} className="text-blue-400/80" />
                              <span className="truncate" title={log.user_email}>{log.user_email}</span>
                            </span>
                          </td>

                          {/* Categoria / Tipo */}
                          <td className="px-6 py-3.5">
                            {getActionBadge(log.action)}
                          </td>

                          {/* Nome da Ação */}
                          <td className="px-6 py-3.5 font-semibold text-foreground">
                            {log.action}
                          </td>

                          {/* Descrição / Detalhes */}
                          <td className="px-6 py-3.5 text-textSecondary font-normal max-w-md">
                            <div className="flex flex-col gap-1.5">
                              <div className="bg-secondary/10 group-hover:bg-secondary/20 p-2 rounded-lg border border-border/20 max-h-24 overflow-y-auto font-mono text-[10px] whitespace-pre-wrap leading-relaxed">
                                {log.description || <span className="text-textMuted italic">Sem detalhes adicionais</span>}
                              </div>
                              {hasDiff && (
                                <span className="text-[9px] text-accent font-bold flex items-center gap-1 mt-1 transition-colors select-none">
                                  {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                                  {isExpanded ? "Ocultar alterações detalhadas" : "Visualizar alterações detalhadas"}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && hasDiff && (
                          <tr className="bg-secondary/5">
                            <td colSpan={5} className="px-6 py-4 border-b border-border/20">
                              <div className="glass-panel border border-border/40 rounded-xl p-4 space-y-3 bg-[#0d0e12]/80 max-w-4xl animate-fade-in shadow-inner">
                                <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5 border-b border-border/40 pb-2 mb-2 font-sans select-none">
                                  <Edit2 size={12} className="text-accent" />
                                  <span>Alterações de Estado</span>
                                </h4>
                                <div className="space-y-3 font-mono text-xs max-h-[350px] overflow-y-auto custom-scrollbar">
                                  <DiffView diff={log.diff_payload} />
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
