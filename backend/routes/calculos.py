from flask import Blueprint, request, jsonify
from extensions import db
from models import Devedor, CDA, CDAStatus, Config, IPCAAtualizacao, User
from flask_jwt_extended import jwt_required, get_jwt_identity
from services.ibge_service import get_accumulated_ipca, get_accumulated_ipca_detailed
from datetime import datetime, date
from services.audit import log_action, compute_diff
from decimal import Decimal, ROUND_HALF_UP

calculos_bp = Blueprint('calculos', __name__)

def check_write_permission():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or user.role not in ['admin', 'divida_ativa'] or not user.is_approved:
        return False
    return True

def round_money(val):
    if not isinstance(val, Decimal):
        val = Decimal(str(val))
    return val.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

def run_debt_calculation(prin, dt_venc, ipca_val, ajuiz):
    """
    Executa a fórmula matemática exata de atualização do débito usando precisão Decimal:
    1. Correção Monetária: principal * (ipca / 100)
    2. Principal Corrigido: principal + correção
    3. Multa de Mora: 0.33% ao dia, máx 20%, sobre o principal corrigido
    4. Juros de Mora: 1% ao mês ou fração sobre o principal corrigido
    5. Honorários Advocatícios: 10% do subtotal se o processo estiver ajuizado
    """
    d_prin = Decimal(str(prin))
    d_ipca = Decimal(str(ipca_val))

    hoje = date.today()
    if isinstance(dt_venc, str):
        venc = datetime.strptime(dt_venc, '%Y-%m-%d').date()
    else:
        venc = dt_venc

    if venc > hoje:
        dias = 0
        meses = 0
    else:
        dias = (hoje - venc).days
        meses = (hoje.year - venc.year) * 12 + (hoje.month - venc.month)
        if hoje.day > venc.day or meses == 0:
            meses += 1
        if meses < 0:
            meses = 0

    f_cor = d_ipca / Decimal('100.0')
    vl_cor = round_money(d_prin * f_cor)
    vl_crig = round_money(d_prin + vl_cor)

    p_mul_raw = Decimal(str(dias)) * Decimal('0.0033')
    p_mul = min(p_mul_raw, Decimal('0.20'))
    vl_mul = round_money(vl_crig * p_mul)

    vl_jur = round_money(vl_crig * Decimal('0.01') * Decimal(str(meses)))
    subtotal = round_money(vl_crig + vl_mul + vl_jur)

    if ajuiz:
        vl_hon = round_money(subtotal * Decimal('0.10'))
    else:
        vl_hon = Decimal('0.00')

    total = round_money(subtotal + vl_hon)

    return {
        "prin": float(d_prin),
        "ipca_percent": float(d_ipca),
        "fCor": float(f_cor),
        "vlCor": float(vl_cor),
        "vlCrig": float(vl_crig),
        "dias": dias,
        "meses": meses,
        "pMul": float(p_mul),
        "vlMul": float(vl_mul),
        "vlJur": float(vl_jur),
        "sub": float(subtotal),
        "ajuiz": ajuiz,
        "vlHon": float(vl_hon),
        "total": float(total)
    }


@calculos_bp.route('/ipca-atual', methods=['GET'])
def get_ipca_atual():
    """Retorna o IPCA cached no banco local ou busca do IBGE se estiver zerado."""
    ipca_val = Config.get_value("ipca_ultimo")
    periodo = Config.get_value("ipca_periodo", "")
    atualizado_em = Config.get_value("ipca_atualizado_em", "")

    if ipca_val is not None:
        return jsonify({
            "ipca": float(ipca_val),
            "periodo": periodo,
            "atualizado_em": atualizado_em
        }), 200

    # Fallback caso o banco esteja sem cache inicial
    val = get_accumulated_ipca()
    if val is not None:
        Config.set_value("ipca_ultimo", str(val))
        Config.set_value("ipca_periodo", "Indeterminado")
        Config.set_value("ipca_atualizado_em", datetime.utcnow().isoformat())
        db.session.commit()
        return jsonify({
            "ipca": val,
            "periodo": "Indeterminado",
            "atualizado_em": datetime.utcnow().isoformat()
        }), 200

    # Fallback absoluto
    return jsonify({
        "ipca": 4.83,
        "periodo": "Padrão",
        "atualizado_em": ""
    }), 200


@calculos_bp.route('/ipca-config/historico', methods=['GET'])
@jwt_required()
def ipca_config_historico():
    """Retorna a lista dos logs históricos de atualização do IPCA."""
    if not check_write_permission():
        return jsonify({"msg": "Acesso não autorizado. Apenas operadores ou administradores."}), 403

    logs = IPCAAtualizacao.query.order_by(IPCAAtualizacao.calculado_em.desc()).limit(24).all()
    return jsonify([log.to_dict() for log in logs]), 200


