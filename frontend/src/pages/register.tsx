import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../services/api";
import { Mail, Lock, User, Loader2, ArrowLeft } from "lucide-react";
import brasaoLogo from "../assets/brasao.png";

export const Register: React.FC = () => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password || !confirmPassword) {
      setError("Todos os campos são obrigatórios.");
      return;
    }

    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      await api.post("/auth/register", { name, email, password });
      setSuccess("Operador cadastrado com sucesso! Redirecionando para login...");
      setTimeout(() => {
        navigate("/login");
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.msg || "Erro ao registrar operador.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Círculos de luz decorativos de fundo */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/10 rounded-full blur-[100px] pointer-events-none animate-pulse duration-[8000ms]" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-purple-600/10 rounded-full blur-[100px] pointer-events-none animate-pulse duration-[10000ms]" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-accent/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Container Principal */}
      <div className="w-full max-w-md glass-panel glow-border rounded-xl p-8 relative z-10 animate-slide-up">
        {/* Voltar */}
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs text-textSecondary hover:text-foreground mb-6 transition-colors font-semibold group">
          <ArrowLeft size={13} className="group-hover:-translate-x-0.5 transition-transform" />
          Voltar para o Login
        </Link>
 
        {/* Logo/Header */}
        <div className="flex flex-col items-center gap-3 mb-6">
          <div className="p-1 bg-accent/5 border border-accent/15 rounded-xl shadow-glow w-16 h-16 overflow-hidden flex items-center justify-center">
            <img src={brasaoLogo} alt="Brasão Mafra" className="w-full h-full object-contain" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-foreground tracking-tight">Novo Operador</h2>
            <p className="text-xs text-textSecondary mt-1 px-4 leading-relaxed">Cadastre um usuário administrativo para acessar o painel de Dívida Ativa.</p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs rounded-lg animate-fade-in flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400 inline-block shrink-0" />
              {error}
            </div>
          )}

          {success && (
            <div className="p-3.5 bg-green-500/10 border border-green-500/25 text-green-400 text-xs rounded-lg animate-fade-in flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block shrink-0 animate-ping" />
              {success}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-textSecondary uppercase tracking-wider">Nome Completo</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" size={15} />
              <input
                type="text"
                placeholder="Ex: João da Silva"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pl-10 text-xs"
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-textSecondary uppercase tracking-wider">E-mail</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" size={15} />
              <input
                type="email"
                placeholder="nome@mafra.sc.gov.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10 text-xs"
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-textSecondary uppercase tracking-wider">Senha</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" size={15} />
              <input
                type="password"
                placeholder="Mínimo de 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10 text-xs"
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-textSecondary uppercase tracking-wider">Confirmar Senha</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" size={15} />
              <input
                type="password"
                placeholder="Repita a senha cadastrada"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="pl-10 text-xs"
                required
                disabled={loading}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accent hover:bg-accent/90 text-white py-2.5 px-4 rounded-lg font-semibold text-xs transition-all duration-150 flex items-center justify-center gap-2 mt-6 shadow-sm shadow-accent/15"
          >
            {loading ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Registrando Operador...
              </>
            ) : (
              "Criar Conta Administrativa"
            )}
          </button>
        </form>
      </div>

      <span className="text-[10px] text-textMuted tracking-wider font-semibold uppercase absolute bottom-4">
        Controle de Débitos v2.0
      </span>
    </div>
  );
};
