import os
from flask import Flask, jsonify
from config import Config
from extensions import db, migrate, jwt, cors

def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Inicializa Extensões
    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": "*"}})

    # Registro de Blueprints
    from routes.auth import auth_bp
    from routes.devedores import devedores_bp
    from routes.cdas import cdas_bp
    from routes.calculos import calculos_bp
    from routes.users import users_bp
    from routes.audit_logs import audit_logs_bp
    from routes.export import export_bp

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(devedores_bp, url_prefix='/api/devedores')
    app.register_blueprint(cdas_bp, url_prefix='/api/cdas')
    app.register_blueprint(calculos_bp, url_prefix='/api/calculos')
    app.register_blueprint(users_bp, url_prefix='/api/users')
    app.register_blueprint(audit_logs_bp, url_prefix='/api/audit-logs')
    app.register_blueprint(export_bp, url_prefix='/api/export')

    # JWT error handlers
    @jwt.unauthorized_loader
    def unauthorized_response(callback):
        return jsonify({"msg": "Token não fornecido ou inválido."}), 401

    @jwt.expired_token_loader
    def expired_token_response(jwt_header, jwt_payload):
        return jsonify({"msg": "Sessão expirada. Faça login novamente."}), 401

    @app.route('/health')
    def health():
        return jsonify({"status": "healthy", "service": "divativa-api"}), 200

    # Criação automática de tabelas e Seeding do Admin Default
    with app.app_context():
        db.create_all()
        from models import User
        admin_email = "TI@MAFRA.SC.GOV.BR"
        admin = User.query.filter_by(email=admin_email).first()
        if not admin:
            admin = User(
                name="Administrador do Sistema",
                email=admin_email,
                role="admin",
                is_approved=True
            )
            admin.set_password(os.environ["ADMIN_PASSWORD"])
            db.session.add(admin)
            try:
                db.session.commit()
                print(f"Usuário administrador padrão ({admin_email}) criado com sucesso!")
            except Exception as e:
                db.session.rollback()
                print(f"Erro ao criar administrador padrão: {str(e)}")

    # Inicializa o Scheduler em background para IPCA
    from services.scheduler_service import init_scheduler
    init_scheduler(app)

    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=5000)
