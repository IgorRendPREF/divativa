import sys
import os

# Add backend directory to path
backend_path = r"c:\Users\Igor.PREFMAFRA\Desktop\divativa\backend"
sys.path.append(backend_path)

from app import create_app
from extensions import db
from models import CDA, Devedor, CDAStatus, User, Baixa, TipoBaixa
from services.audit import compute_diff
from routes.calculos import run_debt_calculation, round_money
from decimal import Decimal
from datetime import date, timedelta

from config import Config

class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    SQLALCHEMY_ENGINE_OPTIONS = {}
    SCHEDULER_API_ENABLED = False

def test_decimal_precision():
    print("=== Testing Decimal Precision ===")
    dt_venc = (date.today() - timedelta(days=10)).isoformat()
    res = run_debt_calculation(1000.55, dt_venc, 4.83, True)
    
    print(f"Principal: {res['prin']}")
    print(f"VL Correcao: {res['vlCor']} (Expected: 48.33)")
    print(f"VL Corrigido: {res['vlCrig']} (Expected: 1048.88)")
    print(f"VL Multa: {res['vlMul']} (Expected: 34.61)")
    print(f"VL Juros: {res['vlJur']} (Expected: 10.49)")
    print(f"Subtotal: {res['sub']} (Expected: 1093.98)")
    print(f"Honorarios: {res['vlHon']} (Expected: 109.40)")
    print(f"Total: {res['total']} (Expected: 1203.38)")
    
    assert res['vlCor'] == 48.33, f"Expected 48.33, got {res['vlCor']}"
    assert res['vlCrig'] == 1048.88, f"Expected 1048.88, got {res['vlCrig']}"
    assert res['vlMul'] == 34.61, f"Expected 34.61, got {res['vlMul']}"
    assert res['vlJur'] == 10.49, f"Expected 10.49, got {res['vlJur']}"
    assert res['sub'] == 1093.98, f"Expected 1093.98, got {res['sub']}"
    assert res['vlHon'] == 109.40, f"Expected 109.40, got {res['vlHon']}"
    assert res['total'] == 1203.38, f"Expected 1203.38, got {res['total']}"
    print("Decimal precision tests PASSED!")

def test_compute_diff():
    print("=== Testing Compute Diff ===")
    old_dict = {
        "nome": "Devedor A",
        "observacoes": "Velho",
        "cdas": [
            {"id": 1, "numero": "123", "valor_original": 100.0, "status": "Protestada"},
            {"id": 2, "numero": "456", "valor_original": 200.0, "status": "Para Protesto"}
        ]
    }
    
    new_dict = {
        "nome": "Devedor A Alterado",
        "observacoes": "Velho",
        "cdas": [
            {"id": 1, "numero": "123", "valor_original": 100.0, "status": "Ajuizada"},
            {"id": 2, "numero": "456", "valor_original": 200.0, "status": "Para Protesto"},
            {"id": None, "numero": "789", "valor_original": 300.0, "status": "Para Protesto"}
        ]
    }
    
    diff = compute_diff(old_dict, new_dict)
    print("Computed diff:", diff)
    
    assert diff is not None
    assert "nome" in diff
    assert diff["nome"] == {"before": "Devedor A", "after": "Devedor A Alterado"}
    assert "observacoes" not in diff
    assert "cdas" in diff
    assert len(diff["cdas"]["added"]) == 1
    assert diff["cdas"]["added"][0]["numero"] == "789"
    assert len(diff["cdas"]["updated"]) == 1
    assert diff["cdas"]["updated"][0]["id"] == 1
    assert diff["cdas"]["updated"][0]["changes"]["status"] == {"before": "Protestada", "after": "Ajuizada"}
    print("Compute diff tests PASSED!")

