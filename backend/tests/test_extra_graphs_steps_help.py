"""T15/T17/T18: gráficos extras, ZIP, passo a passo, ajuda e jobs expirados."""

import io
import json
import re
import time
import zipfile
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

_ROOT = Path(__file__).resolve().parents[2]
_CLASSROOM = re.compile(r"aula|orientador|professor|\bcurso\b|esalq", re.IGNORECASE)


def _payload(**overrides):
    payload = {
        "soil_key": "latossolo_medio",
        "crop_key": "soja",
        "total_days": 7,
        "rain_mm": 60.0,
        "solutes": [
            {"symbol": "K", "name": "Potássio", "dose_kg_ha": 30.0, "kd": 0.45},
        ],
    }
    payload.update(overrides)
    return payload


def _wait_done(client: TestClient, job_id: str) -> dict:
    deadline = time.monotonic() + 240
    while time.monotonic() < deadline:
        r = client.get(f"/jobs/{job_id}")
        assert r.status_code == 200, r.text
        st = r.json()
        if st["status"] in {"done", "failed"}:
            assert st["status"] == "done", st.get("error")
            return st
        time.sleep(0.5)
    raise AssertionError("job não concluiu a tempo")


def test_extra_plots_keys_and_zip_contents() -> None:
    with TestClient(app) as client:
        created = client.post("/jobs", json=_payload())
        assert created.status_code == 200, created.text
        job_id = created.json()["job_id"]
        st = _wait_done(client, job_id)
        assert st["has_graphs"] is True
        result = st["result"]
        extra = result.get("extra_plots") or []
        assert len(extra) >= 3, extra
        keys = [p["key"] for p in extra]
        assert "perfil_umidade" in keys
        assert any(k.startswith("perfil_") for k in keys), keys
        assert "avanco_tempo_umidade" in keys
        for p in extra:
            assert p["title"].strip()
            # Lazy: sem base64 embutido; galeria via URL.
            assert not (p.get("png_base64") or "").strip(), p["key"]
            assert (p.get("url") or "").strip(), p["key"]
            assert p["url"].endswith(f"/plots/{p['key']}.png"), p
        # Amostra de PNGs servidos por URL (lazy, gera sob demanda).
        for key in keys[:3]:
            pr = client.get(f"/jobs/{job_id}/plots/{key}.png")
            assert pr.status_code == 200, (key, pr.text[:200] if hasattr(pr, "text") else pr.status_code)
            assert pr.content[:8] == b"\x89PNG\r\n\x1a\n", key

        zr = client.get(f"/jobs/{job_id}/graphs.zip")
        assert zr.status_code == 200, zr.text
        assert "zip" in zr.headers.get("content-type", "")
        zf = zipfile.ZipFile(io.BytesIO(zr.content))
        names = [n for n in zf.namelist() if n.lower().endswith(".png")]
        assert len(names) >= 3, names
        # Um PNG por painel: cada arquivo deve ser um PNG válido e distinto.
        seen = set()
        for n in names:
            data = zf.read(n)
            assert data[:8] == b"\x89PNG\r\n\x1a\n"
            seen.add(n)
        assert len(seen) == len(names)


def test_water_only_extra_plots_moisture_only() -> None:
    payload = _payload(water_only=True, solutes=[])
    with TestClient(app) as client:
        created = client.post("/jobs", json=payload)
        assert created.status_code == 200, created.text
        job_id = created.json()["job_id"]
        st = _wait_done(client, job_id)
        extra = (st["result"] or {}).get("extra_plots") or []
        assert extra, "modo só-água deve ter gráficos de umidade"
        keys = [p["key"] for p in extra]
        assert "perfil_umidade" in keys
        assert "avanco_tempo_umidade" in keys
        for p in extra:
            assert not (p.get("png_base64") or "").strip(), p["key"]
            assert (p.get("url") or "").strip(), p["key"]


def test_steps_non_empty() -> None:
    with TestClient(app) as client:
        created = client.post("/jobs", json=_payload())
        assert created.status_code == 200, created.text
        job_id = created.json()["job_id"]
        _wait_done(client, job_id)
        r = client.get(f"/jobs/{job_id}/steps")
        assert r.status_code == 200, r.text
        md = r.json()["steps_markdown"]
        assert isinstance(md, str) and len(md.strip()) > 200


