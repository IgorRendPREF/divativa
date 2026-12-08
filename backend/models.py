import enum
from datetime import datetime, date
from extensions import db
import bcrypt

# ── ENUMS ─────────────────────────────────────────────────────────────────────

class CDAStatus(enum.Enum):
    PARA_PROTESTO = "Para Protesto"
    PROTESTADA = "Protestada"
    AJUIZADA = "Ajuizada"
    PARCELADA = "Parcelada"
    QUITADA = "Quitada"
    REMISSÃO = "Remissão"
    PRESCRIÇÃO = "Prescrição"

class TipoBaixa(enum.Enum):
    QUITACAO = "Quitação"
    REMISSAO = "Remissão"
    PRESCRICAO = "Prescrição"

# ── MODELOS ───────────────────────────────────────────────────────────────────

class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, index=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    reset_token = db.Column(db.String(255), nullable=True)
    role = db.Column(db.String(20), default='viewer', nullable=False)
    is_approved = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Relacionamentos
    logs = db.relationship('LogHistorico', backref='user', lazy=True)

    def set_password(self, password):
        self.password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

    def check_password(self, password):
        try:
            return bcrypt.checkpw(password.encode('utf-8'), self.password_hash.encode('utf-8'))
        except Exception:
            return False

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "is_approved": self.is_approved,
            "created_at": self.created_at.isoformat()
        }


class Devedor(db.Model):
    __tablename__ = 'devedores'

    id = db.Column(db.Integer, primary_key=True)
    codigo = db.Column(db.String(50), unique=True, index=True, nullable=False)
    cpf_cnpj = db.Column(db.String(20), nullable=False)
    nome_razao = db.Column(db.String(200), nullable=False)
    observacoes = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relacionamento com CDA (com remoção em cascata)
    cdas = db.relationship('CDA', backref='devedor', cascade='all, delete-orphan', lazy=True)

    def to_dict(self):
        return {
            "id": self.id,
            "codigo": self.codigo,
            "cpf_cnpj": self.cpf_cnpj,
            "nome_razao": self.nome_razao,
            "observacoes": self.observacoes,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "cdas": [cda.to_dict(include_relations=True) for cda in self.cdas]
        }


class CDA(db.Model):
    __tablename__ = 'cdas'

    id = db.Column(db.Integer, primary_key=True)
    devedor_id = db.Column(db.Integer, db.ForeignKey('devedores.id'), nullable=False)
    numero = db.Column(db.String(50), unique=True, index=True, nullable=False)
    valor_original = db.Column(db.Numeric(15, 2), nullable=False)
    
    # Armazena o valor do Enum
    status = db.Column(db.Enum(CDAStatus), default=CDAStatus.PARA_PROTESTO, nullable=False)
    
    dt_protesto = db.Column(db.Date, nullable=True)
    dt_ajuizamento = db.Column(db.Date, nullable=True)
    dt_parcelamento = db.Column(db.Date, nullable=True)
    dt_arquivamento = db.Column(db.Date, nullable=True)

    # Relacionamentos
    baixas = db.relationship('Baixa', backref='cda', cascade='all, delete-orphan', lazy=True)
    logs = db.relationship('LogHistorico', backref='cda', cascade='all, delete-orphan', lazy=True)

    def to_dict(self, include_relations=True):
        data = {
            "id": self.id,
            "devedor_id": self.devedor_id,
            "numero": self.numero,
            "valor_original": float(self.valor_original),
            "status": self.status.value,
            "dt_protesto": self.dt_protesto.isoformat() if self.dt_protesto else None,
            "dt_ajuizamento": self.dt_ajuizamento.isoformat() if self.dt_ajuizamento else None,
            "dt_parcelamento": self.dt_parcelamento.isoformat() if self.dt_parcelamento else None,
            "dt_arquivamento": self.dt_arquivamento.isoformat() if self.dt_arquivamento else None,
        }

        # Cálculo de Prescrição Watchdog
        dates = []
        if self.dt_protesto:
            dates.append(self.dt_protesto)
        if self.dt_parcelamento:
            dates.append(self.dt_parcelamento)
        if not dates and self.devedor and self.devedor.created_at:
            dates.append(self.devedor.created_at.date())

        base_date = min(dates) if dates else None
        status_prescricao = "normal"
        dias_para_prescrever = None
        data_limite_prescricao = None

        if base_date and self.status not in [CDAStatus.AJUIZADA, CDAStatus.QUITADA, CDAStatus.REMISSÃO, CDAStatus.PRESCRIÇÃO]:
            try:
                limite = base_date.replace(year=base_date.year + 5)
            except ValueError:
                limite = base_date.replace(year=base_date.year + 5, day=28)
            
            hoje = date.today()
            dias_para_prescrever = (limite - hoje).days
            data_limite_prescricao = limite.isoformat()

            elapsed_months = (hoje.year - base_date.year) * 12 + (hoje.month - base_date.month)
            if hoje.day < base_date.day:
                elapsed_months -= 1

            if elapsed_months >= 60:
                status_prescricao = "prescrito"
            elif elapsed_months >= 54:
                status_prescricao = "risco"

        data.update({
            "status_prescricao": status_prescricao,
            "dias_para_prescrever": dias_para_prescrever,
            "data_limite_prescricao": data_limite_prescricao
        })

        if include_relations:
            data["baixas"] = [baixa.to_dict() for baixa in self.baixas]
            data["logs"] = [log.to_dict() for log in self.logs]
        return data


