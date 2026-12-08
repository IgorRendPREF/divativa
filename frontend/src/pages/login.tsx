import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import { Lock, Mail, Loader2, ChevronRight } from "lucide-react";
import brasaoLogo from "../assets/brasao.png";

export const Login: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Por favor, preencha todos os campos.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err: any) {
      console.error(err);
      setError(
        err.response?.data?.msg || 
        "Erro ao fazer login. Verifique suas credenciais."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Círculos de luz decorativos de fundo */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/10 rounded-full blur-[100px] pointer-events-none animate-pulse duration-[8000ms]" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-purple-600/800 bg-purple-600/10 rounded-full blur-[100px] pointer-events-none animate-pulse duration-[10000ms]" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-accent/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Container Principal */}
      <div className="w-full max-w-md glass-panel glow-border rounded-xl p-8 relative z-10 animate-slide-up">
        {/* Header Logo */}
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="p-1 bg-accent/5 border border-accent/15 rounded-xl shadow-glow w-16 h-16 overflow-hidden flex items-center justify-center">
            <img src={brasaoLogo} alt="Brasão Mafra" className="w-full h-full object-contain" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Dívida Ativa</h1>
            <p className="text-xs text-textSecondary uppercase tracking-widest mt-1 font-semibold">Painel de Operações</p>
          </div>
        </div>


        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs rounded-lg animate-fade-in flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400 inline-block shrink-0" />
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-textSecondary uppercase tracking-wider">E-mail Institucional</label>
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
            <div className="flex justify-between items-center">
              <label className="text-[11px] font-bold text-textSecondary uppercase tracking-wider">Senha</label>
              <Link
                to="/forgot-password"
                className="text-[11px] font-semibold text-accent hover:text-accent/90 transition-colors"
              >
                Esqueceu a senha?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" size={15} />
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10 text-xs"
                required
                disabled={loading}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accent hover:bg-accent/90 text-white py-2.5 px-4 rounded-lg font-semibold text-xs transition-all duration-150 flex items-center justify-center gap-2 mt-6 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none shadow-sm shadow-accent/15 hover:shadow-accent/30"
          >
            {loading ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Validando Acesso...
              </>
            ) : (
              <>
                Entrar no Sistema
                <ChevronRight size={14} />
              </>
            )}
          </button>

          {/* Registro */}
          <div className="text-center mt-6 text-xs text-textSecondary border-t border-border/40 pt-5">
            Ambiente Restrito. Novo operador?{" "}
            <Link to="/register" className="text-accent hover:text-accent/90 font-semibold transition-colors">
              Registrar-se
            </Link>
          </div>
        </form>
      </div>

      {/* Footer minimalista */}
      <span className="text-[10px] text-textMuted tracking-wider font-semibold uppercase absolute bottom-4">
        Controle de Débitos v2.0
      </span>
    </div>
  );
};
