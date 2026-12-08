import os
import sys
from sqlalchemy import create_engine, MetaData, text
from app import create_app
from extensions import db

def run_migration():
    # 1. Inicializa o Flask App Context para carregar os modelos e obter a engine do Postgres
    app = create_app()
    with app.app_context():
        pg_engine = db.engine
        pg_url = str(pg_engine.url)
        print(f"Conectado ao banco de dados de destino (PostgreSQL): {pg_url}")
        
        # Garante que as tabelas existem no PostgreSQL
        print("Criando tabelas no PostgreSQL se necessário...")
        db.create_all()
        
        # 2. Localiza e conecta ao banco SQLite legado
        sqlite_path = os.path.join(app.instance_path, 'divativa.db')
        if not os.path.exists(sqlite_path):
            # Fallback caso executado em um ambiente de diretórios alternativo
            parent_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), 'instance'))
            sqlite_path = os.path.join(parent_dir, 'divativa.db')
            
        if not os.path.exists(sqlite_path):
            print(f"Erro: Arquivo do banco de dados SQLite não encontrado em: {sqlite_path}")
            sys.exit(1)
            
        print(f"Conectado ao banco de dados de origem (SQLite): {sqlite_path}")
        sqlite_engine = create_engine(f"sqlite:///{sqlite_path}")
        
        # 3. Reflete o esquema do SQLite para ler as tabelas dinamicamente
        sqlite_meta = MetaData()
        sqlite_meta.reflect(bind=sqlite_engine)
        
        # Ordem lógica de inserção para respeitar chaves estrangeiras
        tables_in_order = [
            'users',
            'devedores',
            'cdas',
            'baixas',
            'logs_historico',
            'audit_logs',
            'configs',
            'ipca_atualizacoes'
        ]
        
        # 4. Limpa dados anteriores no PostgreSQL em ordem reversa
        print("Limpando dados anteriores no PostgreSQL...")
        for table_name in reversed(tables_in_order):
            if table_name in db.metadata.tables:
                db.session.execute(text(f"DELETE FROM {table_name}"))
        db.session.commit()
        print("Limpeza concluída com sucesso.")
        
        # 5. Copia dados tabela por tabela
        print("Copiando registros do SQLite para o PostgreSQL...")
        for table_name in tables_in_order:
            if table_name not in sqlite_meta.tables:
                print(f"Aviso: Tabela '{table_name}' não existe no banco SQLite. Pulando...")
                continue
                
            sqlite_table = sqlite_meta.tables[table_name]
            pg_table = db.metadata.tables[table_name]
            
            # Lê todos os registros do SQLite
            with sqlite_engine.connect() as sqlite_conn:
                rows = sqlite_conn.execute(sqlite_table.select()).fetchall()
                
            if not rows:
                print(f"Tabela '{table_name}': Nenhum registro para migrar.")
                continue
                
            print(f"Tabela '{table_name}': Migrando {len(rows)} registros...")
            
            # Prepara os dados para inserção em lote
            insert_data = []
            for row in rows:
                row_dict = dict(row._mapping) if hasattr(row, '_mapping') else dict(row)
                insert_data.append(row_dict)
                
            # Executa inserção no PostgreSQL
            db.session.execute(pg_table.insert(), insert_data)
            db.session.commit()
            print(f"Tabela '{table_name}': Migração concluída.")
            
        # 6. Atualiza sequências no PostgreSQL para evitar erros de ID duplicado em futuros inserts
        print("Atualizando sequências autoincrementais no PostgreSQL...")
        for table_name in tables_in_order:
            pg_table = db.metadata.tables.get(table_name)
            if pg_table is not None and 'id' in pg_table.columns:
                # Obtém o ID máximo atual inserido na tabela
                res = db.session.execute(text(f"SELECT MAX(id) FROM {table_name}")).scalar()
                if res is not None:
                    # Atualiza a sequência associada à coluna id da tabela
                    seq_query = text(f"SELECT setval(pg_get_serial_sequence('{table_name}', 'id'), {res})")
                    db.session.execute(seq_query)
                    print(f"Sequência para tabela '{table_name}' atualizada com valor máximo: {res}")
        
        db.session.commit()
        print("=== MIGRAÇÃO CONCLUÍDA COM SUCESSO! ===")

if __name__ == '__main__':
    run_migration()
