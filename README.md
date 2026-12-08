# Divativa

Sistema de gestão da Dívida Ativa municipal, desenvolvido pelo setor de TI da Prefeitura de Mafra (SC).

- Cadastro de devedores e Certidões de Dívida Ativa (CDAs), com status e baixas
- Calculadora de atualização de débitos (IPCA)
- Dashboard, exportação de dados e trilha de auditoria
- Usuários com login e recuperação de senha por e-mail

## Stack

- **Backend:** Python (Flask), SQLAlchemy, PostgreSQL (`backend/`)
- **Frontend:** React + TypeScript + Vite + Tailwind (`frontend/`)
- **Deploy:** Gunicorn + Nginx em container LXC (`deploy/`)

## Rodando

1. `backend/`: copie `.env.example` para `.env`, preencha, `pip install -r requirements.txt`, `python app.py`
2. `frontend/`: `npm install` e `npm run dev`

Deploy em produção: [`deploy/deploy_guide.md`](deploy/deploy_guide.md).

## Licença

MIT
