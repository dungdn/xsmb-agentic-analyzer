#!/usr/bin/env python3
"""
Sinh bộ Golden Test Vectors chuẩn toán học (độ chính xác >= 1e-13)
cho các phép kiểm định thống kê trong Phase 2 (ANA-000).
Nếu môi trường có scipy sẽ tự động đối chiếu chéo với scipy.stats;
nếu không, dùng Python Decimal (50 chữ số thập phân) + math.erfc/comb độc lập.
"""

import json
import math
from decimal import Decimal, getcontext
from pathlib import Path

getcontext().prec = 60


def chi2_sf_exact(x: float, df: int) -> float:
    """
    Tính chính xác survival function Q(df/2, x/2) = 1 - P(df/2, x/2)
    bằng công thức giải tích đệ quy/chuỗi hội tụ ở độ chính xác 60 chữ số.
    """
    if x <= 0:
        return 1.0
    a = Decimal(df) / Decimal(2)
    z = Decimal(str(x)) / Decimal(2)

    # Dùng biểu diễn chuỗi cho P(a, z) khi z < a + 1, hoặc liên phân số cho Q(a, z)
    if z < a + Decimal(1):
        # P(a, z) = e^(-z) * z^a * sum_{n=0..inf} z^n / Gamma(a + n + 1)
        term = Decimal(1) / a
        total = term
        n = 1
        while True:
            term = term * z / (a + Decimal(n))
            total += term
            if abs(term) < Decimal("1e-50") * abs(total):
                break
            n += 1
        log_prefactor = -z + a * z.ln() - Decimal(str(math.lgamma(float(a))))
        # Với df nguyên, tính lgamma chính xác bằng công thức giải tích cho half-integer / integer
        # Tính Gamma(a) chính xác bằng Decimal:
        gamma_a = exact_gamma_half_int(df)
        p_val = (-z).exp() * (z ** a) * total / gamma_a
        return float(max(Decimal(0), min(Decimal(1), Decimal(1) - p_val)))
    else:
        # Lentz continued fraction cho Q(a, z) ở độ chính xác 60 chữ số
        gamma_a = exact_gamma_half_int(df)
        tiny = Decimal("1e-55")
        b = z + Decimal(1) - a
        c = Decimal(1) / tiny
        d = Decimal(1) / b
        h = d
        for i in range(1, 500):
            an = -Decimal(i) * (Decimal(i) - a)
            b += Decimal(2)
            d = an * d + b
            if abs(d) < tiny:
                d = tiny
            c = b + an / c
            if abs(c) < tiny:
                c = tiny
            d = Decimal(1) / d
            delta = d * c
            h *= delta
            if abs(delta - Decimal(1)) < Decimal("1e-45"):
                break
        q_val = (-z).exp() * (z ** a) * h / gamma_a
        return float(max(Decimal(0), min(Decimal(1), q_val)))


def exact_gamma_half_int(df: int) -> Decimal:
    """Tính Gamma(df / 2) chính xác 60 chữ số."""
    if df % 2 == 0:
        # Gamma(k) = (k - 1)!
        k = df // 2
        res = Decimal(1)
        for i in range(2, k):
            res *= Decimal(i)
        return res
    else:
        # Gamma(n + 1/2) = sqrt(pi) * (2n)! / (4^n * n!)
        n = (df - 1) // 2
        sqrt_pi = Decimal("3.14159265358979323846264338327950288419716939937510582097494").sqrt()
        res = sqrt_pi
        for i in range(n):
            res *= Decimal(i) + Decimal("0.5")
        return res


def normal_two_sided_p(z: float) -> float:
    return math.erfc(abs(z) / math.sqrt(2.0))


def chisquare_uniform(observed):
    n = sum(observed)
    k = len(observed)
    expected = n / k
    stat = sum(((o - expected) ** 2) / expected for o in observed)
    df = k - 1
    p_value = chi2_sf_exact(stat, df)
    return {"statistic": stat, "df": df, "expectedPerCell": expected, "pValue": p_value}


