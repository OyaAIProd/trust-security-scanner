"""
Tests for calculate_score() in nuclei_scanner module.
"""

import pytest
from app.services.nuclei_scanner import calculate_score


class TestCalculateScoreEmpty:
    """Tests with no vulnerabilities."""

    def test_empty_list_returns_perfect_score(self):
        score, grade = calculate_score([])
        assert score == 100
        assert grade == "A"


class TestCalculateScoreGrades:
    """Verify grade boundaries."""

    def test_grade_A(self):
        # 1 low => -2, score 98
        vulns = [{"severity": "low", "template_id": "x"}]
        score, grade = calculate_score(vulns)
        assert score == 98
        assert grade == "A"

    def test_grade_B_plus(self):
        # 2 high => -30, score 70 -> but that's B
        # 1 high + 1 medium => -15 -5 = -20, score 80 -> B+
        vulns = [
            {"severity": "high", "template_id": "a"},
            {"severity": "medium", "template_id": "b"},
        ]
        score, grade = calculate_score(vulns)
        assert score == 80
        assert grade == "B+"

    def test_grade_B(self):
        # 2 high => -30, score 70 -> B
        vulns = [
            {"severity": "high", "template_id": "a"},
            {"severity": "high", "template_id": "b"},
        ]
        score, grade = calculate_score(vulns)
        assert score == 70
        assert grade == "B"

    def test_grade_B_minus(self):
        # 2 high + 1 critical => -30 -25 = -55, score 45 -> D
        # Need score 60-69. 1 critical + 1 high = -25 -15 = -40, score 60 -> B-
        vulns = [
            {"severity": "critical", "template_id": "a"},
            {"severity": "high", "template_id": "b"},
        ]
        score, grade = calculate_score(vulns)
        assert score == 60
        assert grade == "B-"

    def test_grade_C(self):
        # 2 critical => -50 (capped), score 50 -> C
        vulns = [
            {"severity": "critical", "template_id": "a"},
            {"severity": "critical", "template_id": "b"},
        ]
        score, grade = calculate_score(vulns)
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
        score, grade = calculate_score(vulns)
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
        score, grade = calculate_score(vulns)
        assert score == 5
        assert grade == "F"


class TestCalculateScoreCaps:
    """Verify severity deduction caps."""

    def test_critical_cap_at_50(self):
        # 5 critical => each -25, but capped at -50
        vulns = [{"severity": "critical", "template_id": f"c{i}"} for i in range(5)]
        score, grade = calculate_score(vulns)
        assert score == 50

    def test_high_cap_at_30(self):
        # 5 high => each -15, but capped at -30
        vulns = [{"severity": "high", "template_id": f"h{i}"} for i in range(5)]
        score, grade = calculate_score(vulns)
        assert score == 70

    def test_medium_cap_at_15(self):
        # 10 medium => each -5, but capped at -15
        vulns = [{"severity": "medium", "template_id": f"m{i}"} for i in range(10)]
        score, grade = calculate_score(vulns)
        assert score == 85

    def test_low_cap_at_6(self):
        # 10 low => each -2, but capped at -6
        vulns = [{"severity": "low", "template_id": f"l{i}"} for i in range(10)]
        score, grade = calculate_score(vulns)
        assert score == 94


class TestCalculateScoreMinimum:
    """Score should never go below 0."""

    def test_score_minimum_zero(self):
        # Massive deductions via info overrides + severity caps
        vulns = [{"severity": "critical", "template_id": f"c{i}"} for i in range(5)]
        vulns += [{"severity": "high", "template_id": f"h{i}"} for i in range(5)]
        vulns += [{"severity": "medium", "template_id": f"m{i}"} for i in range(5)]
        vulns += [{"severity": "low", "template_id": f"l{i}"} for i in range(5)]
        # Info with override: env-file = -5 each
        vulns += [{"severity": "info", "template_id": "env-file-exposure"} for _ in range(20)]
        score, grade = calculate_score(vulns)
        assert score == 0
        assert grade == "F"


class TestCalculateScoreInfoOverride:
    """Test INFO_SEVERITY_OVERRIDE per-template deductions."""

    def test_info_env_file_deducts_5(self):
        vulns = [{"severity": "info", "template_id": "env-file"}]
        score, grade = calculate_score(vulns)
        assert score == 95
        assert grade == "A"

    def test_info_missing_security_headers_deducts_3(self):
        vulns = [{"severity": "info", "template_id": "http-missing-security-headers"}]
        score, grade = calculate_score(vulns)
        assert score == 97
        assert grade == "A"

    def test_info_php_eol_deducts_2(self):
        vulns = [{"severity": "info", "template_id": "php-eol-version"}]
        score, grade = calculate_score(vulns)
        assert score == 98
        assert grade == "A"

    def test_info_tech_detect_no_deduction(self):
        """Regular info templates not in the override map should not deduct."""
        vulns = [{"severity": "info", "template_id": "tech-detect-nginx"}]
        score, grade = calculate_score(vulns)
        assert score == 100
        assert grade == "A"

    def test_info_no_cap_on_overrides(self):
        """Info override deductions have no cap."""
        vulns = [{"severity": "info", "template_id": "env-file"} for _ in range(10)]
        score, grade = calculate_score(vulns)
        assert score == 50  # 100 - 10*5

    def test_multiple_info_templates(self):
        vulns = [
            {"severity": "info", "template_id": "env-file"},            # -5
            {"severity": "info", "template_id": "git-config"},          # -5
            {"severity": "info", "template_id": "http-missing-security-headers"},  # -3
            {"severity": "info", "template_id": "php-eol"},             # -2
            {"severity": "info", "template_id": "tech-detect"},         # -0
        ]
        score, grade = calculate_score(vulns)
        assert score == 85  # 100 - 5 - 5 - 3 - 2 - 0


class TestCalculateScoreMixed:
    """Tests with mixed severity levels."""

    def test_mixed_severities(self, sample_vulnerabilities):
        score, grade = calculate_score(sample_vulnerabilities)
        # 3 critical (capped -50) + 3 high (capped -30) + 4 medium (capped -15) + 4 low (capped -6) = -101
        # But also 2 info with no override -> -0
        # Total: 100 - 50 - 30 - 15 - 6 = -1, score max(0, -1) = 0?
        # Actually: min(3*25, 50)=50, min(3*15, 30)=30, min(4*5, 15)=15, min(4*2, 6)=6
        # 100 - 50 - 30 - 15 - 6 = -1 -> max(0, -1) = 0
        assert score == 0
        assert grade == "F"

    def test_single_critical(self):
        vulns = [{"severity": "critical", "template_id": "rce"}]
        score, grade = calculate_score(vulns)
        assert score == 75
        assert grade == "B"

    def test_unknown_severity_ignored(self):
        """Vulnerabilities with unknown severity should not affect score."""
        vulns = [{"severity": "unknown", "template_id": "x"}]
        score, grade = calculate_score(vulns)
        assert score == 100

    def test_missing_severity_defaults_to_info(self):
        """Missing severity key should be treated as info."""
        vulns = [{"template_id": "x"}]
        score, grade = calculate_score(vulns)
        assert score == 100
