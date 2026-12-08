# Guia de Deploy Limpo (Clean Install) - Divativa no LXC Proxmox

Este guia descreve os passos cronológicos e exatos para implantar o sistema **Divativa (Dívida Ativa)** nativamente em um container LXC rodando Ubuntu ou Debian, coexistindo com o sistema legado de Licitações (que roda na porta 5000).

## 📋 Pré-requisitos & Mapeamento de Portas

* **IP Interno do Container**: `<IP_DO_CONTAINER>`
* **Porta do Sistema Legado (Licitações)**: `5000` (rotas legadas `/tv` e `/slides`)
* **Porta do Backend Divativa (Gunicorn)**: `5001`
* **Porta de Entrada (Nginx Maestro)**: `80` (direciona para o Front do Divativa, API do Divativa na 5001 e Licitações na 5000)

---

## 🛠️ PASSO A PASSO DE EXECUÇÃO NO SERVIDOR (Como root)

Execute os comandos a seguir logado como usuário `root` no container LXC.

### Passo 1: Atualizar o Sistema e Instalar Dependências
```bash
apt update && apt upgrade -y
apt install -y python3-pip python3-venv python3-dev libpq-dev postgresql postgresql-contrib nginx git curl nodejs npm
```

### Passo 2: Configurar o PostgreSQL e Criar o Banco
```bash
# Iniciar e habilitar o serviço do PostgreSQL
systemctl start postgresql
systemctl enable postgresql

# Entrar como usuário postgres (usando su pois sudo não existe no LXC), definir a senha e criar o banco "divativa"
su - postgres -c "psql -c \"ALTER USER postgres PASSWORD '<SENHA_POSTGRES>';\""
su - postgres -c "psql -c \"CREATE DATABASE divativa;\""
```

### Passo 3: Organizar Diretórios e Copiar os Arquivos
1. Crie a pasta do sistema:
   ```bash
   mkdir -p /opt/divativa
   ```
2. Transfira via FTP (FileZilla) as pastas do seu projeto de forma que fiquem exatamente nos caminhos:
   - Backend: `/opt/divativa/backend/`
   - Frontend compilado: `/opt/divativa/frontend/dist/` *(caso compile na sua máquina local antes de subir, ou compile no servidor seguindo o passo extra no final)*.

3. Ajuste as permissões das pastas para que o Nginx (`www-data`) consiga ler o frontend e o Gunicorn consiga operar o backend:
   ```bash
   chown -R www-data:www-data /opt/divativa
   chmod -R 755 /opt/divativa
   ```

### Passo 4: Configurar o Ambiente Virtual Python (Venv) e Dependências
```bash
# Navegar até a pasta do backend
cd /opt/divativa/backend

# Criar o ambiente virtual e ativar
python3 -m venv venv
source venv/bin/activate

# Instalar as dependências do requirements.txt
pip install --upgrade pip
pip install -r requirements.txt

# Desativar o venv do shell atual (o systemd usará o binário do venv diretamente)
deactivate
```

### Passo 5: Configurar as Variáveis de Ambiente (`.env`)
Certifique-se de criar ou editar o arquivo `/opt/divativa/backend/.env`. O banco de dados PostgreSQL local que criamos deve ser apontado com o driver moderno `postgresql+psycopg`:
```ini
# /opt/divativa/backend/.env
SECRET_KEY=<gere com: python -c "import secrets;print(secrets.token_hex(32))">
FLASK_APP=app.py
FLASK_DEBUG=0

# URL do PostgreSQL com a porta padrão 5432 e banco 'divativa'
DATABASE_URL=postgresql+psycopg://postgres:<SENHA_POSTGRES>@localhost:5432/divativa

JWT_ACCESS_TOKEN_EXPIRES_MINUTES=720
JWT_SECRET_KEY=<outra chave aleatória>

# Configuração de e-mail SMTP (Ajustado)
SMTP_SERVER=smtp.fecamsc.org.br
SMTP_PORT=465
SMTP_USER=system@mafra.sc.gov.br
SMTP_PASSWORD=<SENHA_SMTP>

# Senha inicial do admin padrão (TI@MAFRA.SC.GOV.BR)
ADMIN_PASSWORD=<SENHA_ADMIN>
SMTP_FROM=teste@mafra.sc.gov.br
```

Ajuste a permissão do arquivo `.env` para segurança:
```bash
chown www-data:www-data /opt/divativa/backend/.env
chmod 600 /opt/divativa/backend/.env
```

