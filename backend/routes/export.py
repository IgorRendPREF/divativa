import io
import os
from flask import Blueprint, request, send_file, jsonify
from flask_jwt_extended import jwt_required
from models import Devedor, CDA, CDAStatus
from extensions import db
import pandas as pd
from reportlab.lib.pagesizes import letter, landscape
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors

export_bp = Blueprint('export', __name__)

def get_filtered_data():
    q = request.args.get('q', '').strip().lower()
    status_filter = request.args.get('status', '').strip()
    
    query = Devedor.query

    # Filtro por busca geral (nome, código, cpf_cnpj) ou número da CDA
    if q:
        query = query.filter(
            (Devedor.nome_razao.ilike(f'%{q}%')) |
            (Devedor.codigo.ilike(f'%{q}%')) |
            (Devedor.cpf_cnpj.ilike(f'%{q}%')) |
            (Devedor.cdas.any(CDA.numero.ilike(f'%{q}%')))
        )

    # Filtro por Status de CDA
    if status_filter:
        if status_filter == '4r4p':
            query = query.filter(Devedor.cdas.any(CDA.status.in_([CDAStatus.REMISSÃO, CDAStatus.PRESCRIÇÃO])))
        else:
            try:
                status_map = {
                    '0': CDAStatus.PARA_PROTESTO,
                    '1': CDAStatus.PROTESTADA,
                    '2': CDAStatus.AJUIZADA,
                    '3': CDAStatus.PARCELADA,
                    '4q': CDAStatus.QUITADA,
                    '4r': CDAStatus.REMISSÃO,
                    '4p': CDAStatus.PRESCRIÇÃO
                }
                enum_val = status_map.get(status_filter, CDAStatus(status_filter))
                query = query.filter(Devedor.cdas.any(CDA.status == enum_val))
            except ValueError:
                pass
                
    return query.order_by(Devedor.nome_razao.asc()).all()