def _frontend_help_keys() -> set[str]:
    keys: set[str] = set()
    root = _ROOT / "frontend"
    for path in list(root.rglob("*.tsx")) + list(root.rglob("*.ts")):
        if "node_modules" in path.parts or ".next" in path.parts or path.name == "fieldHelp.ts":
            continue
        keys.update(re.findall(r'helpKey="([^"]+)"', path.read_text(encoding="utf-8")))
    return keys


def _field_help_entries() -> dict[str, dict[str, str]]:
    text = (_ROOT / "frontend/lib/fieldHelp.ts").read_text(encoding="utf-8")
    entries: dict[str, dict[str, str]] = {}
    for match in re.finditer(
        r'"([^"]+)": \{\s*'
        r'title: "((?:\\.|[^"\\])*)",\s*'
        r'unit: "((?:\\.|[^"\\])*)",\s*'
        r'what: "((?:\\.|[^"\\])*)",\s*'
        r'simulation: "((?:\\.|[^"\\])*)",',
        text,
    ):
        key, title, unit, what, sim = match.groups()
        entries[key] = {
            "title": json_unescape(title),
            "unit": json_unescape(unit),
            "what": json_unescape(what),
            "simulation": json_unescape(sim),
        }
    return entries


def json_unescape(value: str) -> str:
    return json.loads(f'"{value}"')


def test_every_frontend_help_key_has_text() -> None:
    """Cada helpKey da UI existe em frontend/lib/fieldHelp.ts, com texto."""
    keys = _frontend_help_keys()
    assert keys, "nenhuma helpKey no frontend"
    entries = _field_help_entries()
    missing = sorted(keys - entries.keys())
    assert not missing, missing
    for key in sorted(keys):
        entry = entries[key]
        assert entry["title"].strip() and entry["what"].strip() and entry["simulation"].strip(), key
    dz = entries["dz_cm"]
    assert "pontos de cálculo a cada Δz" in dz["what"]
    assert "precisão" in dz["simulation"]
    assert "n_nodes" not in keys
    blob = " ".join(e["title"] + e["what"] + e["simulation"] for e in entries.values())
    assert _CLASSROOM.search(blob) is None


def test_step1_has_no_scenario_selector() -> None:
    page = (_ROOT / "frontend/app/page.tsx").read_text(encoding="utf-8")
    css = (_ROOT / "frontend/app/globals.css").read_text(encoding="utf-8")
    soil = (_ROOT / "frontend/components/StepSoil.tsx").read_text(encoding="utf-8")
    assert "Exemplo de aula" not in page
    assert "exampleId" not in page
    assert "SCENARIOS" not in page
    assert "Cenário" not in page
    assert "scenario-" not in css
    assert "Nós da malha" not in soil
    assert "mesh-nodes" not in soil
    assert 'const [dzCm, setDzCm] = useState("1")' in page
    assert not (_ROOT / "packages/hydrus-core/hydrus_core/field_help.py").exists()
    assert not (_ROOT / "frontend/lib/helpFallback.json").exists()
    for path in (
        _ROOT / "frontend/app/page.tsx",
        _ROOT / "frontend/app/layout.tsx",
        _ROOT / "frontend/components/StepSoil.tsx",
        _ROOT / "frontend/components/StepWater.tsx",
        _ROOT / "frontend/components/StepNutrients.tsx",
        _ROOT / "frontend/lib/fieldHelp.ts",
        _ROOT / "backend/app/soils.py",
    ):
        text = path.read_text(encoding="utf-8")
        assert _CLASSROOM.search(text) is None, path


