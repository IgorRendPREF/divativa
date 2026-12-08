import React, { useState, useEffect } from "react";
import api from "../services/api";
import type { User } from "../types";
import { 
  Users, 
  UserCheck, 
  UserX, 
  UserCog, 
  AlertCircle,
  Clock,
  Trash2,
  Check
} from "lucide-react";

export const UsersPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Controle de estado para alteração de perfil
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [selectedRole, setSelectedRole] = useState<"admin" | "divida_ativa" | "viewer">("viewer");

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/users");
      setUsers(res.data);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.msg || "Erro ao carregar usuários.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleApprove = async (userId: number, role: "admin" | "divida_ativa" | "viewer") => {
    try {
      await api.put(`/users/${userId}`, {
        is_approved: true,
        role: role
      });
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.msg || "Erro ao aprovar usuário.");
    }
  };

  const handleUpdateRole = async (userId: number) => {
    try {
      await api.put(`/users/${userId}`, {
        role: selectedRole
      });
      setEditingUserId(null);
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.msg || "Erro ao alterar perfil do usuário.");
    }
  };

  const handleDeleteUser = async (userId: number, email: string) => {
    if (!window.confirm(`Tem certeza que deseja excluir permanentemente o cadastro de ${email}?`)) {
      return;
    }
    try {
      await api.delete(`/users/${userId}`);
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.msg || "Erro ao excluir usuário.");
    }
  };

  // Separa usuários pendentes e ativos
  const pendingUsers = users.filter(u => !u.is_approved);
  const activeUsers = users.filter(u => u.is_approved);

  return (
    <div className="space-y-6 select-none animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
          <Users className="text-indigo-400" size={22} />
          Controle de Usuários e Perfis
        </h1>
        <p className="text-xs text-textSecondary">
          Aprove cadastros pendentes, altere privilégios de acesso ou gerencie contas cadastradas.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 text-xs flex items-center gap-3">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8">
          
          {/* Seção 1: Cadastros Pendentes */}
          <div className="bg-card/45 backdrop-blur-md border border-border/50 rounded-xl overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-border/50 bg-secondary/10 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Clock className="text-orange-400" size={16} />
                Aprovações Pendentes
                <span className="font-mono text-[10px] bg-orange-500/10 text-orange-400 border border-orange-500/20 px-2 py-0.5 rounded-full font-bold">
                  {pendingUsers.length}
                </span>
              </h2>
            </div>
            
            {pendingUsers.length === 0 ? (
              <div className="px-6 py-10 text-center text-textSecondary text-xs">
                Nenhum cadastro aguardando aprovação no momento.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border/40 text-textMuted bg-secondary/5 font-semibold">
                      <th className="px-6 py-3 font-semibold">Nome</th>
                      <th className="px-6 py-3 font-semibold">E-mail</th>
                      <th className="px-6 py-3 font-semibold">Registrado em</th>
                      <th className="px-6 py-3 font-semibold text-right">Aprovar como</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20">
                    {pendingUsers.map(u => (
                      <tr key={u.id} className="hover:bg-secondary/15 transition-colors">
                        <td className="px-6 py-3.5 font-medium text-foreground">{u.name}</td>
                        <td className="px-6 py-3.5 text-textSecondary font-mono">{u.email}</td>
                        <td className="px-6 py-3.5 text-textSecondary">
                          {new Date(u.created_at).toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit"
                          })}
                        </td>
                        <td className="px-6 py-3.5 text-right flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleApprove(u.id, "viewer")}
                            className="px-2.5 py-1.5 rounded-lg border border-green-500/30 text-green-400 bg-green-500/5 hover:bg-green-500/10 transition-colors text-[10px] font-bold"
                          >
                            Leitor (viewer)
                          </button>
                          <button
                            onClick={() => handleApprove(u.id, "divida_ativa")}
                            className="px-2.5 py-1.5 rounded-lg border border-accent/30 text-accent bg-accent/5 hover:bg-accent/10 transition-colors text-[10px] font-bold"
                          >
                            Operador (divida_ativa)
                          </button>
                          <button
                            onClick={() => handleApprove(u.id, "admin")}
                            className="px-2.5 py-1.5 rounded-lg border border-red-500/30 text-red-400 bg-red-500/5 hover:bg-red-500/10 transition-colors text-[10px] font-bold"
                          >
                            Admin
                          </button>
                          <span className="w-[1px] h-4 bg-border/40 mx-1"></span>
                          <button
                            onClick={() => handleDeleteUser(u.id, u.email)}
                            title="Recusar cadastro"
                            className="p-1.5 text-textSecondary hover:text-red-400 hover:bg-secondary/60 rounded-md transition-colors"
                          >
                            <UserX size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Seção 2: Usuários Ativos */}
          <div className="bg-card/45 backdrop-blur-md border border-border/50 rounded-xl overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-border/50 bg-secondary/10">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <UserCheck className="text-indigo-400" size={16} />
                Contas Ativas
                <span className="font-mono text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded-full font-bold">
                  {activeUsers.length}
                </span>
              </h2>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border/40 text-textMuted bg-secondary/5 font-semibold">
                    <th className="px-6 py-3 font-semibold">Nome</th>
                    <th className="px-6 py-3 font-semibold">E-mail</th>
                    <th className="px-6 py-3 font-semibold">Perfil / Role</th>
                    <th className="px-6 py-3 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {activeUsers.map(u => (
                    <tr key={u.id} className="hover:bg-secondary/15 transition-colors">
                      <td className="px-6 py-3.5 font-medium text-foreground">{u.name}</td>
                      <td className="px-6 py-3.5 text-textSecondary font-mono">{u.email}</td>
                      <td className="px-6 py-3.5">
                        {editingUserId === u.id ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={selectedRole}
                              onChange={(e) => setSelectedRole(e.target.value as any)}
                              className="bg-background border border-border px-2 py-1 rounded text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                            >
                              <option value="viewer">viewer (Leitor)</option>
                              <option value="divida_ativa">divida_ativa (Operador)</option>
                              <option value="admin">admin (Administrador)</option>
                            </select>
                            <button
                              onClick={() => handleUpdateRole(u.id)}
                              className="p-1 text-green-400 bg-green-500/10 hover:bg-green-500/20 rounded border border-green-500/20 transition-colors"
                            >
                              <Check size={12} />
                            </button>
                            <button
                              onClick={() => setEditingUserId(null)}
                              className="p-1 text-textSecondary hover:text-foreground bg-secondary/50 rounded border border-border/20 transition-colors"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            {u.role === 'admin' && (
                              <span className="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded text-[10px] font-semibold">
                                Administrador (admin)
                              </span>
                            )}
                            {u.role === 'divida_ativa' && (
                              <span className="bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded text-[10px] font-semibold">
                                Operador (divida_ativa)
                              </span>
                            )}
                            {u.role === 'viewer' && (
                              <span className="bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5 rounded text-[10px] font-semibold">
                                Leitor (viewer)
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right flex items-center justify-end gap-2">
                        {editingUserId !== u.id && (
                          <button
                            onClick={() => {
                              setEditingUserId(u.id);
                              setSelectedRole(u.role);
                            }}
                            title="Alterar perfil"
                            className="p-1.5 text-textSecondary hover:text-indigo-400 hover:bg-secondary/60 rounded-md transition-colors"
                          >
                            <UserCog size={15} />
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteUser(u.id, u.email)}
                          title="Excluir usuário"
                          className="p-1.5 text-textSecondary hover:text-red-400 hover:bg-secondary/60 rounded-md transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};