@calculos_bp.route('/ipca-config/atualizar', methods=['POST'])
@jwt_required()
def ipca_config_atualizar():
    """Força sincronização imediata com a API do IBGE."""
    if not check_write_permission():
        return jsonify({"msg": "Acesso não autorizado."}), 403

    # Capture old state
    old_ipca = Config.get_value("ipca_ultimo")
    old_periodo = Config.get_value("ipca_periodo")
    old_val = {"ipca": float(old_ipca) if old_ipca else None, "periodo": old_periodo}

    res = get_accumulated_ipca_detailed()
    if not res or res["valor"] is None:
        return jsonify({"msg": "Não foi possível obter o IPCA do IBGE."}), 503

    ipca = res["valor"]
    periodo = res["periodo"]
    agora = datetime.utcnow()

    Config.set_value("ipca_ultimo", str(ipca))
    Config.set_value("ipca_periodo", periodo)
    Config.set_value("ipca_atualizado_em", agora.isoformat())

    # Conta CDAs em aberto
    cdas_ativas = CDA.query.filter(
        CDA.status.in_([
            CDAStatus.PARA_PROTESTO,
            CDAStatus.PROTESTADA,
            CDAStatus.AJUIZADA,
            CDAStatus.PARCELADA
        ])
    ).count()

    log_item = IPCAAtualizacao(
        ipca=ipca,
        periodo_ref=periodo,
        calculado_em=agora,
        cdas_atualizadas=cdas_ativas
    )
    db.session.add(log_item)
    db.session.commit()

    new_val = {"ipca": ipca, "periodo": periodo}
    diff = compute_diff(old_val, new_val)
    log_action("Sincronizar IPCA", f"Sincronização manual acionada. IPCA: {ipca}% ({periodo}). CDAs ativas afetadas: {cdas_ativas}", diff_payload=diff)

    return jsonify({
        "ipca": ipca,
        "periodo": periodo,
        "atualizado_em": agora.isoformat()
    }), 200


@calculos_bp.route('/ipca-config/manual', methods=['POST'])
@jwt_required()
def ipca_config_manual():
    """Permite sobreposição manual da taxa IPCA do sistema."""
    if not check_write_permission():
        return jsonify({"msg": "Acesso não autorizado."}), 403

    data = request.get_json() or {}
    ipca_manual = data.get('ipca')
    periodo = data.get('periodo', 'Manual')

    if ipca_manual is None:
        return jsonify({"msg": "Informe o valor do IPCA."}), 400

    try:
        ipca = float(ipca_manual)
    except (ValueError, TypeError):
        return jsonify({"msg": "Valor de IPCA inválido."}), 400

    # Capture old state
    old_ipca = Config.get_value("ipca_ultimo")
    old_periodo = Config.get_value("ipca_periodo")
    old_val = {"ipca": float(old_ipca) if old_ipca else None, "periodo": old_periodo}

    agora = datetime.utcnow()

    Config.set_value("ipca_ultimo", str(ipca))
    Config.set_value("ipca_periodo", periodo)
    Config.set_value("ipca_atualizado_em", agora.isoformat())

    # Conta CDAs em aberto
    cdas_ativas = CDA.query.filter(
        CDA.status.in_([
            CDAStatus.PARA_PROTESTO,
            CDAStatus.PROTESTADA,
            CDAStatus.AJUIZADA,
            CDAStatus.PARCELADA
        ])
    ).count()

    log_item = IPCAAtualizacao(
        ipca=ipca,
        periodo_ref=periodo,
        calculado_em=agora,
        cdas_atualizadas=cdas_ativas
    )
    db.session.add(log_item)
    db.session.commit()

    new_val = {"ipca": ipca, "periodo": periodo}
    diff = compute_diff(old_val, new_val)
    log_action("Alteração Manual IPCA", f"Sobreposição manual de taxa IPCA definida por operador para {ipca}% ({periodo}). CDAs ativas afetadas: {cdas_ativas}", diff_payload=diff)

    return jsonify({
        "ipca": ipca,
        "periodo": periodo,
        "atualizado_em": agora.isoformat()
    }), 200


@calculos_bp.route('/simular', methods=['POST'])
@jwt_required()
def simular_calculo():
    """Simulador livre que recebe parâmetros manuais e retorna o detalhamento."""
    data = request.get_json() or {}
    prin = data.get('valor')
    dt_venc_str = data.get('data_vencimento')
    ipca_manual = data.get('ipca')
    ajuiz = data.get('ajuizada', False)

    if not dt_venc_str:
        return jsonify({"msg": "Data de vencimento é obrigatória."}), 400
    if prin is None or float(prin) <= 0:
        return jsonify({"msg": "Valor original deve ser maior que zero."}), 400

    # Busca IPCA caso não seja fornecido
    if ipca_manual is None:
        ipca_str = Config.get_value("ipca_ultimo")
        if ipca_str is not None:
            ipca_val = float(ipca_str)
        else:
            # Fallback
            ipca_val = 4.83
    else:
        ipca_val = float(ipca_manual)

    try:
        res = run_debt_calculation(prin, dt_venc_str, ipca_val, ajuiz)
        return jsonify(res), 200
    except Exception as e:
        return jsonify({"msg": f"Erro ao calcular débito: {str(e)}"}), 500


