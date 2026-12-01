"""Catálogos estáticos do frontend têm de bater com a API, chave a chave."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.climate import SCENARIO_LABELS, _HUB_ORDER
from app.main import app
from app.soils import DEFAULT_SOIL_KEY

_ROOT = Path(__file__).resolve().parents[2]
_CAT = _ROOT / "frontend" / "lib" / "catalogs"
_SCENARIOS = ("seco", "medio", "chuvoso")


def _load(name: str):
    return json.loads((_CAT / name).read_text(encoding="utf-8"))


def _frontend_ts() -> str:
    parts: list[str] = []
    root = _ROOT / "frontend"
    for path in list(root.rglob("*.ts")) + list(root.rglob("*.tsx")):
        if "node_modules" in path.parts or ".next" in path.parts:
            continue
        parts.append(path.read_text(encoding="utf-8"))
    return "\n".join(parts)


def test_soils_catalog_matches_api() -> None:
    with TestClient(app) as client:
        assert _load("soils.json") == client.get("/soils").json()


def test_crops_catalog_matches_api() -> None:
    with TestClient(app) as client:
        live = client.get("/crops").json()
    stored = _load("crops.json")
    assert stored == live
    assert any(c["key"] == "cafe" and c["adult_perennial"] is True for c in stored)
    assert any(c["key"] == "cana_de_acucar" and c["adult_perennial"] is True for c in stored)
    assert any(c["key"] == "soja" and c["adult_perennial"] is False for c in stored)


def test_hubs_catalog_matches_api() -> None:
    with TestClient(app) as client:
        assert _load("hubs.json") == client.get("/hubs").json()


def test_fertilizers_catalog_matches_api() -> None:
    with TestClient(app) as client:
        assert _load("fertilizers.json") == client.get("/fertilizers").json()


def test_climate_example_matches_api() -> None:
    with TestClient(app) as client:
        assert _load("climateExample.json") == client.get("/climate/example").json()


def test_scenarios_match_backend_labels() -> None:
    live = [{"value": key, "label": SCENARIO_LABELS[key]} for key in _SCENARIOS]
    assert _load("scenarios.json") == live


def test_kd_catalog_matches_api_for_every_soil() -> None:
    soils = _load("soils.json")
    stored = _load("kdBySoil.json")
    assert set(stored) == {s["key"] for s in soils}
    with TestClient(app) as client:
        for key in stored:
            live = client.get("/kd", params={"soil_key": key}).json()
            assert stored[key] == live, key


def test_climate_series_matches_api() -> None:
    series = _load("climateSeries.json")
    hubs = {h["key"]: h for h in _load("hubs.json")}
    scenarios = {s["value"]: s["label"] for s in _load("scenarios.json")}
    assert list(series) == list(_HUB_ORDER)
    with TestClient(app) as client:
        for hub in _HUB_ORDER:
            assert set(series[hub]) == set(_SCENARIOS)
            for scenario in _SCENARIOS:
                live = client.get(f"/hubs/{hub}/series", params={"scenario": scenario}).json()
                stored = series[hub][scenario]
                assert stored["rain"] == live["rain_series"], (hub, scenario)
                assert stored["et0"] == live["et0_series"], (hub, scenario)
                assert stored["year"] == live["year"]
                assert stored["total_rain_mm"] == live["total_rain_mm"]
                assert len(stored["rain"]) == live["days"] == len(stored["et0"])
                assert hubs[hub]["label"] == live["hub_label"]
                assert scenarios[scenario] == live["scenario_label"]


def test_default_soil_key_matches_backend() -> None:
    text = (_ROOT / "frontend/lib/catalogs.ts").read_text(encoding="utf-8")
    assert f'export const DEFAULT_SOIL_KEY = "{DEFAULT_SOIL_KEY}"' in text
    page = (_ROOT / "frontend/app/page.tsx").read_text(encoding="utf-8")
    assert "formatCatalog(defaultSoil.theta_r, 4)" in page
    assert "useState<Soil[]>([])" not in page
    assert "useState<Crop[]>([])" not in page


def test_static_catalogs_are_not_fetched_on_the_client() -> None:
    blob = _frontend_ts()
    for needle in (
        "getSoils(",
        "getCrops(",
        "getKd(",
        "getHubs(",
        "getHubSeries(",
        "getClimateExample(",
        "getFertilizers(",
        "postFertilizerDose(",
        '"/climate/example"',
        '"/fertilizers"',
    ):
        assert needle not in blob, needle
    assert "postCropPreview(" in blob
    assert "parseClimateFile(" in blob
    assert "postJob(" in blob
