from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import User, AuditLog

audit_logs_bp = Blueprint('audit_logs', __name__)

def check_audit_access():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or not user.is_approved:
        return False
    if user.role not in ['admin', 'divida_ativa']:
        return False
    return True

@audit_logs_bp.route('', methods=['GET'])
@jwt_required()
def list_audit_logs():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or not user.is_approved:
        return jsonify({"msg": "Acesso não autorizado."}), 403
    if user.role not in ['admin', 'divida_ativa']:
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores e operadores de Dívida Ativa."}), 403

    query = AuditLog.query
    if user.role == 'divida_ativa':
        # Usuários do grupo dividaativa devem ver apenas cadastros (adicionar, alterar, excluir e baixas)
        allowed_actions = ['Criar Devedor', 'Atualizar Devedor', 'Excluir Devedor', 'Registrar Baixa CDA']
        query = query.filter(AuditLog.action.in_(allowed_actions))

    logs = query.order_by(AuditLog.timestamp.desc()).limit(500).all()
    return jsonify([l.to_dict() for l in logs]), 200