def test_ui_audit_keeps_fields_reachable_and_hides_dead_ones() -> None:
    """Auditoria de UI: calendário condicional, Avançado, gráficos e resultados."""
    soil = (_ROOT / "frontend/components/StepSoil.tsx").read_text(encoding="utf-8")
    water = (_ROOT / "frontend/components/StepWater.tsx").read_text(encoding="utf-8")
    nutrients = (_ROOT / "frontend/components/StepNutrients.tsx").read_text(encoding="utf-8")
    results = (_ROOT / "frontend/components/Results.tsx").read_text(encoding="utf-8")
    page = (_ROOT / "frontend/app/page.tsx").read_text(encoding="utf-8")
    assert 'label="Após a colheita"' not in soil
    assert "Solo nu antes do plantio." in soil
    assert "useDualKc && <p className=\"field-hint\">Solo nu antes do plantio.</p>" in soil
    assert "calendarOn" in soil
    assert "<summary>Avançado</summary>" in soil
    assert "A tortuosidade altera fortemente a evaporação." in soil
    assert 'helpKey="dz_cm"' in soil
    assert 'helpKey="fed_h1"' in soil
    assert "obrigatório" not in water
    assert "<summary>Opções dos gráficos</summary>" in water
    assert "<summary>Avançado</summary>" in water
    assert 'helpKey="top_bc"' in water
    assert 'helpKey="time_unit"' in water
    assert 'helpKey="ic_mode"' in water
    assert "Concentração na água de entrada (substitui a dose)" in nutrients
    assert "substitui a dose do fertilizante para todos os nutrientes" in nutrients
    assert "Massa molar do outro soluto" in nutrients
    assert 'concUnit === "mmol_l" && customActive' in nutrients
    assert "kg/ha = mg/L" not in nutrients
    assert 'helpKey="disp_tab"' in nutrients
    assert "col-disp" not in nutrients
    assert "Aplicado/entrou" in results
    assert "Ficou no solo ao final" in results
    assert "Lixiviado acumulado (abaixo de" in results
    assert "Absorvido pela planta, acumulado" in results
    assert "if (hasCrop)" in results
    assert "Ao final de" in results
    assert "acumulado no período" in results
    assert "ao final do período" in results
    assert "Profundidade de maior concentração ao final do período" in results
    period = (_ROOT / "frontend/lib/resultPeriod.ts").read_text(encoding="utf-8")
    assert "Resultados de ${span}" in period
    assert "de ${MONTH_NAMES[parts.month]}" in period
    assert "de ${year}" not in period
    assert "do ano ${point.year}" in period
    assert "Período da simulação" in water
    assert "Restaurar padrão" in water
    assert "perfis de umidade e concentração são desenhados nos gráficos" in water
    assert "marcos do período" not in water
    assert "marcos da duração" not in water
    help_text = (_ROOT / "frontend/lib/fieldHelp.ts").read_text(encoding="utf-8")
    assert "Edite só para marcar outros dias" not in help_text
    assert "Preenchido automaticamente conforme o período" in help_text
    assert "autoLaminaPrintDays(7)" in page
    assert "autoSeriesPrintDays(periodDuration({ year: 1, doy: 1 }, { year: 1, doy: 365 }))" in page
    assert '[printDaysLamina, setPrintDaysLamina] = useState("")' not in page
    assert "Profundidades acompanhadas nos gráficos (cm)" in water
    assert "Início da janela de análise" not in water
    assert "Nós de observação" not in water
    assert "Ainda no solo ao final" not in results
    assert "Erro de massa" not in results
    assert "Pico no perfil" not in results
    assert "Balanço de massa: diferença de" in results
    assert "massGap > 1" in results
    assert results.count("<summary>Detalhes técnicos</summary>") == 1
    assert "ConcVol" not in results
    assert "Atravessou o fundo" not in results
    assert "Precisão do cálculo" in results
    assert "Evapotranspiração da cultura" in results
    assert "Erro de balanço de" in results
    assert "runoff_mm > 0.05" in results
    assert "after_harvest: afterHarvest" in page
    assert "dz_cm:" in page
    assert "inlet_conc:" in page
    assert "molar_mass_g_mol:" in page
    for path in (soil, water, nutrients, results, page):
        assert _CLASSROOM.search(path) is None


def test_wizard_nav_is_fixed_without_viewport_scroll() -> None:
    """O rodapé verde não usa a largura da viewport (isso abre scroll na barra)."""
    css = (_ROOT / "frontend/app/globals.css").read_text(encoding="utf-8")
    start = css.index(".wizard-nav-row {")
    end = css.index(".btn-wizard-next {")
    block = css[start:end]
    assert "position: fixed" in block
    assert "bottom: 0" in block
    assert "left: 0" in block
    assert "right: auto" in block
    assert "calc(100% - 1px)" in block
    assert "overflow: clip" in block
    assert "right: 0" not in block
    assert "100vw" not in block
    assert "width: 100vw" not in css
    assert "overflow: auto" not in block
    assert "overflow-x: auto" not in block
    assert "overflow-y: auto" not in block
    assert "overflow-y: scroll" not in block
    assert "flex-wrap: wrap" in block
    container = css[css.index(".hydrus-container {"):css.index(".app-header {")]
    assert "160px" in container


def test_expired_job_endpoints() -> None:
    with TestClient(app) as client:
        for path in ("/jobs/nope123/steps", "/jobs/nope123/graphs.zip"):
            r = client.get(path)
            assert r.status_code in (404, 410), (path, r.status_code, r.text)
        r = client.get("/jobs/nope123")
        assert r.status_code == 404
