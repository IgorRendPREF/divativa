import React, { createContext, useContext, useState, useEffect } from "react";
import api from "../services/api";
import type { User } from "../types";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadStoredAuth = async () => {
      const storedToken = localStorage.getItem("divativa_token");
      const storedUser = localStorage.getItem("divativa_user");

      if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
        
        // Valida token com o backend para verificar se ainda está ativo
        try {
          const res = await api.get("/auth/me");
          setUser(res.data);
          localStorage.setItem("divativa_user", JSON.stringify(res.data));
        } catch (err) {
          console.error("Token expirado ou inválido ao iniciar aplicação", err);
          logout();
        }
      }
      setIsLoading(false);
    };

    loadStoredAuth();
  }, []);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await api.post("/auth/login", { email, password });
      const { access_token, user: loggedUser } = res.data;

      setToken(access_token);
      setUser(loggedUser);
      localStorage.setItem("divativa_token", access_token);
      localStorage.setItem("divativa_user", JSON.stringify(loggedUser));
    } catch (error) {
      logout();
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("divativa_token");
    localStorage.removeItem("divativa_user");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth deve ser utilizado dentro de um AuthProvider");
  }
  return context;
};