class Baixa(db.Model):
    __tablename__ = 'baixas'

    id = db.Column(db.Integer, primary_key=True)
    cda_id = db.Column(db.Integer, db.ForeignKey('cdas.id'), nullable=False)
    tipo = db.Column(db.Enum(TipoBaixa), nullable=False)
    valor = db.Column(db.Numeric(15, 2), nullable=False)
    data_baixa = db.Column(db.Date, default=datetime.utcnow().date)
    observacoes = db.Column(db.Text, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "cda_id": self.cda_id,
            "tipo": self.tipo.value,
            "valor": float(self.valor),
            "data_baixa": self.data_baixa.isoformat() if self.data_baixa else None,
            "observacoes": self.observacoes
        }


class LogHistorico(db.Model):
    __tablename__ = 'logs_historico'

    id = db.Column(db.Integer, primary_key=True)
    cda_id = db.Column(db.Integer, db.ForeignKey('cdas.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    status_anterior = db.Column(db.String(50), nullable=True)
    status_novo = db.Column(db.String(50), nullable=False)
    observacao = db.Column(db.Text, nullable=True)
    data_alteracao = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "cda_id": self.cda_id,
            "user_id": self.user_id,
            "user_email": self.user.email if self.user else None,
            "status_anterior": self.status_anterior,
            "status_novo": self.status_novo,
            "observacao": self.observacao,
            "data_alteracao": self.data_alteracao.isoformat()
        }


class AuditLog(db.Model):
    __tablename__ = 'audit_logs'

    id = db.Column(db.Integer, primary_key=True)
    action = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, nullable=True)
    user_email = db.Column(db.String(120), nullable=False)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)
    diff_payload = db.Column(db.JSON, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "action": self.action,
            "description": self.description,
            "user_email": self.user_email,
            "timestamp": self.timestamp.isoformat(),
            "diff_payload": self.diff_payload
        }


class Config(db.Model):
    __tablename__ = 'configs'

    key = db.Column(db.String(50), primary_key=True)
    value = db.Column(db.String(255), nullable=False)

    @classmethod
    def get_value(cls, key, default=None):
        cfg = cls.query.filter_by(key=key).first()
        return cfg.value if cfg else default

    @classmethod
    def set_value(cls, key, value):
        cfg = cls.query.filter_by(key=key).first()
        if cfg:
            cfg.value = str(value)
        else:
            cfg = cls(key=key, value=str(value))
            db.session.add(cfg)


class IPCAAtualizacao(db.Model):
    __tablename__ = 'ipca_atualizacoes'

    id = db.Column(db.Integer, primary_key=True)
    ipca = db.Column(db.Float, nullable=False)
    periodo_ref = db.Column(db.String(20), nullable=False)
    calculado_em = db.Column(db.DateTime, default=datetime.utcnow)
    cdas_atualizadas = db.Column(db.Integer, default=0)

    def to_dict(self):
        return {
            "id": self.id,
            "ipca": self.ipca,
            "periodo_ref": self.periodo_ref,
            "calculado_em": self.calculado_em.isoformat() if self.calculado_em else None,
            "cdas_atualizadas": self.cdas_atualizadas
        }
