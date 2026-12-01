"""Testes de integração multi-soluto (laudo, PNGs e rota /simulate)."""

import base64

from fastapi.testclient import TestClient

from app.main import app
from app.schemas import SimulateRequest, SoluteInput
from app.service import execute_job

SOLUTES = [
    {"symbol": "N", "name": "Nitrogênio", "dose_kg_ha": 60.0, "kd": 0.0},
    {"symbol": "K", "name": "Potássio", "dose_kg_ha": 60.0, "kd": 1.0},
    {"symbol": "S", "name": "Enxofre", "dose_kg_ha": 60.0, "kd": 0.3},
]
PNG_MAGIC = b"\x89PNG"


def _request(**overrides) -> SimulateRequest:
    data = {
        "soil_key": "latossolo_medio",
        "crop_key": "soja",
        "total_days": 30,
        "rain_mm": 60.0,
        "solutes": [SoluteInput(**s) for s in SOLUTES],
    }
    data.update(overrides)
    return SimulateRequest(**data)


def _assert_png_base64(value: str) -> None:
    assert base64.b64decode(value).startswith(PNG_MAGIC)


def _assert_multi_solute_outputs(response, report: str, seasonal: bool = False) -> None:
    # Novo comportamento do caminho rápido (execute_job/execute_job_fast):
    # sem base64 por-soluto legado (plots vazios por compatibilidade); as
    # imagens da tela de Resultados vão para screen + arquivos em tela/.
    assert (response.plots_png_base64 or {}) == {}
    assert response.plot_png_base64 is None
    assert response.screen is not None and response.screen.perfil is not None
    if seasonal:
        # Paridade Gradio: laudo sazonal com solutos é o bloco literal
        # ("Formulação: N solutos (N, K, S)" + "Espécies simuladas"), sem
        # nomes por extenso nem "(SÍMBOLO)" isolado.
        assert "Série Hídrica" in report
        assert "Formulação:" in report
        for solute in SOLUTES:
            assert solute["symbol"] in report
        return
    for solute in SOLUTES:
        assert solute["name"] in report or f"({solute['symbol']})" in report


def test_execute_job_multi_solute_30_days(tmp_path) -> None:
    response, _excel_path, report = execute_job(_request(), str(tmp_path))

    _assert_multi_solute_outputs(response, report)
    assert (tmp_path / "laudo.md").is_file()


def test_seasonal_two_solutes_says_lixiviado() -> None:
    """Laudo sazonal compacto (2+ solutos) usa Lixiviado, não 'fundo 23,1%'."""
    from types import SimpleNamespace

    from app.schemas import SimulateRequest, SoluteInput
    from app.service import _seasonal_solute_report

    req = SimulateRequest(
        crop_key=None,
        rain_series=[0.0, 5.0],
        solutes=[
            SoluteInput(symbol="N", name="Nitrogênio", dose_kg_ha=40.0, kd=0.1),
            SoluteInput(symbol="K", name="Potássio", dose_kg_ha=30.0, kd=0.45),
        ],
    )
    z = [0.0, 100.0, 200.0]
    th = [0.3, 0.3, 0.3]
    results = SimpleNamespace(
        z=z,
        q_bottom_cum_cm=1.0,
        theta_profiles=[th, th],
        evap_cum_cm=0.1,
        transp_cum_cm=0.0,
        runoff_cum_cm=0.0,
        nutrient_results={
            "N": {
                "retained_root_pct": 70.0,
                "leaching_ratio_pct": 30.0,
                "leached_bottom_pct": 23.1,
                "uptaken_pct": 0.0,
                "capsule_pct": 0.0,
                "input_kg_ha": 40.0,
                "residual_kg_ha": 0.0,
                "retained_kg_ha": 28.0,
            },
            "K": {
                "retained_root_pct": 99.3,
                "leaching_ratio_pct": 0.7,
                "leached_bottom_pct": 0.7,
                "uptaken_pct": 0.0,
                "capsule_pct": 0.0,
                "input_kg_ha": 30.0,
                "residual_kg_ha": 0.0,
                "retained_kg_ha": 29.8,
            },
        },
    )
    soil = SimpleNamespace(name="Latossolo")
    report = _seasonal_solute_report(req, results, soil, None, 200.0, 5.0, 2.0)
    assert "Lixiviado 23.1%" in report
    assert "fundo 23.1%" not in report
    assert " | fundo " not in report


def test_execute_job_multi_solute_365_days_rain_series(tmp_path) -> None:
    rain_series = [5.0 if day % 3 == 0 else 0.0 for day in range(365)]
    response, _excel_path, report = execute_job(
        _request(rain_series=rain_series), str(tmp_path)
    )

    _assert_multi_solute_outputs(response, report, seasonal=True)


def test_simulate_post_multi_solute_returns_two_plots() -> None:
    payload = {
        "soil_key": "latossolo_medio",
        "crop_key": "soja",
        "total_days": 30,
        "rain_mm": 60.0,
        "solutes": SOLUTES[:2],
    }

    with TestClient(app) as client:
        response = client.post("/simulate", json=payload)

    assert response.status_code == 200, response.text
    plots = response.json()["plots_png_base64"]
    assert plots is not None
    assert len(plots) == 2
    assert set(plots) == {"N", "K"}
    for encoded in plots.values():
        _assert_png_base64(encoded)
