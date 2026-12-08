from flask_jwt_extended import get_jwt_identity
from models import User, AuditLog
from extensions import db

def devedor_to_dict_full(devedor):
    if not devedor:
        return {}
    return {
        "id": devedor.id,
        "codigo": devedor.codigo,
        "cpf_cnpj": devedor.cpf_cnpj,
        "nome_razao": devedor.nome_razao,
        "observacoes": devedor.observacoes,
        "cdas": [
            {
                "id": cda.id,
                "numero": cda.numero,
                "valor_original": float(cda.valor_original),
                "status": cda.status.value,
                "dt_protesto": cda.dt_protesto.isoformat() if cda.dt_protesto else None,
                "dt_ajuizamento": cda.dt_ajuizamento.isoformat() if cda.dt_ajuizamento else None,
                "dt_parcelamento": cda.dt_parcelamento.isoformat() if cda.dt_parcelamento else None,
                "dt_arquivamento": cda.dt_arquivamento.isoformat() if cda.dt_arquivamento else None,
                "baixas": [
                    {
                        "id": b.id,
                        "tipo": b.tipo.value,
                        "valor": float(b.valor),
                        "data_baixa": b.data_baixa.isoformat() if b.data_baixa else None,
                        "observacoes": b.observacoes
                    }
                    for b in cda.baixas
                ]
            }
            for cda in devedor.cdas
        ]
    }

def compute_diff(old_val, new_val, ignore_keys=None):
    if ignore_keys is None:
        ignore_keys = {'created_at', 'updated_at', 'timestamp', 'password_hash', 'reset_token', 'password', 'logs'}

    if old_val == new_val:
        return None

    if type(old_val) != type(new_val):
        return {"before": old_val, "after": new_val}

    if isinstance(old_val, dict):
        diff = {}
        all_keys = set(old_val.keys()).union(new_val.keys())
        for key in all_keys:
            if key in ignore_keys:
                continue
            val_old = old_val.get(key)
            val_new = new_val.get(key)
            if val_old != val_new:
                sub_diff = compute_diff(val_old, val_new, ignore_keys)
                if sub_diff is not None:
                    diff[key] = sub_diff
        return diff if diff else None

    elif isinstance(old_val, list):
        is_list_of_dicts = False
        if old_val and isinstance(old_val[0], dict):
            is_list_of_dicts = True
        elif new_val and isinstance(new_val[0], dict):
            is_list_of_dicts = True

        if is_list_of_dicts:
            def get_item_key(item, idx):
                if isinstance(item, dict):
                    if 'id' in item and item['id'] is not None:
                        return f"id_{item['id']}"
                    if 'numero' in item and item['numero'] is not None:
                        return f"num_{item['numero']}"
                return f"idx_{idx}"

            old_map = {get_item_key(item, i): item for i, item in enumerate(old_val)}
            new_map = {get_item_key(item, i): item for i, item in enumerate(new_val)}

            diff = {
                "added": [],
                "removed": [],
                "updated": []
            }

            for key, item in new_map.items():
                if key not in old_map:
                    cleaned_item = {k: v for k, v in item.items() if k not in ignore_keys}
                    diff["added"].append(cleaned_item)
                else:
                    item_diff = compute_diff(old_map[key], item, ignore_keys)
                    if item_diff:
                        diff["updated"].append({
                            "id": item.get('id'),
                            "numero": item.get('numero'),
                            "changes": item_diff
                        })

            for key, item in old_map.items():
                if key not in new_map:
                    cleaned_item = {k: v for k, v in item.items() if k not in ignore_keys}
                    diff["removed"].append(cleaned_item)

            if diff["added"] or diff["removed"] or diff["updated"]:
                return diff
            return None
        else:
            if old_val != new_val:
                return {"before": old_val, "after": new_val}
            return None

    else:
        return {"before": old_val, "after": new_val}

def log_action(action, description=None, diff_payload=None):
    """
    Registra um log de auditoria associado ao usuário autenticado atual.
    """
    try:
        user_id = get_jwt_identity()
        if user_id:
            user = User.query.get(int(user_id))
            if user:
                user_email = user.email
            else:
                user_email = f"ID Usuário: {user_id}"
        else:
            user_email = "Anônimo/Sistema"
    except Exception:
        user_email = "Sistema/Erro"

    try:
        log_entry = AuditLog(
            action=action,
            description=description,
            user_email=user_email,
            diff_payload=diff_payload
        )
        db.session.add(log_entry)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        print(f"Erro ao salvar log de auditoria: {str(e)}")
