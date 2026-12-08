from flask import Blueprint, request, jsonify
from extensions import db
from models import Devedor, CDA, Baixa, LogHistorico, CDAStatus, TipoBaixa, User
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, date
from sqlalchemy import func, case, cast, Date
from services.audit import log_action, compute_diff, devedor_to_dict_full
from decimal import Decimal
import calendar

def months_ago(today, n):
    year = today.year - (n // 12)
    month = today.month - (n % 12)
    if month <= 0:
        year -= 1
        month += 12
    day = today.day
    _, max_days = calendar.monthrange(year, month)
    if day > max_days:
        day = max_days
    return date(year, month, day)

cdas_bp = Blueprint('cdas', __name__)

def check_write_access():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or not user.is_approved:
        return False
    if user.role not in ['admin', 'divida_ativa']:
        return False
    return True

@cdas_bp.route('', methods=['GET'])
@jwt_required()
def list_cdas():
    # Retorna uma lista de todas as CDAs cadastradas
    status_filter = request.args.get('status')
    query = CDA.query

    if status_filter:
        try:
            status_enum = CDAStatus(status_filter)
            query = query.filter_by(status=status_enum)
        except ValueError:
            pass

    cdas = query.all()
    return jsonify([cda.to_dict() for cda in cdas]), 200


@cdas_bp.route('/<int:id>', methods=['GET'])
@jwt_required()
def get_cda(id):
    cda = CDA.query.get_or_404(id)
    return jsonify(cda.to_dict()), 200


@cdas_bp.route('/<int:id>/baixas', methods=['POST'])
@jwt_required()
def add_baixa(id):
    if not check_write_access():
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores e operadores de Dívida Ativa."}), 403
        
    cda = CDA.query.get_or_404(id)
    data = request.get_json() or {}
    tipo_str = data.get('tipo', 'Quitação')
    valor = data.get('valor', 0)
    data_baixa_str = data.get('data_baixa')
    obs = data.get('observacoes')

    if not valor or valor <= 0:
        return jsonify({"msg": "Valor da baixa deve ser maior que zero."}), 400

    try:
        tipo_enum = TipoBaixa(tipo_str)
    except ValueError:
        return jsonify({"msg": f"Tipo de baixa inválido. Válidos: {[t.value for t in TipoBaixa]}"}), 400

    dt_baixa = datetime.strptime(data_baixa_str, '%Y-%m-%d').date() if data_baixa_str else datetime.utcnow().date()

    # Captura o estado antigo do devedor para auditoria
    old_val = devedor_to_dict_full(cda.devedor)

    # Cria a baixa
    baixa = Baixa(
        cda_id=cda.id,
        tipo=tipo_enum,
        valor=valor,
        data_baixa=dt_baixa,
        observacoes=obs
    )
    db.session.add(baixa)

    # Atualiza o status da CDA se o saldo zerar
    soma_baixas = sum(b.valor for b in cda.baixas) + Decimal(str(valor))
    saldo = Decimal(str(cda.valor_original)) - soma_baixas
    if saldo <= 0:
        new_status = CDAStatus.QUITADA
        if tipo_enum == TipoBaixa.REMISSAO:
            new_status = CDAStatus.REMISSÃO
        elif tipo_enum == TipoBaixa.PRESCRICAO:
            new_status = CDAStatus.PRESCRIÇÃO
        
        if cda.status != new_status:
            user_id = get_jwt_identity()
            log = LogHistorico(
                cda_id=cda.id,
                user_id=user_id,
                status_anterior=cda.status.value,
                status_novo=new_status.value,
                observacao="Quitação automática devido ao saldo devedor zerado"
            )
            db.session.add(log)
            cda.status = new_status

    try:
        db.session.flush()
        # Captura o estado novo e calcula o diff
        new_val = devedor_to_dict_full(cda.devedor)
        diff = compute_diff(old_val, new_val)

        db.session.commit()
        log_action("Registrar Baixa CDA", f"Baixa de {tipo_str} no valor de R$ {valor:.2f} registrada para a CDA {cda.numero}.", diff_payload=diff)
        return jsonify(baixa.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro ao registrar baixa: {str(e)}"}), 500


@cdas_bp.route('/stats', methods=['GET'])
@jwt_required()
def get_dashboard_stats():
    """
    Endpoint que retorna as estatísticas agregadas para renderização do Dashboard.
    Valores originais, saldos reais pós-baixas e contagem por status.
    """
    cdas = CDA.query.all()
    
    total_original = 0.0
    total_baixado = 0.0
    
    # Dicionários de contadores e valores
    status_counts = {status.value: 0 for status in CDAStatus}
    status_original_values = {status.value: 0.0 for status in CDAStatus}
    status_saldo_values = {status.value: 0.0 for status in CDAStatus}

    for cda in cdas:
        val_orig = float(cda.valor_original)
        total_original += val_orig
        
        # Calcula as baixas desta CDA
        val_baixado = sum(float(b.valor) for b in cda.baixas)
        total_baixado += val_baixado
        
        saldo = max(0.0, val_orig - val_baixado)
        
        status_value = cda.status.value
        status_counts[status_value] += 1
        status_original_values[status_value] += val_orig
        status_saldo_values[status_value] += saldo

    total_saldo = max(0.0, total_original - total_baixado)

    # Calculate CDAs in risk of prescription
    today = date.today()
    date_54 = months_ago(today, 54)
    date_60 = months_ago(today, 60)
    
    base_date_expr = case(
        (CDA.dt_protesto.isnot(None) & CDA.dt_parcelamento.isnot(None), 
         case((CDA.dt_protesto < CDA.dt_parcelamento, CDA.dt_protesto), else_=CDA.dt_parcelamento)),
        (CDA.dt_protesto.isnot(None), CDA.dt_protesto),
        (CDA.dt_parcelamento.isnot(None), CDA.dt_parcelamento),
        else_=cast(Devedor.created_at, Date)
    )
    
    risco_count = db.session.query(CDA).join(Devedor).filter(
        CDA.status.in_([CDAStatus.PARA_PROTESTO, CDAStatus.PROTESTADA, CDAStatus.PARCELADA]),
        base_date_expr > date_60,
        base_date_expr <= date_54
    ).count()

    # Formata resposta pronta para gráficos Recharts
    status_distribution = []
    for status in CDAStatus:
        status_distribution.append({
            "status": status.value,
            "count": status_counts[status.value],
            "original_value": status_original_values[status.value],
            "saldo_value": status_saldo_values[status.value]
        })

    return jsonify({
        "totals": {
            "original": total_original,
            "baixado": total_baixado,
            "saldo": total_saldo,
            "devedores_count": Devedor.query.count(),
            "cdas_count": len(cdas),
            "risco_prescricao_count": risco_count
        },
        "distribution": status_distribution
    }), 200