def test_watchdog_calculation():
    print("=== Testing Watchdog Calculation ===")
    app = create_app(config_class=TestConfig)
    with app.app_context():
        dev = Devedor(nome_razao="Test Dev", cpf_cnpj="111.111.111-11", codigo="TEST_001")
        today = date.today()
        months = 55
        year_diff = months // 12
        month_diff = months % 12
        y = today.year - year_diff
        m = today.month - month_diff
        if m <= 0:
            y -= 1
            m += 12
        dt_prot = date(y, m, min(today.day, 28))
        
        cda = CDA(
            numero="CDA_TEST_WATCHDOG",
            valor_original=Decimal("5000.00"),
            status=CDAStatus.PROTESTADA,
            dt_protesto=dt_prot,
            devedor=dev
        )
        
        cda_dict = cda.to_dict()
        print(f"CDA Status Prescricao: {cda_dict['status_prescricao']}")
        print(f"Dias para prescrever: {cda_dict['dias_para_prescrever']}")
        print(f"Data limite prescricao: {cda_dict['data_limite_prescricao']}")
        
        assert cda_dict["status_prescricao"] == "risco", f"Expected status_prescricao to be 'risco', got {cda_dict['status_prescricao']}"
        
        months_presc = 61
        year_diff_p = months_presc // 12
        month_diff_p = months_presc % 12
        y_p = today.year - year_diff_p
        m_p = today.month - month_diff_p
        if m_p <= 0:
            y_p -= 1
            m_p += 12
        dt_prot_p = date(y_p, m_p, min(today.day, 28))
        
        cda_p = CDA(
            numero="CDA_TEST_WATCHDOG_P",
            valor_original=Decimal("5000.00"),
            status=CDAStatus.PROTESTADA,
            dt_protesto=dt_prot_p,
            devedor=dev
        )
        cda_p_dict = cda_p.to_dict()
        print(f"CDA Prescrito Status Prescricao: {cda_p_dict['status_prescricao']}")
        assert cda_p_dict["status_prescricao"] == "prescrito", f"Expected status_prescricao to be 'prescrito', got {cda_p_dict['status_prescricao']}"
        
        cda_ajuiz = CDA(
            numero="CDA_TEST_WATCHDOG_A",
            valor_original=Decimal("5000.00"),
            status=CDAStatus.AJUIZADA,
            dt_protesto=dt_prot,
            devedor=dev
        )
        cda_ajuiz_dict = cda_ajuiz.to_dict()
        assert cda_ajuiz_dict["status_prescricao"] == "normal", f"Expected status_prescricao to be 'normal' for AJUIZADA CDA, got {cda_ajuiz_dict['status_prescricao']}"
        
        print("Watchdog tests PASSED!")

def test_cda_baixas_and_status_auto_transitions():
    print("=== Testing CDA Baixas and Status Auto Transitions ===")
    app = create_app(config_class=TestConfig)
    with app.app_context():
        dev = Devedor(nome_razao="Test Devedor", cpf_cnpj="000.000.000-00", codigo="DEV_TEST_01")
        cda = CDA(numero="CDA_TEST_01", valor_original=Decimal("1000.00"), status=CDAStatus.PROTESTADA, devedor=dev)
        baixa = Baixa(cda=cda, tipo=TipoBaixa.QUITACAO, valor=Decimal("200.00"), observacoes="Parcial")
        
        db.session.add(dev)
        db.session.add(cda)
        db.session.add(baixa)
        db.session.commit()
        
        # Test Serialization (include_relations=True in Devedor.to_dict)
        dev_dict = dev.to_dict()
        print("Serialized Devedor CDAs:", dev_dict["cdas"])
        assert "baixas" in dev_dict["cdas"][0], "CDA dict should contain 'baixas' when serializing Devedor"
        assert len(dev_dict["cdas"][0]["baixas"]) == 1, "Should have 1 baixa in serialized output"
        assert dev_dict["cdas"][0]["baixas"][0]["valor"] == 200.0, "Baixa value should match"
        print("Serialization test PASSED!")

        # Simulate update_devedor route check logic
        baixa2 = Baixa(cda=cda, tipo=TipoBaixa.QUITACAO, valor=Decimal("800.00"), observacoes="Final")
        db.session.add(baixa2)
        db.session.flush()
        
        for c_item in dev.cdas:
            active_baixas = [b for b in c_item.baixas if b not in db.session.deleted]
            soma = sum(b.valor for b in active_baixas)
            saldo = c_item.valor_original - soma
            if saldo <= 0:
                last_baixa = active_baixas[-1] if active_baixas else None
                new_status = CDAStatus.QUITADA
                if last_baixa and last_baixa.tipo == TipoBaixa.REMISSAO:
                    new_status = CDAStatus.REMISSÃO
                elif last_baixa and last_baixa.tipo == TipoBaixa.PRESCRICAO:
                    new_status = CDAStatus.PRESCRIÇÃO
                c_item.status = new_status
                
        db.session.commit()
        assert cda.status == CDAStatus.QUITADA, f"Expected CDA status to auto-transition to QUITADA, got {cda.status}"
        print("Auto status transition to QUITADA test PASSED!")
        
        # Test Reversion: if a baixa is removed, status reverts back
        db.session.delete(baixa2)
        db.session.flush()
        
        for c_item in dev.cdas:
            if c_item in db.session.deleted:
                continue
            active_baixas = [b for b in c_item.baixas if b not in db.session.deleted]
            soma = sum(b.valor for b in active_baixas)
            saldo = c_item.valor_original - soma
            if saldo > 0:
                if c_item.status in [CDAStatus.QUITADA, CDAStatus.REMISSÃO, CDAStatus.PRESCRIÇÃO]:
                    c_item.status = CDAStatus.PARA_PROTESTO
                    
        db.session.commit()
        assert cda.status == CDAStatus.PARA_PROTESTO, f"Expected CDA status to revert to PARA_PROTESTO, got {cda.status}"
        print("Status reversion test PASSED!")

if __name__ == "__main__":
    try:
        test_decimal_precision()
        test_compute_diff()
        test_watchdog_calculation()
        test_cda_baixas_and_status_auto_transitions()
        print("\nALL BACKEND VERIFICATION TESTS PASSED SUCCESSFULLY!")
    except Exception as e:
        print(f"\nTEST FAILED: {str(e)}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
