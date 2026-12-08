from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import User
from extensions import db
from services.audit import log_action, compute_diff

users_bp = Blueprint('users', __name__)

def check_admin():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or user.role != 'admin' or not user.is_approved:
        return False
    return True

@users_bp.route('', methods=['GET'])
@jwt_required()
def list_users():
    if not check_admin():
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores."}), 403
    users = User.query.order_by(User.created_at.desc()).all()
    return jsonify([u.to_dict() for u in users]), 200

@users_bp.route('/<int:user_id>', methods=['PUT'])
@jwt_required()
def update_user(user_id):
    if not check_admin():
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores."}), 403
    
    user = User.query.get_or_404(user_id)
    old_val = user.to_dict()
    current_admin_id = int(get_jwt_identity())
    if user.id == current_admin_id:
        return jsonify({"msg": "Não é possível alterar seu próprio perfil ou status de aprovação."}), 400

    data = request.get_json() or {}
    role = data.get('role')
    is_approved = data.get('is_approved')

    desc_changes = []
    if role is not None:
        if role not in ['admin', 'divida_ativa', 'viewer']:
            return jsonify({"msg": "Perfil inválido."}), 400
        if user.role != role:
            desc_changes.append(f"perfil alterado de '{user.role}' para '{role}'")
            user.role = role
    
    if is_approved is not None:
        if user.is_approved != is_approved:
            status_str = "aprovado" if is_approved else "inativo"
            desc_changes.append(f"status alterado para '{status_str}'")
            user.is_approved = is_approved

    if desc_changes:
        try:
            db.session.commit()
            new_val = user.to_dict()
            diff = compute_diff(old_val, new_val)
            log_action("Alterar Usuário", f"Usuário {user.email} atualizado: {', '.join(desc_changes)}", diff_payload=diff)
            return jsonify(user.to_dict()), 200
        except Exception as e:
            db.session.rollback()
            return jsonify({"msg": f"Erro ao atualizar usuário: {str(e)}"}), 500
    
    return jsonify(user.to_dict()), 200

@users_bp.route('/<int:user_id>', methods=['DELETE'])
@jwt_required()
def delete_user(user_id):
    if not check_admin():
        return jsonify({"msg": "Acesso não autorizado. Apenas administradores."}), 403
    
    user = User.query.get_or_404(user_id)
    current_admin_id = int(get_jwt_identity())
    if user.id == current_admin_id:
        return jsonify({"msg": "Não é possível excluir sua própria conta."}), 400

    try:
        email = user.email
        old_val = user.to_dict()
        db.session.delete(user)
        db.session.commit()
        diff = compute_diff(old_val, {})
        log_action("Excluir Usuário", f"Usuário {email} excluído do sistema.", diff_payload=diff)
        return jsonify({"msg": "Usuário excluído com sucesso."}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro ao excluir usuário: {str(e)}"}), 500
