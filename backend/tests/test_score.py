"""
Tests for calculate_score() in nuclei_scanner module.
"""

import pytest
from app.services.nuclei_scanner import calculate_score, _location_weight


class TestLocationWeight:
    """Tests for the _location_weight helper."""

    def test_single_location(self):
        assert _location_weight(1) == 1.0

    def test_two_locations(self):
        assert _location_weight(2) == 1.2

    def test_six_locations_capped(self):
        # 1.0 + 0.2*5 = 2.0 (cap)
        assert _location_weight(6) == 2.0

    def test_ten_locations_still_capped(self):
        assert _location_weight(10) == 2.0


class TestCalculateScoreEmpty:
    """Tests with no vulnerabilities."""

    def test_empty_list_returns_perfect_score(self):
        score, grade, breakdown = calculate_score([])
        assert score == 100
        assert grade == "A"
        assert breakdown == []


class TestCalculateScoreGrades:
    """Verify grade boundaries (single-location vulns = weight 1.0)."""

    def test_grade_A(self):
        # 1 low => -2, score 98
        vulns = [{"severity": "low", "template_id": "x"}]
        score, grade, _ = calculate_score(vulns)
        assert score == 98
        assert grade == "A"

    def test_grade_B_plus(self):
        # 1 high + 1 medium => -15 -5 = -20, score 80 -> B+
        vulns = [
            {"severity": "high", "template_id": "a"},
            {"severity": "medium", "template_id": "b"},
        ]
        score, grade, _ = calculate_score(vulns)
        assert score == 80
        assert grade == "B+"

    def test_grade_B(self):
        # 2 high => -30, score 70 -> B
        vulns = [
            {"severity": "high", "template_id": "a"},
            {"severity": "high", "template_id": "b"},
        ]
        score, grade, _ = calculate_score(vulns)
        assert score == 70
        assert grade == "B"

    def test_grade_B_minus(self):
        # 1 critical + 1 high = -25 -15 = -40, score 60 -> B-
        vulns = [
            {"severity": "critical", "template_id": "a"},
            {"severity": "high", "template_id": "b"},
        ]
        score, grade, _ = calculate_score(vulns)
        assert score == 60
        assert grade == "B-"

    def test_grade_C(self):
        # 2 critical => -50 (capped), score 50 -> C
        vulns = [
            {"severity": "critical", "template_id": "a"},
            {"severity": "critical", "template_id": "b"},
        ]
        score, grade, _ = calculate_score(vulns)
        assert score == 50
        assert grade == "C"

    def test_grade_D(self):
        # 2 critical + 2 medium => -50 -10 = -60, score 40 -> D
        vulns = [
            {"severity": "critical", "template_id": "a"},
            {"severity": "critical", "template_id": "b"},
            {"severity": "medium", "template_id": "c"},
            {"severity": "medium", "template_id": "d"},
        ]
        score, grade, _ = calculate_score(vulns)
        assert score == 40
        assert grade == "D"

    def test_grade_F(self):
        # 2 critical + 2 high + 3 medium = -50 -30 -15 = -95, score 5 -> F
        vulns = [
            {"severity": "critical", "template_id": "a"},
            {"severity": "critical", "template_id": "b"},
            {"severity": "high", "template_id": "c"},
            {"severity": "high", "template_id": "d"},
            {"severity": "medium", "template_id": "e"},
            {"severity": "medium", "template_id": "f"},
            {"severity": "medium", "template_id": "g"},
        ]
        score, grade, _ = calculate_score(vulns)
        assert score == 5
        assert grade == "F"


class TestCalculateScoreCaps:
    """Verify severity deduction caps."""

    def test_critical_cap_at_50(self):
        # 5 critical => each -25, raw 125 but capped at -50
        vulns = [{"severity": "critical", "template_id": f"c{i}"} for i in range(5)]
        score, grade, _ = calculate_score(vulns)
        assert score == 50

    def test_high_cap_at_30(self):
        # 5 high => each -15, raw 75 but capped at -30
        vulns = [{"severity": "high", "template_id": f"h{i}"} for i in range(5)]
        score, grade, _ = calculate_score(vulns)
        assert score == 70

    def test_medium_cap_at_15(self):
        # 10 medium => each -5, raw 50 but capped at -15
        vulns = [{"severity": "medium", "template_id": f"m{i}"} for i in range(10)]
        score, grade, _ = calculate_score(vulns)
        assert score == 85

    def test_low_cap_at_6(self):
        # 10 low => each -2, raw 20 but capped at -6
        vulns = [{"severity": "low", "template_id": f"l{i}"} for i in range(10)]
        score, grade, _ = calculate_score(vulns)
        assert score == 94


class TestCalculateScoreMinimum:
    """Score should never go below 0."""

    def test_score_minimum_zero(self):
        vulns = [{"severity": "critical", "template_id": f"c{i}"} for i in range(5)]
        vulns += [{"severity": "high", "template_id": f"h{i}"} for i in range(5)]
        vulns += [{"severity": "medium", "template_id": f"m{i}"} for i in range(5)]
        vulns += [{"severity": "low", "template_id": f"l{i}"} for i in range(5)]
        vulns += [{"severity": "info", "template_id": "env-file-exposure"} for _ in range(20)]
        score, grade, _ = calculate_score(vulns)
        assert score == 0
        assert grade == "F"