@export_bp.route('/excel', methods=['GET'])
@jwt_required()
def export_excel():
    devedores = get_filtered_data()
    
    rows = []
    for d in devedores:
        for c in d.cdas:
            total_baixado = sum(float(b.valor) for b in c.baixas)
            saldo = max(0.0, float(c.valor_original) - total_baixado)
            
            rows.append({
                "Código Devedor": d.codigo,
                "CPF/CNPJ": d.cpf_cnpj,
                "Nome/Razão Social": d.nome_razao,
                "Nº CDA": c.numero,
                "Valor Original (R$)": float(c.valor_original),
                "Total Baixado (R$)": total_baixado,
                "Saldo Devedor (R$)": saldo,
                "Status": c.status.value,
                "Data Protesto": c.dt_protesto.strftime('%d/%m/%Y') if c.dt_protesto else "",
                "Data Ajuizamento": c.dt_ajuizamento.strftime('%d/%m/%Y') if c.dt_ajuizamento else "",
                "Data Parcelamento": c.dt_parcelamento.strftime('%d/%m/%Y') if c.dt_parcelamento else "",
                "Data Arquivamento": c.dt_arquivamento.strftime('%d/%m/%Y') if c.dt_arquivamento else "",
                "Observações": d.observacoes or ""
            })
            
    df = pd.DataFrame(rows)
    
    # Se estiver vazio, cria dataframe vazio com colunas
    if df.empty:
        df = pd.DataFrame(columns=[
            "Código Devedor", "CPF/CNPJ", "Nome/Razão Social", "Nº CDA",
            "Valor Original (R$)", "Total Baixado (R$)", "Saldo Devedor (R$)",
            "Status", "Data Protesto", "Data Ajuizamento", "Data Parcelamento",
            "Data Arquivamento", "Observações"
        ])
        
    output = io.BytesIO()
    writer = pd.ExcelWriter(output, engine='xlsxwriter')
    
    # Escreve a partir da linha 5 para deixar espaço para o cabeçalho e brasão
    df.to_excel(writer, sheet_name='Dívida Ativa', index=False, startrow=5)
    
    workbook = writer.book
    worksheet = writer.sheets['Dívida Ativa']
    
    # Mostrar linhas de grade
    worksheet.hide_gridlines(0) 
    
    # Formatação de Cabeçalho da Tabela
    header_format = workbook.add_format({
        'bold': True,
        'text_wrap': True,
        'fg_color': '#1E3A8A', # Azul Escuro
        'font_color': 'white',
        'border': 1,
        'align': 'center',
        'valign': 'vcenter'
    })
    
    # Formatação de moeda/valores
    currency_format = workbook.add_format({
        'num_format': 'R$ #,##0.00',
        'border': 1,
        'valign': 'vcenter'
    })
    
    # Formatação de texto padrão com borda
    text_format = workbook.add_format({
        'border': 1,
        'valign': 'vcenter'
    })
    
    # Escrever cabeçalho com formatação
    for col_num, value in enumerate(df.columns):
        worksheet.write(5, col_num, value, header_format)
        
    # Aplicar formatação para os dados
    for row_idx in range(len(df)):
        for col_idx, col_name in enumerate(df.columns):
            val = df.iloc[row_idx, col_idx]
            if "Valor Original" in col_name or "Total Baixado" in col_name or "Saldo Devedor" in col_name:
                worksheet.write(6 + row_idx, col_idx, val, currency_format)
            else:
                worksheet.write(6 + row_idx, col_idx, str(val) if pd.notna(val) else "", text_format)
                
    # Filtro automático nas colunas
    worksheet.autofilter(5, 0, 5 + len(df), len(df.columns) - 1)
    
    # Ajuste automático do tamanho das colunas
    for i, col in enumerate(df.columns):
        if len(df) > 0:
            max_len = df[col].astype(str).str.len().max()
            column_len = max(max_len, len(col)) + 3
        else:
            column_len = len(col) + 3
        worksheet.set_column(i, i, min(column_len, 40))
        
    # Inserção da imagem do brasão do município no topo (localizado na pasta frontend/)
    logo_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'frontend', 'brasao.png'))
    if os.path.exists(logo_path):
        worksheet.insert_image('A1', logo_path, {'x_scale': 0.15, 'y_scale': 0.15, 'x_offset': 10, 'y_offset': 5})
    else:
        alt_logo_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'frontend', 'brasao.png'))
        if os.path.exists(alt_logo_path):
            worksheet.insert_image('A1', alt_logo_path, {'x_scale': 0.15, 'y_scale': 0.15, 'x_offset': 10, 'y_offset': 5})

    # Título do Relatório
    title_format = workbook.add_format({
        'bold': True,
        'font_size': 14,
        'font_color': '#1E3A8A'
    })
    subtitle_format = workbook.add_format({
        'font_size': 10,
        'italic': True
    })
    worksheet.write('D2', 'ESTADO DE SANTA CATARINA', title_format)
    worksheet.write('D3', 'PREFEITURA MUNICIPAL DE MAFRA - DÍVIDA ATIVA', title_format)
    worksheet.write('D4', f'Relatório Geral de Débitos - Gerado em {pd.Timestamp.now().strftime("%d/%m/%Y %H:%M")}', subtitle_format)
    
    worksheet.set_row(5, 25)
    
    writer.close()
    output.seek(0)
    
    return send_file(output, download_name="relatorio_divida_ativa.xlsx", as_attachment=True)

