import os
import logging
from datetime import datetime
from flask import Flask
from apscheduler.schedulers.background import BackgroundScheduler
from extensions import db
from models import Config, IPCAAtualizacao, CDA, CDAStatus
from services.ibge_service import get_accumulated_ipca_detailed

logger = logging.getLogger(__name__)

def sync_ipca_job(app: Flask):
    """
    Job que roda em background com app_context para:
    1. Buscar IPCA da API do IBGE
    2. Atualizar tabela de configs
    3. Registrar log de atualizações
    """
    with app.app_context():
        logger.info("Iniciando atualização agendada do IPCA...")
        try:
            res = get_accumulated_ipca_detailed()
            if not res or res["valor"] is None:
                logger.warning("Falha ao sincronizar IPCA via scheduler. Sem dados de retorno.")
                return False

            ipca = res["valor"]
            periodo = res["periodo"]
            agora = datetime.utcnow()

            # Salva no banco de dados
            Config.set_value("ipca_ultimo", str(ipca))
            Config.set_value("ipca_periodo", periodo)
            Config.set_value("ipca_atualizado_em", agora.isoformat())

            # Conta as CDAs ativas (Para Protesto, Protestada, Ajuizada, Parcelada)
            cdas_ativas = CDA.query.filter(
                CDA.status.in_([
                    CDAStatus.PARA_PROTESTO,
                    CDAStatus.PROTESTADA,
                    CDAStatus.AJUIZADA,
                    CDAStatus.PARCELADA
                ])
            ).count()

            # Salva o log de sincronização
            log_item = IPCAAtualizacao(
                ipca=ipca,
                periodo_ref=periodo,
                calculado_em=agora,
                cdas_atualizadas=cdas_ativas
            )
            db.session.add(log_item)
            db.session.commit()

            logger.info(f"IPCA atualizado automaticamente: {ipca}% ({periodo}). CDAs ativas afetadas: {cdas_ativas}")
            return True
        except Exception as e:
            db.session.rollback()
            logger.error(f"Erro na execução da atualização do IPCA: {str(e)}")
            return False

def init_scheduler(app: Flask):
    """Inicializa e registra o agendador de tarefas em segundo plano."""
    # Evita inicialização duplicada com debug reloader do Werkzeug
    if app.debug and os.environ.get('WERKZEUG_RUN_MAIN') != 'true':
        logger.info("Scheduler não iniciado no processo secundário do debug reloader.")
        return None

    scheduler = BackgroundScheduler(timezone="America/Sao_Paulo")

    # Adiciona job mensal: Todo dia 1º do mês às 08:00
    scheduler.add_job(
        sync_ipca_job,
        trigger="cron",
        day=1,
        hour=8,
        minute=0,
        args=[app],
        id="sync_ipca_mensal",
        replace_existing=True
    )

    scheduler.start()
    logger.info("Scheduler de IPCA iniciado (agendado todo dia 1º às 08:00).")

    # Verifica cache e popula na primeira inicialização se estiver vazio
    with app.app_context():
        try:
            ultimo = Config.get_value("ipca_ultimo")
            if not ultimo or float(ultimo) == 0.0:
                logger.info("IPCA não encontrado no cache local. Iniciando sincronização inicial...")
                sync_ipca_job(app)
        except Exception as e:
            logger.error(f"Erro ao verificar ou preencher o cache do IPCA no startup: {str(e)}")

    return scheduler