@calculos_bp.route('/cda/<int:cda_id>', methods=['GET'])
@jwt_required()
def calcular_cda(cda_id):
    """Calcula o valor atualizado de uma CDA com base no seu saldo devedor atual."""
    cda = CDA.query.get_or_404(cda_id)
    
    # Parâmetro de IPCA opcional
    ipca_param = request.args.get('ipca')
    if ipca_param is not None:
        ipca_val = float(ipca_param)
    else:
        ipca_str = Config.get_value("ipca_ultimo")
        if ipca_str is not None:
            ipca_val = float(ipca_str)
        else:
            ipca_val = 4.83

    # Saldo devedor = original - soma(baixas)
    soma_baixas = sum(Decimal(str(b.valor)) for b in cda.baixas)
    saldo_devedor = max(Decimal('0.00'), Decimal(str(cda.valor_original)) - soma_baixas)

    if saldo_devedor <= 0:
        return jsonify({"msg": "CDA já se encontra quitada/zerada.", "cda_id": cda_id, "total": 0.0}), 200

    # Data de referência: dt_protesto ou dt_ajuizamento ou dt_parcelamento
    dt_ref = cda.dt_protesto or cda.dt_ajuizamento or cda.dt_parcelamento
    if not dt_ref:
        return jsonify({"msg": "Sem data de referência. Cadastre a data de protesto, ajuizamento ou parcelamento na CDA."}), 400

    ajuiz = (cda.status == CDAStatus.AJUIZADA)
    
    try:
        res = run_debt_calculation(saldo_devedor, dt_ref, ipca_val, ajuiz)
        res["cda_numero"] = cda.numero
        res["cda_id"] = cda.id
        return jsonify(res), 200
    except Exception as e:
        return jsonify({"msg": f"Erro ao calcular CDA: {str(e)}"}), 500


@calculos_bp.route('/devedor/<int:devedor_id>', methods=['GET'])
@jwt_required()
def calcular_devedor_cdas(devedor_id):
    """Calcula todas as CDAs ativas de um devedor retornando a soma e os detalhes individuais."""
    devedor = Devedor.query.get_or_404(devedor_id)
    
    ipca_param = request.args.get('ipca')
    if ipca_param is not None:
        ipca_val = float(ipca_param)
    else:
        ipca_str = Config.get_value("ipca_ultimo")
        if ipca_str is not None:
            ipca_val = float(ipca_str)
        else:
            ipca_val = 4.83

    detalhes = []
    total_geral = Decimal('0.00')
    total_honorarios = Decimal('0.00')

    for cda in devedor.cdas:
        soma_baixas = sum(Decimal(str(b.valor)) for b in cda.baixas)
        saldo_devedor = max(Decimal('0.00'), Decimal(str(cda.valor_original)) - soma_baixas)

        if saldo_devedor <= 0:
            detalhes.append({
                "cda_id": cda.id,
                "cda_numero": cda.numero,
                "status": cda.status.value,
                "saldo_devedor": 0.0,
                "calculado": False,
                "msg": "CDA zerada"
            })
            continue

        dt_ref = cda.dt_protesto or cda.dt_ajuizamento or cda.dt_parcelamento
        if not dt_ref:
            detalhes.append({
                "cda_id": cda.id,
                "cda_numero": cda.numero,
                "status": cda.status.value,
                "saldo_devedor": float(saldo_devedor),
                "calculado": False,
                "msg": "Sem data de referência cadastrada"
            })
            continue

        ajuiz = (cda.status == CDAStatus.AJUIZADA)
        try:
            res_calc = run_debt_calculation(saldo_devedor, dt_ref, ipca_val, ajuiz)
            res_calc["cda_id"] = cda.id
            res_calc["cda_numero"] = cda.numero
            res_calc["status"] = cda.status.value
            res_calc["calculado"] = True
            
            detalhes.append(res_calc)
            total_geral += Decimal(str(res_calc["total"]))
            total_honorarios += Decimal(str(res_calc["vlHon"]))
        except Exception as e:
            detalhes.append({
                "cda_id": cda.id,
                "cda_numero": cda.numero,
                "status": cda.status.value,
                "saldo_devedor": float(saldo_devedor),
                "calculado": False,
                "msg": f"Erro: {str(e)}"
            })

    return jsonify({
        "devedor_nome": devedor.nome_razao,
        "devedor_id": devedor.id,
        "total_geral": float(total_geral),
        "total_honorarios": float(total_honorarios),
        "detalhes": detalhes
    }), 200
