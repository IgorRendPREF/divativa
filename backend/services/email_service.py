import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from flask import current_app

def send_reset_email(to_email, reset_token):
    """
    Envia um email contendo o token de recuperação de senha.
    Como boa prática de desenvolvimento, exibe também o token nos logs do container.
    """
    print(f"\n========================================\n"
          f"SOLICITAÇÃO DE RECUPERAÇÃO DE SENHA PARA: {to_email}\n"
          f"Token de Redefinição: {reset_token}\n"
          f"========================================\n")
    
    server_host = current_app.config.get('SMTP_SERVER')
    server_port = current_app.config.get('SMTP_PORT')
    user = current_app.config.get('SMTP_USER')
    password = current_app.config.get('SMTP_PASSWORD')
    sender = current_app.config.get('SMTP_FROM')
    
    # Se o SMTP não estiver configurado nas variáveis de ambiente, apenas loga
    if not user or not password:
        print("SMTP não configurado. Redirecionando token para a saída padrão (console).")
        return True
        
    try:
        msg = MIMEMultipart()
        msg['From'] = sender
        msg['To'] = to_email
        msg['Subject'] = "Recuperação de Senha - Controle de Dívida Ativa"
        
        body = f"""
        <html>
            <body style="font-family: Arial, sans-serif; color: #333;">
                <h2>Recuperação de Senha</h2>
                <p>Olá,</p>
                <p>Você solicitou a alteração de sua senha no sistema de Controle de Débitos - Dívida Ativa.</p>
                <p>Use o token de redefinição abaixo para cadastrar uma nova senha:</p>
                <p style="font-size: 20px; font-weight: bold; background: #e8eaf0; padding: 12px 20px; border-radius: 6px; display: inline-block; color: #2563eb; letter-spacing: 2px;">
                    {reset_token}
                </p>
                <p>Se você não solicitou esta redefinição, apenas desconsidere este e-mail.</p>
                <br>
                <hr style="border: 0; border-top: 1px solid #ccc;">
                <p style="font-size: 11px; color: #777;">Sistema de Dívida Ativa - Prefeitura Municipal</p>
            </body>
        </html>
        """
        msg.attach(MIMEText(body, 'html'))
        
        if int(server_port) == 465:
            with smtplib.SMTP_SSL(server_host, server_port) as server:
                server.login(user, password)
                server.sendmail(sender, to_email, msg.as_string())
        else:
            with smtplib.SMTP(server_host, server_port) as server:
                server.starttls()
                server.login(user, password)
                server.sendmail(sender, to_email, msg.as_string())
        return True
    except Exception as e:
        print(f"Erro ao enviar email SMTP para {to_email}: {e}")
        return False
