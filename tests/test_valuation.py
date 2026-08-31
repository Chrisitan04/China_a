from __future__ import annotations

import math
import unittest
from unittest.mock import patch

import pandas as pd

from backend.data_service import (
    _monthly_frame,
    _valuation_payload,
    public_config,
    search_stocks,
)


class ValuationStatisticsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.frame = pd.DataFrame(
            {
                "date": pd.date_range("2024-01-31", periods=5, freq="ME"),
                "value": [10.0, 12.0, 14.0, 16.0, 18.0],
                "index": [100.0, 101.0, 102.0, 103.0, 104.0],
                "sample_count": [100, 101, 102, 103, 104],
            }
        )

    def test_standard_deviation_bands(self) -> None:
        payload = _valuation_payload(
            "all_a", "aggregate_pe_ttm", 8, self.frame, band_method="std"
        )
        expected_std = math.sqrt(8)

        self.assertAlmostEqual(payload["stats"]["stdDev"], expected_std, places=2)
        self.assertAlmostEqual(payload["stats"]["low"], 14 - expected_std, places=2)
        self.assertAlmostEqual(payload["stats"]["high"], 14 + expected_std, places=2)
        self.assertEqual(payload["stats"]["sampleCount"], 104)
        self.assertEqual(payload["bandMethod"], "std")

    def test_quantile_bands_remain_available(self) -> None:
        payload = _valuation_payload(
            "all_a", "median_pe_ttm", 8, self.frame, band_method="quantile"
        )

        self.assertEqual(payload["stats"]["low"], 11.6)
        self.assertEqual(payload["stats"]["high"], 16.4)
        self.assertEqual(payload["bandMethod"], "quantile")

    def test_monthly_sampling_keeps_real_trading_date(self) -> None:
        daily = pd.DataFrame(
            {
                "date": pd.to_datetime(["2026-08-27", "2026-08-28"]),
                "value": [18.18, 18.13],
                "index": [5958.93, 5935.03],
                "sample_count": [5122, 5122],
            }
        )

        monthly = _monthly_frame(daily)

        self.assertEqual(monthly.iloc[-1]["date"].strftime("%Y-%m-%d"), "2026-08-28")
        self.assertEqual(monthly.iloc[-1]["value"], 18.13)

    def test_public_config_exposes_both_methods(self) -> None:
        config = public_config()
        all_a = next(item for item in config["indexes"] if item["key"] == "all_a")
        metrics = {item["key"] for item in all_a["metrics"]}

        self.assertIn("aggregate_pe_ttm", metrics)
        self.assertIn("median_pe_ttm", metrics)
        self.assertEqual(
            {item["key"] for item in config["bandMethods"]}, {"std", "quantile"}
        )

    def test_stock_name_search_uses_full_a_share_lookup(self) -> None:
        with patch(
            "backend.data_service._search_eastmoney",
            return_value=[{"code": "002281", "name": "光迅科技"}],
        ):
            self.assertEqual(
                search_stocks("光迅科技"),
                [{"code": "002281", "name": "光迅科技"}],
            )

    def test_unknown_six_digit_code_keeps_direct_lookup_fallback(self) -> None:
        with patch("backend.data_service._search_eastmoney", return_value=[]):
            self.assertEqual(
                search_stocks("123456"),
                [{"code": "123456", "name": "按代码查询"}],
            )


if __name__ == "__main__":
    unittest.main()
