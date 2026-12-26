#!/usr/bin/env python3
"""Standalone Target #4 discrete joint score-distribution builder, REVISION R1 (LOCKED for the authorized diagnostic).

R1 revision per Root Q2 ruling 2026-12-25 11:36 AM EST. Wording/definition change only: the lattice,
weights and damped-Newton exponential tilt are the same mathematics as target4_joint_builder.py
(sha256 4f79d911...). Imports target4_coherence_contract_R1.
Support: team score 1 is theoretically possible under NFL try-safety rules; excluding it
(TRUNCATED_TEAM_SCORES = {1}) and capping team scores at SCORE_CAP = 100 are deliberate support
truncations, not impossibility claims.
Modeling assumptions (fixed, not fitted): sigma_team = 10.0182, rho = 0, key-number weights KAPPA,
tie weight 0.15.

build_discrete_joint_score_dist(margin_mu, total_mu) maps the published Independent Fair means
(margin_mu, total_mu) to ONE discrete joint probability table P(S_home, S_away) over valid
non-negative integer NFL scores, from which spread, total and moneyline are derived together.

All structural parameters are fixed and pre-declared below. NOTHING is fitted to 2024 DEV
outcomes. This module reads no data files.

Construction (margin / total coordinates, M = S_H - S_A, T = S_H + S_A):
  1. Latent continuous law: independent normals M* ~ N(margin_mu, SIGMA_M^2), T* ~ N(total_mu, SIGMA_T^2),
     with SIGMA_M = SIGMA_T = SIGMA_TEAM * sqrt(2), SIGMA_TEAM = 10.0182 (the pinned IF simulation
     stdev, constant on 2024 DEV). rho = 0 is a fixed structural choice.
  2. Integer cell mass on the valid lattice {m, t in Z : m = t (mod 2), t >= |m|}:
       c(m, t) = [Phi_M(m+1/2) - Phi_M(m-1/2)] * [Phi_T(t+1) - Phi_T(t-1)]
     (the t cell spans +-1 because same-parity totals are 2 apart for a fixed margin).
  3. Key-number and tie weights: c(m, t) *= KAPPA[|m|]; KAPPA[0] = TIE_WEIGHT < 1 gives explicit,
     positive, reduced tie mass.
  4. Support truncation (deliberate): drop cells where either team score equals 1 (theoretically possible
     under NFL try-safety rules, excluded by modeling choice), and team scores > SCORE_CAP = 100.
  5. Scores: S_H = (t + m)/2, S_A = (t - m)/2.
  6. Exact mean matching: exponential tilt P(m,t) ∝ c(m,t) * exp(theta_M * m + theta_T * t), with
     (theta_M, theta_T) solved by damped Newton so that E[M] = margin_mu and E[T] = total_mu
     within MEAN_TOLERANCE. Tilting keeps support, parity, key-number ratios within a margin, and
     positivity unchanged.
  7. Normalize.
"""
from __future__ import annotations

import math
from typing import Dict, Iterable, List, Tuple

import target4_coherence_contract_R1 as contract_r1  # noqa: E402

Joint = Dict[Tuple[int, int], float]

# ---------------- fixed, pre-declared structural parameters (NOT fitted) ----------------
SIGMA_TEAM = 10.0182
SIGMA_M = SIGMA_TEAM * math.sqrt(2.0)
SIGMA_T = SIGMA_TEAM * math.sqrt(2.0)
RHO = 0.0
KAPPA = {3: 1.60, 7: 1.35, 6: 1.10, 10: 1.10, 14: 1.08, 4: 1.05}
TIE_WEIGHT = 0.15
TRUNCATED_TEAM_SCORES = frozenset({1})  # deliberate truncation; score 1 is possible via NFL try-safety
SCORE_CAP = 100                        # deliberate cap
S_MAX = SCORE_CAP  # retained alias for the proposal name; equals the deliberate cap
assert TRUNCATED_TEAM_SCORES == frozenset(contract_r1.TRUNCATED_TEAM_SCORES)
assert SCORE_CAP == contract_r1.SCORE_CAP
MEAN_TOLERANCE = 1e-9
MAX_NEWTON_ITER = 100

