import random
import string
from flask import Blueprint, request, jsonify
from extensions import db
from models import User
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from services.email_service import send_reset_email

auth_bp = Blueprint('auth', __name__)

def generate_random_token(length=6):
    """Gera um token numérico simples de 6 dígitos para recuperação."""
    return ''.join(random.choices(string.digits, k=length))

from services.audit import log_action

@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    name = data.get('name')
    email = data.get('email')
    password = data.get('password')

    if not name or not email or not password:
        return jsonify({"msg": "Nome, e-mail e senha são obrigatórios."}), 400

    # Normaliza email para maiúsculo se for TI@MAFRA.SC.GOV.BR, ou simplesmente trata case-insensitive
    email_clean = email.strip()
    if email_clean.upper() == "TI@MAFRA.SC.GOV.BR":
        email_clean = "TI@MAFRA.SC.GOV.BR"

    # Verifica se já existe o e-mail
    if User.query.filter_by(email=email_clean).first():
        return jsonify({"msg": "E-mail já cadastrado."}), 400

    # Novo cadastro sempre inicia pendente (is_approved=False) e perfil 'viewer'
    user = User(name=name, email=email_clean, role='viewer', is_approved=False)
    user.set_password(password)

    try:
        db.session.add(user)
        db.session.commit()
        log_action("Registrar Usuário", f"Solicitação de cadastro recebida para {email_clean} (Pendente)")
        return jsonify({"msg": "Usuário registrado com sucesso! Aguarde aprovação do administrador.", "user": user.to_dict()}), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro ao criar usuário: {str(e)}"}), 500


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({"msg": "E-mail e senha são obrigatórios."}), 400

    email_clean = email.strip()
    # Para o admin default, garante case match
    if email_clean.upper() == "TI@MAFRA.SC.GOV.BR":
        email_clean = "TI@MAFRA.SC.GOV.BR"

    user = User.query.filter_by(email=email_clean).first()
    if not user or not user.check_password(password):
        return jsonify({"msg": "Credenciais inválidas."}), 401

    # Verifica se usuário foi aprovado
    if not user.is_approved:
        return jsonify({"msg": "Sua conta está inativa ou pendente de aprovação pelo Administrador."}), 403

    # Cria o token JWT contendo o ID do usuário como identidade
    access_token = create_access_token(identity=str(user.id))
    log_action("Login Usuário", f"Usuário {user.email} efetuou login com sucesso")
    return jsonify({
        "access_token": access_token,
        "user": user.to_dict()
    }), 200


@auth_bp.route('/me', methods=['GET'])
@jwt_required()
def get_current_user():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user:
        return jsonify({"msg": "Usuário não encontrado."}), 404
    # Bloqueia se foi desaprovado no meio da sessão
    if not user.is_approved:
        return jsonify({"msg": "Sua conta foi desativada pelo Administrador."}), 403
    return jsonify(user.to_dict()), 200


@auth_bp.route('/forgot-password', methods=['POST'])
def forgot_password():
    data = request.get_json() or {}
    email = data.get('email')

    if not email:
        return jsonify({"msg": "E-mail é obrigatório."}), 400

    user = User.query.filter_by(email=email).first()
    if not user:
        # Por segurança, retornamos mensagem genérica para evitar enumeração de contas,
        # mas como se trata de um sistema administrativo interno, retornamos 404 para clareza do operador.
        return jsonify({"msg": "E-mail não encontrado no sistema."}), 404

    # Gera token e salva no banco
    token = generate_random_token()
    user.reset_token = token

    try:
        db.session.commit()
        # Envia e-mail
        if send_reset_email(user.email, token):
            return jsonify({"msg": "Token de redefinição enviado com sucesso!"}), 200
        else:
            return jsonify({"msg": "Falha ao enviar e-mail de redefinição."}), 500
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro interno: {str(e)}"}), 500


@auth_bp.route('/reset-password', methods=['POST'])
def reset_password():
    data = request.get_json() or {}
    email = data.get('email')
    token = data.get('token')
    new_password = data.get('password')

    if not email or not token or not new_password:
        return jsonify({"msg": "E-mail, token e nova senha são obrigatórios."}), 400

    user = User.query.filter_by(email=email, reset_token=token).first()
    if not user:
        return jsonify({"msg": "E-mail ou token de redefinição inválido."}), 400

    # Atualiza senha
    user.set_password(new_password)
    user.reset_token = None  # Limpa o token de uso único

    try:
        db.session.commit()
        return jsonify({"msg": "Senha redefinida com sucesso!"}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": f"Erro ao salvar nova senha: {str(e)}"}), 500
