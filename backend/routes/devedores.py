from flask import Blueprint, request, jsonify
from extensions import db
from models import Devedor, CDA, Baixa, LogHistorico, CDAStatus, TipoBaixa, User
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, date
from services.audit import log_action, compute_diff, devedor_to_dict_full
from sqlalchemy import case, cast, Date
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

devedores_bp = Blueprint('devedores', __name__)

def check_write_access():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or not user.is_approved:
        return False
    if user.role not in ['admin', 'divida_ativa']:
        return False
    return True

@devedores_bp.route('', methods=['GET'])
@jwt_required()
def list_devedores():
    # Parâmetros de paginação e filtros
    q = request.args.get('q', '').strip().lower()
    status_filter = request.args.get('status', '').strip()
    dt_inicio = request.args.get('dt_inicio', '').strip()
    dt_fim = request.args.get('dt_fim', '').strip()
    
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 25, type=int)
    risco_prescricao = request.args.get('risco_prescricao', '').strip().lower() == 'true'

    query = Devedor.query

    # Filtro por busca geral (nome, código, cpf_cnpj) ou número da CDA
    if q:
        query = query.filter(
            (Devedor.nome_razao.ilike(f'%{q}%')) |
            (Devedor.codigo.ilike(f'%{q}%')) |
            (Devedor.cpf_cnpj.ilike(f'%{q}%')) |
            (Devedor.cdas.any(CDA.numero.ilike(f'%{q}%')))
        )

    # Filtro por Status de CDA
    if status_filter or risco_prescricao:
        # Se for '4r4p', filtra por Remissão ou Prescrição
        if status_filter == '4r4p':
            query = query.filter(Devedor.cdas.any(CDA.status.in_([CDAStatus.REMISSÃO, CDAStatus.PRESCRIÇÃO])))
        elif status_filter == 'risco' or risco_prescricao:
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
            
            query = query.filter(Devedor.cdas.any(
                CDA.status.in_([CDAStatus.PARA_PROTESTO, CDAStatus.PROTESTADA, CDAStatus.PARCELADA]) &
                (base_date_expr > date_60) &
                (base_date_expr <= date_54)
            ))
        else:
            # Mapeamento do frontend para o Enum do backend
            status_map = {
                '0': CDAStatus.PARA_PROTESTO,
                '1': CDAStatus.PROTESTADA,
                '2': CDAStatus.AJUIZADA,
                '3': CDAStatus.PARCELADA,
                '4q': CDAStatus.QUITADA,
                '4r': CDAStatus.REMISSÃO,
                '4p': CDAStatus.PRESCRIÇÃO
            }
            enum_val = status_map.get(status_filter)
            if not enum_val:
                try:
                    enum_val = CDAStatus(status_filter)
                except ValueError:
                    pass
            
            if enum_val:
                query = query.filter(Devedor.cdas.any(CDA.status == enum_val))

    # Filtro por intervalo de datas das CDAs
    # Verifica se qualquer data (protesto, ajuizamento, parcelamento, arquivamento) está no intervalo
    if dt_inicio or dt_fim:
        date_filters = []
        if dt_inicio:
            d_init = datetime.strptime(dt_inicio, '%Y-%m-%d').date()
        else:
            d_init = None
        if dt_fim:
            d_end = datetime.strptime(dt_fim, '%Y-%m-%d').date()
        else:
            d_end = None

        cda_subquery = db.session.query(CDA.devedor_id)
        if d_init:
            cda_subquery = cda_subquery.filter(
                (CDA.dt_protesto >= d_init) |
                (CDA.dt_ajuizamento >= d_init) |
                (CDA.dt_parcelamento >= d_init) |
                (CDA.dt_arquivamento >= d_init)
            )
        if d_end:
            cda_subquery = cda_subquery.filter(
                (CDA.dt_protesto <= d_end) |
                (CDA.dt_ajuizamento <= d_end) |
                (CDA.dt_parcelamento <= d_end) |
                (CDA.dt_arquivamento <= d_end)
            )
        query = query.filter(Devedor.id.in_(cda_subquery))

    # Paginação
    pagination = query.order_by(Devedor.nome_razao.asc()).paginate(page=page, per_page=per_page, error_out=False)
    devedores = pagination.items

    return jsonify({
        "items": [d.to_dict() for d in devedores],
        "total": pagination.total,
        "page": pagination.page,
        "pages": pagination.pages,
        "per_page": pagination.per_page
    }), 200


@devedores_bp.route('/<int:id>', methods=['GET'])
@jwt_required()
def get_devedor(id):
    devedor = Devedor.query.get_or_404(id)
    return jsonify(devedor.to_dict()), 200