class TestCalculateScoreInfoOverride:
    """Test INFO_SEVERITY_OVERRIDE per-template deductions."""

    def test_info_env_file_deducts_5(self):
        vulns = [{"severity": "info", "template_id": "env-file"}]
        score, grade, _ = calculate_score(vulns)
        assert score == 95
        assert grade == "A"

    def test_info_missing_security_headers_deducts_3(self):
        vulns = [{"severity": "info", "template_id": "http-missing-security-headers"}]
        score, grade, _ = calculate_score(vulns)
        assert score == 97
        assert grade == "A"

    def test_info_php_eol_deducts_2(self):
        vulns = [{"severity": "info", "template_id": "php-eol-version"}]
        score, grade, _ = calculate_score(vulns)
        assert score == 98
        assert grade == "A"

    def test_info_tech_detect_no_deduction(self):
        """Regular info templates not in the override map should not deduct."""
        vulns = [{"severity": "info", "template_id": "tech-detect-nginx"}]
        score, grade, breakdown = calculate_score(vulns)
        assert score == 100
        assert grade == "A"
        # No breakdown items for zero-deduction info
        assert len(breakdown) == 0

    def test_info_no_cap_on_overrides(self):
        """Info override deductions have no cap."""
        vulns = [{"severity": "info", "template_id": "env-file"} for _ in range(10)]
        score, grade, _ = calculate_score(vulns)
        assert score == 50  # 100 - 10*5

    def test_multiple_info_templates(self):
        vulns = [
            {"severity": "info", "template_id": "env-file"},            # -5
            {"severity": "info", "template_id": "git-config"},          # -5
            {"severity": "info", "template_id": "http-missing-security-headers"},  # -3
            {"severity": "info", "template_id": "php-eol"},             # -2
            {"severity": "info", "template_id": "tech-detect"},         # -0
        ]
        score, grade, _ = calculate_score(vulns)
        assert score == 85  # 100 - 5 - 5 - 3 - 2 - 0


class TestCalculateScoreMixed:
    """Tests with mixed severity levels."""

    def test_mixed_severities(self, sample_vulnerabilities):
        score, grade, _ = calculate_score(sample_vulnerabilities)
        # 3 critical (capped -50) + 3 high (capped -30) + 4 medium (capped -15) + 4 low (capped -6) = -101
        # But also 2 info with no override -> -0
        # 100 - 50 - 30 - 15 - 6 = -1 -> max(0, -1) = 0
        assert score == 0
        assert grade == "F"

    def test_single_critical(self):
        vulns = [{"severity": "critical", "template_id": "rce"}]
        score, grade, _ = calculate_score(vulns)
        assert score == 75
        assert grade == "B"

    def test_unknown_severity_ignored(self):
        """Vulnerabilities with unknown severity should not affect score."""
        vulns = [{"severity": "unknown", "template_id": "x"}]
        score, grade, _ = calculate_score(vulns)
        assert score == 100

    def test_missing_severity_defaults_to_info(self):
        """Missing severity key should be treated as info."""
        vulns = [{"template_id": "x"}]
        score, grade, _ = calculate_score(vulns)
        assert score == 100


class TestDiminishingPenalty:
    """Tests for location-based diminishing penalty."""

    def test_single_location_weight_1x(self):
        vulns = [{"severity": "high", "template_id": "sqli", "matched_locations": ["/page1"]}]
        score, grade, breakdown = calculate_score(vulns)
        assert score == 85  # 100 - 15*1.0
        assert breakdown[0]["weight"] == 1.0
        assert breakdown[0]["actual_deduction"] == 15

    def test_multiple_locations_increase_weight(self):
        vulns = [{"severity": "high", "template_id": "sqli", "matched_locations": ["/p1", "/p2", "/p3"]}]
        score, grade, breakdown = calculate_score(vulns)
        # weight = 1.0 + 0.2*2 = 1.4, deduction = round(15*1.4) = 21
        assert breakdown[0]["weight"] == 1.4
        assert breakdown[0]["actual_deduction"] == 21
        assert score == 79  # 100 - 21

    def test_weight_capped_at_2x(self):
        locs = [f"/p{i}" for i in range(10)]
        vulns = [{"severity": "medium", "template_id": "xss", "matched_locations": locs}]
        score, grade, breakdown = calculate_score(vulns)
        assert breakdown[0]["weight"] == 2.0
        assert breakdown[0]["actual_deduction"] == 10  # 5 * 2.0

    def test_info_with_locations(self):
        vulns = [{"severity": "info", "template_id": "env-file", "matched_locations": ["/a", "/b", "/c"]}]
        score, grade, breakdown = calculate_score(vulns)
        # weight = 1.0 + 0.2*2 = 1.4, deduction = round(5*1.4) = 7
        assert score == 93  # 100 - 7
        assert breakdown[0]["weight"] == 1.4


class TestScoreBreakdown:
    """Tests for the score_breakdown output."""

    def test_breakdown_structure(self):
        vulns = [{"severity": "high", "template_id": "sqli", "name": "SQL Injection"}]
        _, _, breakdown = calculate_score(vulns)
        assert len(breakdown) == 1
        item = breakdown[0]
        assert item["template_id"] == "sqli"
        assert item["name"] == "SQL Injection"
        assert item["severity"] == "high"
        assert item["locations"] == 1
        assert item["base_deduction"] == 15
        assert item["weight"] == 1.0
        assert item["actual_deduction"] == 15

    def test_breakdown_excludes_zero_info(self):
        """tech-detect (0 deduction) should not appear in breakdown."""
        vulns = [{"severity": "info", "template_id": "tech-detect"}]
        _, _, breakdown = calculate_score(vulns)
        assert len(breakdown) == 0

    def test_breakdown_cap_item_added(self):
        """When cap is hit, a cap info item should appear."""
        vulns = [{"severity": "critical", "template_id": f"c{i}"} for i in range(5)]
        _, _, breakdown = calculate_score(vulns)
        cap_items = [b for b in breakdown if b["template_id"].startswith("_cap_")]
        assert len(cap_items) == 1
        assert cap_items[0]["severity"] == "critical"
        assert cap_items[0]["actual_deduction"] < 0  # negative = reduction from cap