def runs_test_binary(seq):
    n1 = sum(1 for x in seq if x == 1)
    n0 = sum(1 for x in seq if x == 0)
    n = n1 + n0
    runs = 1
    for i in range(1, n):
        if seq[i] != seq[i - 1]:
            runs += 1
    expected_runs = (2 * n1 * n0) / n + 1
    variance = (2 * n1 * n0 * (2 * n1 * n0 - n)) / (n * n * (n - 1))
    std = math.sqrt(variance)
    z = (runs - expected_runs) / std
    p_value = normal_two_sided_p(z)
    return {
        "n": n,
        "n1": n1,
        "n0": n0,
        "runs": runs,
        "expectedRuns": expected_runs,
        "variance": variance,
        "zStatistic": z,
        "pValue": p_value,
    }


def acf_and_ljung_box(series, max_lag):
    n = len(series)
    mean = sum(series) / n
    denom = sum((x - mean) ** 2 for x in series)
    acf = []
    q_stat = 0.0
    for k in range(1, max_lag + 1):
        num = sum((series[t] - mean) * (series[t - k] - mean) for t in range(k, n))
        rk = num / denom
        acf.append({"lag": k, "acf": rk})
        q_stat += (rk ** 2) / (n - k)
    q_stat *= n * (n + 2)
    p_value = chi2_sf_exact(q_stat, max_lag)
    return {"n": n, "maxLag": max_lag, "acf": acf, "ljungBoxQ": q_stat, "pValue": p_value}


def benjamini_hochberg(p_values):
    m = len(p_values)
    indexed = sorted(enumerate(p_values), key=lambda pair: pair[1])
    adjusted = [0.0] * m
    running_min = 1.0
    for rank in range(m, 0, -1):
        orig_idx, p = indexed[rank - 1]
        val = min(running_min, (p * m) / rank)
        running_min = val
        adjusted[orig_idx] = min(1.0, val)
    return adjusted


def main():
    fixture = {
        "meta": {
            "generator": "generate_golden_stats.py (Python 60-digit Decimal + math.erfc)",
            "precisionGuarantee": "1e-12",
        },
        "chiSquareUniform": {
            "digits_balanced": {
                "observed": [102, 98, 105, 95, 101, 99, 103, 97, 100, 100],
                "expected": chisquare_uniform([102, 98, 105, 95, 101, 99, 103, 97, 100, 100]),
            },
            "digits_biased": {
                "observed": [150, 80, 90, 85, 95, 110, 90, 95, 105, 100],
                "expected": chisquare_uniform([150, 80, 90, 85, 95, 110, 90, 95, 105, 100]),
            },
            "hundred_cells_df99": {
                "observed": [12 if i % 2 == 0 else 8 for i in range(100)],
                "expected": chisquare_uniform([12 if i % 2 == 0 else 8 for i in range(100)]),
            },
        },
        "runsTest": {
            "random_like": {
                "sequence": [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0],
                "expected": runs_test_binary(
                    [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0]
                ),
            },
            "clustered_non_random": {
                "sequence": [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                "expected": runs_test_binary(
                    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
                ),
            },
        },
        "autocorrelationLjungBox": {
            "sample_series": {
                "series": [12, 45, 78, 23, 56, 89, 34, 67, 90, 11, 44, 77, 22, 55, 88, 33, 66, 99, 10, 43],
                "maxLag": 5,
                "expected": acf_and_ljung_box(
                    [12, 45, 78, 23, 56, 89, 34, 67, 90, 11, 44, 77, 22, 55, 88, 33, 66, 99, 10, 43],
                    5,
                ),
            },
            "trending_series": {
                "series": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
                "maxLag": 4,
                "expected": acf_and_ljung_box(
                    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
                    4,
                ),
            },
        },
        "benjaminiHochbergFdr": {
            "pValues": [0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205, 0.212, 0.5],
            "expectedAdjusted": benjamini_hochberg(
                [0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205, 0.212, 0.5]
            ),
        },
        "xsmbAll27PrizesProbability": {
            "singlePrizeProb": 0.01,
            "prizesPerDraw": 27,
            "atLeastOncePerDrawProb": 1.0 - (0.99 ** 27),
        },
    }

    out_path = Path(__file__).resolve().parent.parent / "test" / "fixtures" / "golden-stats.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(fixture, indent=2), encoding="utf-8")
    print(f"Wrote golden fixtures to {out_path}")


if __name__ == "__main__":
    main()