@export_bp.route('/pdf', methods=['GET'])
@jwt_required()
def export_pdf():
    devedores = get_filtered_data()
    
    output = io.BytesIO()
    doc = SimpleDocTemplate(
        output,
        pagesize=landscape(letter),
        rightMargin=30,
        leftMargin=30,
        topMargin=30,
        bottomMargin=30
    )
    
    story = []
    
    # ── Cabeçalho com Brasão ──────────────────────────────────────────────────
    logo_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'frontend', 'brasao.png'))
    if not os.path.exists(logo_path):
        logo_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'frontend', 'brasao.png'))
        
    header_img = None
    if os.path.exists(logo_path):
        try:
            header_img = Image(logo_path, width=45, height=45)
        except Exception:
            pass
            
    title_style = ParagraphStyle(
        'HeaderTitle',
        parent=getSampleStyleSheet()['Heading2'],
        fontSize=12,
        leading=14,
        textColor=colors.HexColor('#1E3A8A'),
        bold=True
    )
    
    info_p = Paragraph(
        "<b>ESTADO DE SANTA CATARINA</b><br/>"
        "<b>PREFEITURA MUNICIPAL DE MAFRA - DÍVIDA ATIVA</b><br/>"
        f"<font size=8 color='#555555'>Relatório Geral de Débitos • Gerado em {pd.Timestamp.now().strftime('%d/%m/%Y %H:%M')}</font>",
        title_style
    )
    
    if header_img:
        header_table = Table([[header_img, info_p]], colWidths=[60, 672])
    else:
        header_table = Table([[Paragraph("<b>MAFRA</b>", ParagraphStyle('LogoErr', fontSize=12, leading=14)), info_p]], colWidths=[60, 672])
        
    header_table.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('BOTTOMPADDING', (0,0), (-1,-1), 10),
    ]))
    
    story.append(header_table)
    story.append(Spacer(1, 15))
    
    # ── Tabela de Dados ────────────────────────────────────────────────────────
    styles = getSampleStyleSheet()
    
    th_style = ParagraphStyle(
        'TH',
        parent=styles['Normal'],
        fontSize=8,
        leading=9,
        textColor=colors.white,
        fontName='Helvetica-Bold'
    )
    
    td_style = ParagraphStyle(
        'TD',
        parent=styles['Normal'],
        fontSize=7,
        leading=9,
        fontName='Helvetica'
    )
    
    table_data = [[
        Paragraph("<b>Código</b>", th_style),
        Paragraph("<b>CPF/CNPJ</b>", th_style),
        Paragraph("<b>Devedor</b>", th_style),
        Paragraph("<b>Nº CDA</b>", th_style),
        Paragraph("<b>Vl. Original</b>", th_style),
        Paragraph("<b>Sald. Devedor</b>", th_style),
        Paragraph("<b>Status</b>", th_style),
        Paragraph("<b>Datas Importantes</b>", th_style)
    ]]
    
    for d in devedores:
        for c in d.cdas:
            total_baixado = sum(float(b.valor) for b in c.baixas)
            saldo = max(0.0, float(c.valor_original) - total_baixado)
            
            dates_str = []
            if c.dt_protesto: dates_str.append(f"Prot: {c.dt_protesto.strftime('%d/%m/%Y')}")
            if c.dt_ajuizamento: dates_str.append(f"Ajuiz: {c.dt_ajuizamento.strftime('%d/%m/%Y')}")
            if c.dt_parcelamento: dates_str.append(f"Parc: {c.dt_parcelamento.strftime('%d/%m/%Y')}")
            if c.dt_arquivamento: dates_str.append(f"Arq: {c.dt_arquivamento.strftime('%d/%m/%Y')}")
            dates_text = "<br/>".join(dates_str) if dates_str else "-"
            
            table_data.append([
                Paragraph(str(d.codigo), td_style),
                Paragraph(str(d.cpf_cnpj), td_style),
                Paragraph(str(d.nome_razao), td_style),
                Paragraph(str(c.numero), td_style),
                Paragraph(f"R$ {float(c.valor_original):,.2f}".replace(',', 'X').replace('.', ',').replace('X', '.'), td_style),
                Paragraph(f"R$ {saldo:,.2f}".replace(',', 'X').replace('.', ',').replace('X', '.'), td_style),
                Paragraph(str(c.status.value), td_style),
                Paragraph(dates_text, td_style)
            ])
            
    col_widths = [50, 80, 180, 65, 75, 75, 87, 120]
    
    t = Table(table_data, colWidths=col_widths, repeatRows=1)
    
    t_style = TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1E3A8A')),
        ('ALIGN', (0,0), (-1,-1), 'LEFT'),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOTTOMPADDING', (0,0), (-1,0), 6),
        ('TOPPADDING', (0,0), (-1,0), 6),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#DDDDDD')),
        ('TOPPADDING', (0,1), (-1,-1), 5),
        ('BOTTOMPADDING', (0,1), (-1,-1), 5),
    ])
    
    for i in range(1, len(table_data)):
        if i % 2 == 0:
            t_style.add('BACKGROUND', (0,i), (-1,i), colors.HexColor('#F8FAFC'))
            
    t.setStyle(t_style)
    story.append(t)
    
    doc.build(story)
    output.seek(0)
    
    return send_file(output, download_name="relatorio_divida_ativa.pdf", as_attachment=True)
