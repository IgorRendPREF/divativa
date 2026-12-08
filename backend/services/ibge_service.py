import requests

def get_accumulated_ipca():
    """
    Busca o IPCA acumulado de 12 meses na API do IBGE.
    Retorna o valor em porcentagem (float) ou None em caso de falha.
    """
    res = get_accumulated_ipca_detailed()
    if res:
        return res["valor"]
    return None


def get_accumulated_ipca_detailed():
    """
    Busca o IPCA acumulado de 12 meses na API do IBGE.
    Retorna um dicionário {"valor": float, "periodo": str} ou None em caso de falha.
    O período é formatado como MM/AAAA (ex: '03/2026').
    """
    url = 'https://servicodados.ibge.gov.br/api/v3/agregados/7060/periodos/-1/variaveis/2265?localidades=N1[all]'
    try:
        response = requests.get(url, timeout=15)
        if response.status_code == 200:
            data = response.json()
            # Navega no JSON conforme a estrutura do IBGE
            serie = data[0]['resultados'][0]['series'][0]['serie']
            # Pega o último período disponível
            last_period = sorted(serie.keys())[-1]
            ipca_val = float(serie[last_period])
            
            # Formata período de AAAAMM para MM/AAAA
            ano = last_period[:4]
            mes = last_period[4:6]
            periodo_formatado = f"{mes}/{ano}"
            
            return {
                "valor": ipca_val,
                "periodo": periodo_formatado
            }
    except Exception as e:
        print(f"Erro ao buscar IPCA detalhado no IBGE: {e}")
    return None
