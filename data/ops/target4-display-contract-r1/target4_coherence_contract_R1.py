"""Target #4 discrete joint score distribution coherence contract, REVISION R1 (synthetic checks only).

R1 revision per Root Q2 ruling 2026-12-25 11:36 AM EST: the score-support description is revised.
A team score of 1 is theoretically possible under NFL try-safety rules (a safety on a try).
Excluding team score 1 and capping team scores at 100 are DELIBERATE SUPPORT TRUNCATIONS of the
model lattice, not claims that those scores are impossible. The lattice itself is unchanged from
the proposal (target4_coherence_contract.py sha256 e1fd8f9f...).

Contract source: Root Q3 authorization 2026-12-25 11:11 AM EST and the Target #4 design in
if_audit_v6/CANDIDATE_FREEZE_v6_PROPOSAL.md section 4.4.
A joint distribution is a dict {(home_score, away_score): probability}.
Conventions:
  margin M = S_home - S_away; total T = S_home + S_away.
  Home spread line L is the market home spread (negative = home favoured). Home covers when M + L > 0,
  pushes when M + L == 0. Cover probability is checked non-decreasing in L.
  Total line U: over wins when T > U, pushes when T == U.
No fitting, no 2024 data.
"""
from __future__ import annotations
from typing import Dict, Iterable, Tuple

TOL = 1e-12
Joint = Dict[Tuple[int, int], float]

# Deliberate support truncations (modeling choices, NOT impossibility claims):
#   - team score 1 is excluded, although it is theoretically possible under NFL try-safety rules;
#   - team scores above SCORE_CAP = 100 are excluded.
TRUNCATED_TEAM_SCORES = {1}
SCORE_CAP = 100


def check_normalization(p: Joint, tol: float = TOL) -> bool:
    if any(v < 0 for v in p.values()):
        return False
    return abs(sum(p.values()) - 1.0) <= tol


def check_support(p: Joint) -> bool:
    for (h, a), v in p.items():
        if not (isinstance(h, int) and isinstance(a, int)) or isinstance(h, bool) or isinstance(a, bool):
            return False
        if h < 0 or a < 0:
            return False
        m, t = h - a, h + a
        if (m - t) % 2 != 0:  # M and T must share parity (always true for integer scores)
            return False
        if t < abs(m):
            return False
        if v > 0 and (h in TRUNCATED_TEAM_SCORES or a in TRUNCATED_TEAM_SCORES):
            return False  # deliberate truncation of score 1
        if v > 0 and (h > SCORE_CAP or a > SCORE_CAP):
            return False  # deliberate 100-point cap
    return True


def outcome_probs(p: Joint) -> Tuple[float, float, float]:
    hw = sum(v for (h, a), v in p.items() if h > a)
    tie = sum(v for (h, a), v in p.items() if h == a)
    aw = sum(v for (h, a), v in p.items() if h < a)
    return hw, tie, aw


def check_win_tie_loss(p: Joint, tol: float = TOL) -> bool:
    hw, tie, aw = outcome_probs(p)
    if abs(hw + tie + aw - 1.0) > tol:
        return False
    p_home_win = sum(v for (h, a), v in p.items() if h > a)
    return abs(p_home_win - hw) <= tol


def spread_accounting(p: Joint, line: float) -> Tuple[float, float, float]:
    cover = sum(v for (h, a), v in p.items() if (h - a) + line > 0)
    push = sum(v for (h, a), v in p.items() if (h - a) + line == 0)
    loss = sum(v for (h, a), v in p.items() if (h - a) + line < 0)
    return cover, push, loss


def total_accounting(p: Joint, line: float) -> Tuple[float, float, float]:
    over = sum(v for (h, a), v in p.items() if (h + a) > line)
    push = sum(v for (h, a), v in p.items() if (h + a) == line)
    under = sum(v for (h, a), v in p.items() if (h + a) < line)
    return over, push, under


def check_push_accounting(p: Joint, spread_lines: Iterable[float], total_lines: Iterable[float], tol: float = TOL) -> bool:
    for L in spread_lines:
        c, pu, lo = spread_accounting(p, L)
        if abs(c + pu + lo - 1.0) > tol:
            return False
        if float(L).is_integer() is False and pu > tol:
            return False  # half-point lines cannot push
    for U in total_lines:
        o, pu, un = total_accounting(p, U)
        if abs(o + pu + un - 1.0) > tol:
            return False
        if float(U).is_integer() is False and pu > tol:
            return False
    # tie mass equals push at spread 0
    _, tie, _ = outcome_probs(p)
    if abs(spread_accounting(p, 0)[1] - tie) > tol:
        return False
    return True


def check_cover_monotone(p: Joint, lines: Iterable[float], tol: float = TOL) -> bool:
    """Non-strict: cover probability must not decrease as the home spread line increases.
    Flat steps are allowed; any strict inversion fails."""
    ls = sorted(lines)
    prev = None
    for L in ls:
        c = spread_accounting(p, L)[0]
        if prev is not None and c < prev - tol:
            return False
        prev = c
    return True


def check_all(p: Joint) -> Dict[str, bool]:
    grid = [x / 2 for x in range(-60, 61)]
    ints = list(range(-30, 31))
    return {
        "normalization": check_normalization(p),
        "support": check_support(p),
        "win_tie_loss": check_win_tie_loss(p),
        "push_accounting": check_push_accounting(p, grid, [x / 2 for x in range(0, 161)]),
        "cover_monotone": check_cover_monotone(p, grid),
    }
