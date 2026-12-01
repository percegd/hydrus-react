"""Massa molar por nutriente.

N, P, K, S, Ca e Mg usam a tabela. A massa explícita do pedido vale só para
outro soluto e não pode ser aplicada a todos.
"""

from app.schemas import SimulateRequest, SoluteInput
from app.service import _molar_of


def test_massa_conhecida_nao_e_substituida_pela_explicita():
    req = SimulateRequest(
        conc_unit="mmol_l",
        molar_mass_g_mol=39.0983,
        solutes=[
            SoluteInput(symbol="N", name="Nitrato", dose_kg_ha=0, kd=0, inlet_conc=1),
            SoluteInput(symbol="K", name="Potássio", dose_kg_ha=0, kd=0.45, inlet_conc=1),
            SoluteInput(symbol="Ca", name="Cálcio", dose_kg_ha=0, kd=1.2, inlet_conc=1),
            SoluteInput(symbol="Mg", name="Magnésio", dose_kg_ha=0, kd=0.8, inlet_conc=1),
            SoluteInput(symbol="Br", name="Brometo", dose_kg_ha=0, kd=0, inlet_conc=1),
        ],
    )
    explicit = req.molar_mass_g_mol
    got = {s.symbol: _molar_of(s.symbol, explicit) for s in req.solutes}
    assert got["N"] == 14.007
    assert got["K"] == 39.0983
    assert got["Ca"] == 40.078
    assert got["Mg"] == 24.305
    assert got["Br"] == 39.0983
    # 1 mmol/L vira mg/L pela massa de cada um, não pela de K.
    assert abs(1.0 * got["N"] - 14.007) < 1e-9
    assert abs(1.0 * got["Ca"] - 40.078) < 1e-9


def test_outro_soluto_sem_massa_fica_zero():
    assert _molar_of("Br", None) == 0.0
    assert _molar_of("p", None) == 30.973761
    assert _molar_of("s", 1.0) == 32.065
