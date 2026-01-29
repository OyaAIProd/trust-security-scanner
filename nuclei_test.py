#!/usr/bin/env python3
"""
Nuclei 스캐너 테스트 - 옵션 조합별 비교 테스트
"""

import subprocess
import json
from pathlib import Path
from datetime import datetime

TEST_URL = "http://testphp.vulnweb.com"
OUTPUT_DIR = Path("./nuclei_test_results")
OUTPUT_DIR.mkdir(exist_ok=True)

def run_nuclei_test(test_name: str, cmd: list) -> dict:
    """Nuclei 테스트 실행 및 결과 분석"""
    print(f"\n{'='*60}")
    print(f"테스트: {test_name}")
    print(f"명령어: {' '.join(cmd)}")
    print('='*60)

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=120
        )

        # stdout/stderr 출력
        if result.stdout:
            print(f"\n[STDOUT]\n{result.stdout[:2000]}")
        if result.stderr:
            print(f"\n[STDERR]\n{result.stderr[:2000]}")

        return {
            "test_name": test_name,
            "returncode": result.returncode,
            "stdout_lines": len(result.stdout.splitlines()) if result.stdout else 0,
            "stderr_lines": len(result.stderr.splitlines()) if result.stderr else 0,
        }

    except subprocess.TimeoutExpired:
        print(f"[TIMEOUT] 120초 초과")
        return {"test_name": test_name, "error": "timeout"}
    except Exception as e:
        print(f"[ERROR] {e}")
        return {"test_name": test_name, "error": str(e)}


def check_output_file(filepath: Path) -> dict:
    """출력 파일 분석"""
    if not filepath.exists():
        return {"exists": False, "size": 0, "findings": 0}

    size = filepath.stat().st_size
    findings = []

    if size > 0:
        with open(filepath, 'r') as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        data = json.loads(line)
                        findings.append({
                            "template_id": data.get("template-id", "unknown"),
                            "severity": data.get("info", {}).get("severity", "unknown"),
                            "name": data.get("info", {}).get("name", "unknown")
                        })
                    except json.JSONDecodeError:
                        findings.append({"raw": line[:100]})

    return {
        "exists": True,
        "size": size,
        "findings": len(findings),
        "details": findings[:10]  # 처음 10개만
    }


def main():
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    # ============================================================
    # 테스트 1: 원본 코드와 동일한 설정 (critical,high + silent + jsonl + -o)
    # ============================================================
    output1 = OUTPUT_DIR / f"test1_original_{timestamp}.jsonl"
    run_nuclei_test(
        "원본 설정 (severity=critical,high, silent, jsonl -o)",
        [
            "nuclei", "-u", TEST_URL,
            "-severity", "critical,high",
            "-jsonl", "-o", str(output1),
            "-timeout", "10", "-rl", "150", "-bs", "25", "-c", "25",
            "-silent"
        ]
    )
    result1 = check_output_file(output1)
    print(f"\n[결과1] 파일 존재: {result1['exists']}, 크기: {result1['size']} bytes, 발견: {result1['findings']}건")

    # ============================================================
    # 테스트 2: severity에 info 포함
    # ============================================================
    output2 = OUTPUT_DIR / f"test2_with_info_{timestamp}.jsonl"
    run_nuclei_test(
        "info 포함 (severity=info,low,medium,high,critical)",
        [
            "nuclei", "-u", TEST_URL,
            "-severity", "info,low,medium,high,critical",
            "-jsonl", "-o", str(output2),
            "-timeout", "10", "-rl", "150", "-bs", "25", "-c", "25",
            "-silent"
        ]
    )
    result2 = check_output_file(output2)
    print(f"\n[결과2] 파일 존재: {result2['exists']}, 크기: {result2['size']} bytes, 발견: {result2['findings']}건")
    if result2['details']:
        print("발견된 취약점:")
        for item in result2['details'][:5]:
            print(f"  - {item}")

    # ============================================================
    # 테스트 3: -jle 옵션 사용 (jsonl-export)
    # ============================================================
    output3 = OUTPUT_DIR / f"test3_jle_option_{timestamp}.jsonl"
    run_nuclei_test(
        "-jle 옵션 사용 (jsonl-export)",
        [
            "nuclei", "-u", TEST_URL,
            "-severity", "info,low,medium,high,critical",
            "-jle", str(output3),
            "-timeout", "10", "-rl", "150", "-bs", "25", "-c", "25",
            "-silent"
        ]
    )
    result3 = check_output_file(output3)
    print(f"\n[결과3] 파일 존재: {result3['exists']}, 크기: {result3['size']} bytes, 발견: {result3['findings']}건")

    # ============================================================
    # 테스트 4: silent 제거 + verbose
    # ============================================================
    output4 = OUTPUT_DIR / f"test4_verbose_{timestamp}.jsonl"
    run_nuclei_test(
        "verbose 모드 (-v, silent 제거)",
        [
            "nuclei", "-u", TEST_URL,
            "-severity", "info,low,medium,high,critical",
            "-jle", str(output4),
            "-timeout", "10", "-rl", "150", "-bs", "25", "-c", "25",
            "-v"
        ]
    )
    result4 = check_output_file(output4)
    print(f"\n[결과4] 파일 존재: {result4['exists']}, 크기: {result4['size']} bytes, 발견: {result4['findings']}건")

    # ============================================================
    # 테스트 5: tags=tech 사용 (이전에 성공했던 설정)
    # ============================================================
    output5 = OUTPUT_DIR / f"test5_tags_tech_{timestamp}.jsonl"
    run_nuclei_test(
        "tags=tech 사용 (이전 성공 설정)",
        [
            "nuclei", "-u", TEST_URL,
            "-tags", "tech",
            "-jle", str(output5),
            "-timeout", "10", "-rl", "150",
            "-v"
        ]
    )
    result5 = check_output_file(output5)
    print(f"\n[결과5] 파일 존재: {result5['exists']}, 크기: {result5['size']} bytes, 발견: {result5['findings']}건")
    if result5['details']:
        print("발견된 취약점:")
        for item in result5['details'][:5]:
            print(f"  - {item}")

    # ============================================================
    # 최종 결과 요약
    # ============================================================
    print("\n" + "="*60)
    print("최종 결과 요약")
    print("="*60)
    print(f"테스트1 (원본 설정):           {result1['findings']}건")
    print(f"테스트2 (info 포함):           {result2['findings']}건")
    print(f"테스트3 (-jle 옵션):           {result3['findings']}건")
    print(f"테스트4 (verbose):             {result4['findings']}건")
    print(f"테스트5 (tags=tech):           {result5['findings']}건")


if __name__ == "__main__":
    main()
