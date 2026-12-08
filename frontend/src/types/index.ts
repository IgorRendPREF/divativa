export interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "divida_ativa" | "viewer";
  is_approved: boolean;
  created_at: string;
}

export type CDAStatusType = 
  | "Para Protesto"
  | "Protestada"
  | "Ajuizada"
  | "Parcelada"
  | "Quitada"
  | "Remissão"
  | "Prescrição";

export type TipoBaixaType = 
  | "Quitação"
  | "Remissão"
  | "Prescrição";

export interface Baixa {
  id?: number;
  cda_id?: number;
  tipo: TipoBaixaType;
  valor: number;
  data_baixa: string;
  observacoes?: string;
}

export interface LogHistorico {
  id: number;
  cda_id: number;
  user_id: number | null;
  user_email: string | null;
  status_anterior: string | null;
  status_novo: string;
  observacao: string | null;
  data_alteracao: string;
}

export interface CDA {
  id?: number;
  devedor_id?: number;
  numero: string;
  valor_original: number;
  status: CDAStatusType;
  dt_protesto?: string | null;
  dt_ajuizamento?: string | null;
  dt_parcelamento?: string | null;
  dt_arquivamento?: string | null;
  baixas?: Baixa[];
  logs?: LogHistorico[];
  status_prescricao?: "normal" | "risco" | "prescrito";
  dias_para_prescrever?: number | null;
  data_limite_prescricao?: string | null;
}

export interface Devedor {
  id?: number;
  codigo: string;
  cpf_cnpj: string;
  nome_razao: string;
  observacoes?: string;
  created_at?: string;
  updated_at?: string;
  cdas: CDA[];
}

export interface CalculationResult {
  prin: number;
  ipca_percent: number;
  fCor: number;
  vlCor: number;
  vlCrig: number;
  dias: number;
  meses: number;
  pMul: number;
  vlMul: number;
  vlJur: number;
  sub: number;
  ajuiz: boolean;
  vlHon: number;
  total: number;
  cda_id?: number;
  cda_numero?: string;
  status?: string;
  calculado?: boolean;
  msg?: string;
  saldo_devedor?: number;
}

export interface BatchCalculationResult {
  devedor_nome: string;
  devedor_id: number;
  total_geral: number;
  total_honorarios: number;
  detalhes: CalculationResult[];
}

export interface AuditLog {
  id: number;
  action: string;
  description: string;
  user_email: string;
  timestamp: string;
  diff_payload?: any;
}

export interface IPCAConfigLog {
  id: number;
  ipca: number;
  periodo_ref: string;
  calculado_em: string;
  cdas_atualizadas: number;
}

export interface IPCAStatus {
  ipca: number;
  periodo: string;
  atualizado_em: string;
}

