import os
from datetime import timedelta
from dotenv import load_dotenv

# Carrega arquivo .env local caso exista
load_dotenv()

class Config:
    SECRET_KEY = os.environ['SECRET_KEY']
    
    # URL do banco de dados (força o uso do PostgreSQL)
    _db_url = os.environ['DATABASE_URL']
        
    if 'postgresql+psycopg://' in _db_url:
        _db_url = _db_url.replace('postgresql+psycopg://', 'postgresql+psycopg2://', 1)
    elif _db_url.startswith('postgres://'):
        _db_url = _db_url.replace('postgres://', 'postgresql+psycopg2://', 1)
    elif _db_url.startswith('postgresql://') and not _db_url.startswith('postgresql+psycopg2://'):
        _db_url = _db_url.replace('postgresql://', 'postgresql+psycopg2://', 1)
        
    if 'sqlite' in _db_url or not _db_url.startswith('postgresql'):
        raise ValueError("DATABASE_URL inválida. O sistema Divativa exige exclusivamente banco de dados PostgreSQL.")
        
    SQLALCHEMY_DATABASE_URI = _db_url
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "connect_args": {
            "client_encoding": "utf8"
        }
    }
    
    JWT_SECRET_KEY = os.environ['JWT_SECRET_KEY']
    # Ajuste de tempo de expiração para resolver bug de logout involuntário (Padrão: 12 horas)
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=int(os.environ.get('JWT_ACCESS_TOKEN_EXPIRES_MINUTES', 720)))
    
    # Configurações de SMTP para recuperação de senha
    SMTP_SERVER = os.environ.get('SMTP_SERVER', 'smtp.gmail.com')
    SMTP_PORT = int(os.environ.get('SMTP_PORT', 587))
    SMTP_USER = os.environ.get('SMTP_USER', '')
    SMTP_PASSWORD = os.environ.get('SMTP_PASSWORD', '')
    SMTP_FROM = os.environ.get('SMTP_FROM', 'no-reply@divativa.gov.br')