STRUCTURAL_PARAMETERS = {
    "sigma_team": SIGMA_TEAM,
    "sigma_margin": SIGMA_M,
    "sigma_total": SIGMA_T,
    "rho": RHO,
    "key_number_weights_abs_margin": {str(k): v for k, v in sorted(KAPPA.items())},
    "tie_weight_margin_0": TIE_WEIGHT,
    "truncated_team_scores": sorted(TRUNCATED_TEAM_SCORES),
    "team_score_cap": SCORE_CAP,
    "mean_tolerance_points": MEAN_TOLERANCE,
    "mean_matching": "exponential tilt exp(theta_M*M + theta_T*T), damped Newton",
    "fitted_to_2024_dev": False,
}
MODELING_ASSUMPTIONS = {
    "sigma_team": {"value": SIGMA_TEAM, "status": "fixed modeling assumption (pinned IF simulation stdev), not fitted"},
    "rho": {"value": RHO, "status": "fixed modeling assumption (latent margin/total independence), not fitted"},
    "key_number_weights_abs_margin": {"value": {str(k): v for k, v in sorted(KAPPA.items())},
                                      "status": "fixed modeling assumption, pre-declared, not fitted"},
    "tie_weight_margin_0": {"value": TIE_WEIGHT, "status": "fixed modeling assumption, pre-declared, not fitted"},
    "support_truncations": {"truncated_team_scores": sorted(TRUNCATED_TEAM_SCORES), "score_cap": SCORE_CAP,
                            "status": "deliberate support truncations; team score 1 is theoretically possible under NFL try-safety rules"},
}
STRUCTURAL_PARAMETERS["modeling_assumptions"] = MODELING_ASSUMPTIONS


class JointBuildError(ValueError):
    pass