### Passo 6: Configurar os Logs do Gunicorn
O serviço do Systemd vai gerar logs em `/var/log/divativa`. Crie a pasta e dê permissão para o usuário `www-data`:
```bash
mkdir -p /var/log/divativa
chown -R www-data:www-data /var/log/divativa
chmod -R 755 /var/log/divativa
```

### Passo 7: Instalar e Ativar o Serviço Systemd (Backend Gunicorn)
Copie o arquivo de serviço criado (`divativa-backend.service`) para a pasta de serviços do Systemd:
```bash
cp /opt/divativa/deploy/divativa-backend.service /etc/systemd/system/
```
Ou crie o arquivo manualmente em `/etc/systemd/system/divativa-backend.service` com o seguinte conteúdo:
```ini
[Unit]
Description=Divativa Backend - Sistema de Dívida Ativa (Gunicorn)
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/opt/divativa/backend
EnvironmentFile=/opt/divativa/backend/.env

# Executa o Gunicorn diretamente de dentro do virtualenv na porta 5001
ExecStart=/opt/divativa/backend/venv/bin/gunicorn \
    --workers 4 \
    --bind 127.0.0.1:5001 \
    --timeout 120 \
    --access-logfile /var/log/divativa/access.log \
    --error-logfile /var/log/divativa/error.log \
    "app:create_app()"

ExecReload=/bin/kill -s HUP $MAINPID
KillMode=mixed
Restart=on-failure
RestartSec=5s

# Segurança
PrivateTmp=true
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

Ative e inicie o serviço:
```bash
systemctl daemon-reload
systemctl enable divativa-backend
systemctl start divativa-backend
```

### Passo 8: Rodar as Migrações do Banco de Dados
Para criar a estrutura de tabelas e preencher o usuário admin padrão no PostgreSQL:
```bash
cd /opt/divativa/backend
source venv/bin/activate
flask db stamp head
flask db upgrade
deactivate
```

### Passo 9: Configurar o Nginx Interno (O Maestro)
Copie a configuração do Nginx (`divativa.nginx`) para a pasta do Nginx:
```bash
cp /opt/divativa/deploy/divativa.nginx /etc/nginx/sites-available/divativa
```
Ou crie o arquivo `/etc/nginx/sites-available/divativa` com o conteúdo:
```nginx
server {
    listen 80;
    server_name <IP_DO_CONTAINER>;

    access_log /var/log/nginx/divativa_access.log;
    error_log /var/log/nginx/divativa_error.log;

    # Regra C: Rotas do sistema legado de Licitações (porta 5000)
    location /tv {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /slides {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Regra B: API do Divativa (Gunicorn na porta 5001)
    location /api/ {
        proxy_pass http://127.0.0.1:5001/api/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        proxy_connect_timeout 120s;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

    # Regra A: Frontend Estático do Divativa (Vite / React)
    location / {
        root /opt/divativa/frontend/dist;
        index index.html;
        try_files $uri $uri/ /index.html;
    }

    # Cache de arquivos estáticos
    location ~* \.(?:css|js|jpg|jpeg|gif|png|ico|svg|woff2?|ttf|eot)$ {
        root /opt/divativa/frontend/dist;
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }
}
```

Ative a configuração e reinicie o Nginx:
```bash
# Criar link simbólico para ativar o site
ln -s /etc/nginx/sites-available/divativa /etc/nginx/sites-enabled/

# Desativar a configuração default se não for necessária (para evitar conflitos na porta 80)
rm -f /etc/nginx/sites-enabled/default

# Testar a sintaxe do Nginx
nginx -t

# Reiniciar o serviço do Nginx
systemctl restart nginx
```

## 🚀 PASSO EXTRA: Compilando o Frontend React no próprio Servidor (Recomendado)
Se você preferir compilar o frontend diretamente no container LXC (em vez de transferir a pasta `dist` pronta via FTP), note que a instalação do Node.js/NPM já foi realizada no **Passo 1** (`apt install nodejs npm`). 

Basta executar o seguinte no terminal:

```bash
# Navegar até a pasta do frontend e instalar dependências do React
cd /opt/divativa/frontend
npm install --legacy-peer-deps

# Compilar para produção (gera a pasta dist/ estática)
npm run build

# Ajustar permissões da pasta gerada para o Nginx ler
chown -R www-data:www-data /opt/divativa/frontend/dist
chmod -R 755 /opt/divativa/frontend/dist
```