@devedores_bp.route('', methods=['POST'])
@jwt_required()
def create_devedor():
    if not check_write_access():
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores e operadores de Dívida Ativa."}), 403
    user_id = int(get_jwt_identity())
    data = request.get_json() or {}
    codigo = data.get('codigo')
    cpf_cnpj = data.get('cpf_cnpj')
    nome_razao = data.get('nome_razao')
    observacoes = data.get('observacoes')
    cdas_data = data.get('cdas', [])

    if not codigo or not cpf_cnpj or not nome_razao:
        return jsonify({"msg": "Código, CPF/CNPJ e Nome são obrigatórios."}), 400

    # Verifica se já existe o código
    if Devedor.query.filter_by(codigo=codigo).first():
        return jsonify({"msg": "Código de devedor já cadastrado."}), 400

    devedor = Devedor(
        codigo=codigo,
        cpf_cnpj=cpf_cnpj,
        nome_razao=nome_razao,
        observacoes=observacoes
    )

    try:
        db.session.add(devedor)
        db.session.flush() # Gera o devedor.id sem fechar a transação

        # Adiciona CDAs
        for cda_item in cdas_data:
            numero = cda_item.get('numero')
            valor_original = cda_item.get('valor_original')
            status_str = cda_item.get('status', 'Para Protesto')

            if not numero or valor_original is None:
                db.session.rollback()
                return jsonify({"msg": "Número e valor original da CDA são obrigatórios."}), 400

            # Valida status do Enum
            try:
                status_enum = CDAStatus(status_str)
            except ValueError:
                status_enum = CDAStatus.PARA_PROTESTO

            # Converte datas
            dt_protesto = datetime.strptime(cda_item.get('dt_protesto'), '%Y-%m-%d').date() if cda_item.get('dt_protesto') else None
            dt_ajuizamento = datetime.strptime(cda_item.get('dt_ajuizamento'), '%Y-%m-%d').date() if cda_item.get('dt_ajuizamento') else None
            dt_parcelamento = datetime.strptime(cda_item.get('dt_parcelamento'), '%Y-%m-%d').date() if cda_item.get('dt_parcelamento') else None
            dt_arquivamento = datetime.strptime(cda_item.get('dt_arquivamento'), '%Y-%m-%d').date() if cda_item.get('dt_arquivamento') else None

            cda = CDA(
                devedor_id=devedor.id,
                numero=numero,
                valor_original=valor_original,
                status=status_enum,
                dt_protesto=dt_protesto,
                dt_ajuizamento=dt_ajuizamento,
                dt_parcelamento=dt_parcelamento,
                dt_arquivamento=dt_arquivamento
            )
            db.session.add(cda)
            db.session.flush()

            # Cria log inicial da CDA
            log = LogHistorico(
                cda_id=cda.id,
                user_id=user_id,
                status_anterior=None,
                status_novo=status_enum.value,
                observacao=cda_item.get('observacao_inicial', 'Cadastro inicial')
            )
            db.session.add(log)

            # Adiciona baixas se houver
            for baixa_item in cda_item.get('baixas', []):
                tipo_str = baixa_item.get('tipo', 'Quitação')
                try:
                    tipo_enum = TipoBaixa(tipo_str)
                except ValueError:
                    tipo_enum = TipoBaixa.QUITACAO
                
                b_date = datetime.strptime(baixa_item.get('data_baixa'), '%Y-%m-%d').date() if baixa_item.get('data_baixa') else datetime.utcnow().date()

                baixa = Baixa(
                    cda_id=cda.id,
                    tipo=tipo_enum,
                    valor=baixa_item.get('valor', 0),
                    data_baixa=b_date,
                    observacoes=baixa_item.get('observacoes')
                )
                db.session.add(baixa)

        db.session.flush()
        for cda in devedor.cdas:
            soma_baixas = sum(b.valor for b in cda.baixas)
            saldo = cda.valor_original - soma_baixas
            if saldo <= 0:
                last_baixa = cda.baixas[-1] if cda.baixas else None
                new_status = CDAStatus.QUITADA
                if last_baixa:
                    if last_baixa.tipo == TipoBaixa.REMISSAO:
                        new_status = CDAStatus.REMISSÃO
                    elif last_baixa.tipo == TipoBaixa.PRESCRICAO:
                        new_status = CDAStatus.PRESCRIÇÃO
                
                if cda.status != new_status:
                    log = LogHistorico(
                        cda_id=cda.id,
                        user_id=user_id,
                        status_anterior=cda.status.value,
                        status_novo=new_status.value,
                        observacao="Quitação automática devido ao saldo devedor zerado"
                    )
                    db.session.add(log)
                    cda.status = new_status

        db.session.commit()
        new_val = devedor_to_dict_full(devedor)
        diff = compute_diff({}, new_val)
        log_action("Criar Devedor", f"Devedor {devedor.nome_razao} (Código: {devedor.codigo}) criado com {len(cdas_data)} CDAs.", diff_payload=diff)
        return jsonify(devedor.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro ao criar devedor: {str(e)}"}), 500


@devedores_bp.route('/<int:id>', methods=['PUT'])
@jwt_required()
def update_devedor(id):
    if not check_write_access():
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores e operadores de Dívida Ativa."}), 403
    user_id = int(get_jwt_identity())
    devedor = Devedor.query.get_or_404(id)
    
    # Capture old state for diffing
    old_val = devedor_to_dict_full(devedor)
    
    data = request.get_json() or {}

    codigo = data.get('codigo')
    cpf_cnpj = data.get('cpf_cnpj')
    nome_razao = data.get('nome_razao')
    observacoes = data.get('observacoes')
    cdas_data = data.get('cdas', [])

    if not codigo or not cpf_cnpj or not nome_razao:
        return jsonify({"msg": "Código, CPF/CNPJ e Nome são obrigatórios."}), 400

    # Verifica duplicidade do código em outro ID
    existing = Devedor.query.filter_by(codigo=codigo).first()
    if existing and existing.id != devedor.id:
        return jsonify({"msg": "Código de devedor já cadastrado em outro registro."}), 400

    devedor.codigo = codigo
    devedor.cpf_cnpj = cpf_cnpj
    devedor.nome_razao = nome_razao
    devedor.observacoes = observacoes
    devedor.updated_at = datetime.utcnow()

    try:
        # Sincronização das CDAs
        input_cda_ids = []
        for cda_item in cdas_data:
            cda_id = cda_item.get('id')
            numero = cda_item.get('numero')
            valor_original = cda_item.get('valor_original')
            status_str = cda_item.get('status')
            
            # Converte status
            try:
                status_enum = CDAStatus(status_str)
            except ValueError:
                status_enum = CDAStatus.PARA_PROTESTO

            # Converte datas
            dt_protesto = datetime.strptime(cda_item.get('dt_protesto'), '%Y-%m-%d').date() if cda_item.get('dt_protesto') else None
            dt_ajuizamento = datetime.strptime(cda_item.get('dt_ajuizamento'), '%Y-%m-%d').date() if cda_item.get('dt_ajuizamento') else None
            dt_parcelamento = datetime.strptime(cda_item.get('dt_parcelamento'), '%Y-%m-%d').date() if cda_item.get('dt_parcelamento') else None
            dt_arquivamento = datetime.strptime(cda_item.get('dt_arquivamento'), '%Y-%m-%d').date() if cda_item.get('dt_arquivamento') else None

            if cda_id:
                # CDA existente - Atualiza
                cda = CDA.query.filter_by(id=cda_id, devedor_id=devedor.id).first()
                if cda:
                    input_cda_ids.append(cda.id)
                    
                    # Detecta e loga mudança de status
                    if cda.status != status_enum:
                        log = LogHistorico(
                            cda_id=cda.id,
                            user_id=user_id,
                            status_anterior=cda.status.value,
                            status_novo=status_enum.value,
                            observacao="Alteração de status"
                        )
                        db.session.add(log)
                    
                    cda.numero = numero
                    cda.valor_original = valor_original
                    cda.status = status_enum
                    cda.dt_protesto = dt_protesto
                    cda.dt_ajuizamento = dt_ajuizamento
                    cda.dt_parcelamento = dt_parcelamento
                    cda.dt_arquivamento = dt_arquivamento
                else:
                    return jsonify({"msg": f"CDA com id {cda_id} não pertence a este devedor."}), 400
            else:
                # Nova CDA - Insere
                new_cda = CDA(
                    devedor_id=devedor.id,
                    numero=numero,
                    valor_original=valor_original,
                    status=status_enum,
                    dt_protesto=dt_protesto,
                    dt_ajuizamento=dt_ajuizamento,
                    dt_parcelamento=dt_parcelamento,
                    dt_arquivamento=dt_arquivamento
                )
                db.session.add(new_cda)
                db.session.flush()
                input_cda_ids.append(new_cda.id)

                # Log de criação
                log = LogHistorico(
                    cda_id=new_cda.id,
                    user_id=user_id,
                    status_anterior=None,
                    status_novo=status_enum.value,
                    observacao="Cadastro inicial"
                )
                db.session.add(log)
                cda = new_cda

            # Sincroniza Baixas para esta CDA
            input_baixa_ids = []
            for baixa_item in cda_item.get('baixas', []):
                baixa_id = baixa_item.get('id')
                tipo_str = baixa_item.get('tipo')
                valor = baixa_item.get('valor', 0)
                data_baixa = datetime.strptime(baixa_item.get('data_baixa'), '%Y-%m-%d').date() if baixa_item.get('data_baixa') else datetime.utcnow().date()
                obs = baixa_item.get('observacoes')

                try:
                    tipo_enum = TipoBaixa(tipo_str)
                except ValueError:
                    tipo_enum = TipoBaixa.QUITACAO

                if baixa_id:
                    baixa = Baixa.query.filter_by(id=baixa_id, cda_id=cda.id).first()
                    if baixa:
                        baixa.tipo = tipo_enum
                        baixa.valor = valor
                        baixa.data_baixa = data_baixa
                        baixa.observacoes = obs
                        input_baixa_ids.append(baixa.id)
                else:
                    new_baixa = Baixa(
                        cda_id=cda.id,
                        tipo=tipo_enum,
                        valor=valor,
                        data_baixa=data_baixa,
                        observacoes=obs
                    )
                    db.session.add(new_baixa)
                    db.session.flush()
                    input_baixa_ids.append(new_baixa.id)

            # Remove baixas órfãs para a CDA
            for existing_baixa in cda.baixas:
                if existing_baixa.id not in input_baixa_ids:
                    db.session.delete(existing_baixa)

        # Remove CDAs órfãs para o devedor
        for existing_cda in devedor.cdas:
            if existing_cda.id not in input_cda_ids:
                db.session.delete(existing_cda)

        db.session.flush()

        # Recalculate status for all remaining CDAs
        for cda in devedor.cdas:
            if cda in db.session.deleted:
                continue

            active_baixas = [b for b in cda.baixas if b not in db.session.deleted]
            soma_baixas = sum(b.valor for b in active_baixas)
            saldo = cda.valor_original - soma_baixas

            if saldo <= 0:
                last_baixa = active_baixas[-1] if active_baixas else None
                new_status = CDAStatus.QUITADA
                if last_baixa:
                    if last_baixa.tipo == TipoBaixa.REMISSAO:
                        new_status = CDAStatus.REMISSÃO
                    elif last_baixa.tipo == TipoBaixa.PRESCRICAO:
                        new_status = CDAStatus.PRESCRIÇÃO
                
                if cda.status != new_status:
                    log = LogHistorico(
                        cda_id=cda.id,
                        user_id=user_id,
                        status_anterior=cda.status.value,
                        status_novo=new_status.value,
                        observacao="Quitação automática devido ao saldo devedor zerado"
                    )
                    db.session.add(log)
                    cda.status = new_status
            else:
                if cda.status in [CDAStatus.QUITADA, CDAStatus.REMISSÃO, CDAStatus.PRESCRIÇÃO]:
                    new_status = CDAStatus.PARA_PROTESTO
                    log = LogHistorico(
                        cda_id=cda.id,
                        user_id=user_id,
                        status_anterior=cda.status.value,
                        status_novo=new_status.value,
                        observacao="Reversão automática de status devido a saldo em aberto restabelecido"
                    )
                    db.session.add(log)
                    cda.status = new_status

        db.session.commit()
        new_val = devedor_to_dict_full(devedor)
        diff = compute_diff(old_val, new_val)
        log_action("Atualizar Devedor", f"Devedor {devedor.nome_razao} (Código: {devedor.codigo}) atualizado.", diff_payload=diff)
        return jsonify(devedor.to_dict()), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro ao atualizar devedor: {str(e)}"}), 500


@devedores_bp.route('/<int:id>', methods=['DELETE'])
@jwt_required()
def delete_devedor(id):
    if not check_write_access():
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores e operadores de Dívida Ativa."}), 403
    devedor = Devedor.query.get_or_404(id)
    try:
        nome_razao = devedor.nome_razao
        codigo = devedor.codigo
        
        # Capture old state for diffing
        old_val = devedor_to_dict_full(devedor)
        
        # O cascade='all, delete-orphan' garante remoção das CDAs e Baixas automaticamente.
        db.session.delete(devedor)
        db.session.commit()
        
        diff = compute_diff(old_val, {})
        log_action("Excluir Devedor", f"Devedor {nome_razao} (Código: {codigo}) e todos os registros associados excluídos.", diff_payload=diff)
        return jsonify({"msg": "Devedor e todos os registros associados removidos com sucesso."}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro ao deletar devedor: {str(e)}"}), 500