def _phi(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _valid_scores(h: int, a: int) -> bool:
    return (0 <= h <= SCORE_CAP and 0 <= a <= SCORE_CAP
            and h not in TRUNCATED_TEAM_SCORES and a not in TRUNCATED_TEAM_SCORES)


def base_cells(margin_mu: float, total_mu: float) -> Dict[Tuple[int, int], float]:
    cells: Dict[Tuple[int, int], float] = {}
    m_lim = SCORE_CAP
    for m in range(-m_lim, m_lim + 1):
        km = _phi((m + 0.5 - margin_mu) / SIGMA_M) - _phi((m - 0.5 - margin_mu) / SIGMA_M)
        if km <= 0.0:
            continue
        w_m = KAPPA.get(abs(m), 1.0) * (TIE_WEIGHT if m == 0 else 1.0)
        t_start = abs(m)
        for t in range(t_start, 2 * SCORE_CAP + 1, 2):
            h, a = (t + m) // 2, (t - m) // 2
            if not _valid_scores(h, a):
                continue
            kt = _phi((t + 1.0 - total_mu) / SIGMA_T) - _phi((t - 1.0 - total_mu) / SIGMA_T)
            w = km * kt * w_m
            if w > 0.0:
                cells[(m, t)] = w
    if not cells:
        raise JointBuildError("empty support")
    return cells


def _moments(cells, theta_m: float, theta_t: float):
    logs = [math.log(w) + theta_m * m + theta_t * t for (m, t), w in cells.items()]
    mx = max(logs)
    ws = [math.exp(v - mx) for v in logs]
    z = math.fsum(ws)
    keys = list(cells.keys())
    em = math.fsum(w * k[0] for w, k in zip(ws, keys)) / z
    et = math.fsum(w * k[1] for w, k in zip(ws, keys)) / z
    vmm = math.fsum(w * (k[0] - em) ** 2 for w, k in zip(ws, keys)) / z
    vtt = math.fsum(w * (k[1] - et) ** 2 for w, k in zip(ws, keys)) / z
    vmt = math.fsum(w * (k[0] - em) * (k[1] - et) for w, k in zip(ws, keys)) / z
    probs = [w / z for w in ws]
    return em, et, vmm, vtt, vmt, keys, probs


def build_discrete_joint_score_dist(margin_mu: float, total_mu: float) -> Joint:
    margin_mu = float(margin_mu)
    total_mu = float(total_mu)
    if not (math.isfinite(margin_mu) and math.isfinite(total_mu)):
        raise JointBuildError("non-finite published means")
    if total_mu <= abs(margin_mu):
        raise JointBuildError("infeasible published means: total_mu must exceed |margin_mu|")
    cells = base_cells(margin_mu, total_mu)
    th_m, th_t = 0.0, 0.0
    for _ in range(MAX_NEWTON_ITER):
        em, et, vmm, vtt, vmt, keys, probs = _moments(cells, th_m, th_t)
        gm, gt = em - margin_mu, et - total_mu
        if max(abs(gm), abs(gt)) <= MEAN_TOLERANCE * 1e-2:
            break
        det = vmm * vtt - vmt * vmt
        if det <= 0.0:
            raise JointBuildError("singular tilt Hessian")
        dm = (vtt * gm - vmt * gt) / det
        dt = (vmm * gt - vmt * gm) / det
        step = 1.0
        cur = max(abs(gm), abs(gt))
        while True:
            nm, nt = th_m - step * dm, th_t - step * dt
            e2m, e2t, *_ = _moments(cells, nm, nt)
            if max(abs(e2m - margin_mu), abs(e2t - total_mu)) < cur or step < 1e-6:
                break
            step *= 0.5
        th_m, th_t = nm, nt
    else:
        raise JointBuildError("mean matching did not converge")
    em, et, _, _, _, keys, probs = _moments(cells, th_m, th_t)
    if max(abs(em - margin_mu), abs(et - total_mu)) > MEAN_TOLERANCE:
        raise JointBuildError(f"mean matching outside tolerance: E[M]={em}, E[T]={et}")
    joint: Joint = {}
    for (m, t), p in zip(keys, probs):
        joint[((t + m) // 2, (t - m) // 2)] = p
    z = math.fsum(joint.values())
    joint = {k: v / z for k, v in joint.items()}
    return joint


# ---------------- derived markets, all from the single joint table ----------------
def spread_probs(p: Joint, home_spread_line: float) -> Dict[str, float]:
    """Home spread line L (negative = home favoured). Home covers if M + L > 0, pushes if M + L == 0."""
    L = float(home_spread_line)
    return {
        "cover": math.fsum(v for (h, a), v in p.items() if (h - a) + L > 0),
        "push": math.fsum(v for (h, a), v in p.items() if (h - a) + L == 0),
        "loss": math.fsum(v for (h, a), v in p.items() if (h - a) + L < 0),
    }


def total_probs(p: Joint, total_line: float) -> Dict[str, float]:
    U = float(total_line)
    return {
        "over": math.fsum(v for (h, a), v in p.items() if (h + a) > U),
        "push": math.fsum(v for (h, a), v in p.items() if (h + a) == U),
        "under": math.fsum(v for (h, a), v in p.items() if (h + a) < U),
    }


def moneyline_probs(p: Joint) -> Dict[str, float]:
    hw = math.fsum(v for (h, a), v in p.items() if h > a)
    tie = math.fsum(v for (h, a), v in p.items() if h == a)
    aw = math.fsum(v for (h, a), v in p.items() if h < a)
    return {"home_win": hw, "tie": tie, "away_win": aw,
            "home_no_tie_share": hw / (hw + aw) if (hw + aw) > 0 else float("nan")}


def joint_means(p: Joint) -> Dict[str, float]:
    eh = math.fsum(h * v for (h, a), v in p.items())
    ea = math.fsum(a * v for (h, a), v in p.items())
    return {"home": eh, "away": ea, "margin": eh - ea, "total": eh + ea}


def margin_marginal(p: Joint) -> Dict[int, float]:
    out: Dict[int, float] = {}
    for (h, a), v in p.items():
        out[h - a] = out.get(h - a, 0.0) + v
    return dict(sorted(out.items()))


def total_marginal(p: Joint) -> Dict[int, float]:
    out: Dict[int, float] = {}
    for (h, a), v in p.items():
        out[h + a] = out.get(h + a, 0.0) + v
    return dict(sorted(out.items()))


def derive_all(p: Joint, spread_lines: Iterable[float], total_lines: Iterable[float]) -> Dict[str, object]:
    return {
        "spread": {str(L): spread_probs(p, L) for L in spread_lines},
        "total": {str(U): total_probs(p, U) for U in total_lines},
        "moneyline": moneyline_probs(p),
        "means": joint_means(p),
    }
