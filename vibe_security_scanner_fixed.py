#!/usr/bin/env python3
"""
VibeCode Security Scanner - 수정된 버전

주요 수정사항:
1. severity 필터에 info, low, medium 포함 (옵션으로 선택 가능)
2. -jsonl + -o 대신 -jle (jsonl-export) 사용
3. -silent 제거하고 -stats로 진행 상황 표시
4. tags 기반 빠른 스캔 모드 추가
5. 실시간 결과 출력 지원
"""

import subprocess
import json
from datetime import datetime
from pathlib import Path
from typing import Optional


class VibeCodeSecurityScanner:
    """바이브코딩 서비스 특화 보안 스캐너 (수정된 버전)"""

    # 모든 심각도 레벨
    ALL_SEVERITIES = ['info', 'low', 'medium', 'high', 'critical']

    # 빠른 스캔용 태그 (기술 탐지, 보안 헤더, 일반적인 취약점)
    QUICK_SCAN_TAGS = ['tech', 'exposure', 'misconfig', 'cve']

    def __init__(self, target_url: str, output_dir: str = "./security_scan"):
        self.target_url = target_url
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(exist_ok=True)
        self.timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    def run_quick_scan(self, include_info: bool = True):
        """
        빠른 스캔 모드

        Args:
            include_info: True이면 info 레벨도 포함 (기본값: True)
        """
        print("[*] 빠른 스캔 모드\n")

        # info 포함 여부에 따라 심각도 설정
        if include_info:
            severity = self.ALL_SEVERITIES
        else:
            severity = ['low', 'medium', 'high', 'critical']

        return self._run_scan(
            severity=severity,
            tags=self.QUICK_SCAN_TAGS,  # 태그로 필터링하여 속도 향상
            timeout=180,
            scan_type='quick'
        )

    def run_tech_detection(self):
        """
        기술 탐지 스캔 (가장 빠름)
        - 사용 중인 기술 스택 탐지 (PHP, nginx, Apache 등)
        - EOL(End of Life) 버전 탐지
        """
        print("[*] 기술 탐지 모드 (빠른 스캔)\n")
        return self._run_scan(
            severity=['info', 'low', 'medium', 'high', 'critical'],
            tags=['tech'],
            timeout=120,
            scan_type='tech'
        )

    def run_full_scan(self, severity_filter: list = None):
        """
        전체 스캔 모드 (시간이 오래 걸림)

        Args:
            severity_filter: 심각도 필터 (기본값: 모든 레벨)
        """
        print("[*] 전체 스캔 모드 (시간이 오래 걸릴 수 있음)\n")

        if severity_filter is None:
            severity_filter = self.ALL_SEVERITIES

        return self._run_scan(
            severity=severity_filter,
            tags=None,  # 모든 템플릿
            timeout=600,  # 10분
            scan_type='full'
        )

    def run_critical_only(self):
        """
        Critical/High 전용 스캔
        주의: 많은 사이트에서 Critical/High 취약점이 없을 수 있음
        """
        print("[*] Critical/High 전용 스캔\n")
        print("[!] 주의: testphp.vulnweb.com 같은 사이트는 대부분 info 레벨 취약점입니다.\n")
        return self._run_scan(
            severity=['high', 'critical'],
            tags=None,
            timeout=300,
            scan_type='critical'
        )

    def _run_scan(
        self,
        severity: list,
        timeout: int,
        scan_type: str,
        tags: list = None
    ) -> Optional[Path]:
        """
        내부 스캔 실행 함수

        수정사항:
        - -jsonl -o 대신 -jle (jsonl-export) 사용
        - -silent 제거
        - -stats 추가로 진행상황 표시
        """
        output_file = self.output_dir / f"scan_{scan_type}_{self.timestamp}.jsonl"

        # 기본 명령어 구성
        cmd = [
            "nuclei",
            "-u", self.target_url,
            "-severity", ",".join(severity),
            "-jle", str(output_file),    # jsonl-export 사용 (수정됨)
            "-timeout", "10",
            "-rl", "150",                 # rate limit
            "-bs", "25",                  # bulk size
            "-c", "25",                   # concurrency
            "-stats",                     # 진행 상황 표시 (수정됨)
            "-nc"                         # no-color (로그 파싱 용이)
        ]

        # 태그 필터 추가
        if tags:
            cmd.extend(["-tags", ",".join(tags)])

        # 스캔 정보 출력
        print(f"[*] 대상: {self.target_url}")
        print(f"[*] 심각도: {', '.join(severity)}")
        if tags:
            print(f"[*] 태그: {', '.join(tags)}")
        print(f"[*] 출력 파일: {output_file}")
        print(f"[*] 명령어: {' '.join(cmd)}\n")
        print("-" * 60)

        try:
            # 실시간 출력으로 프로세스 실행
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1
            )

            findings_count = 0

            # 실시간 출력 처리
            for line in process.stdout:
                line = line.rstrip()
                if not line:
                    continue

                # 탐지 결과 라인 식별 (템플릿 ID 포함)
                if '] [' in line and self.target_url in line:
                    findings_count += 1
                    print(f"[탐지 #{findings_count}] {line}")
                elif '[INF]' in line or '[WRN]' in line:
                    print(line)
                elif 'Templates loaded' in line or 'Targets loaded' in line:
                    print(line)

            process.wait(timeout=timeout)

            print("-" * 60)

            # 결과 파일 확인
            if output_file.exists() and output_file.stat().st_size > 0:
                findings = self._parse_results(output_file)
                print(f"\n[✓] 스캔 완료!")
                print(f"[✓] 파일 크기: {output_file.stat().st_size} bytes")
                print(f"[✓] 탐지된 취약점: {len(findings)}건")
                self._print_summary(findings)
                return output_file
            else:
                print(f"\n[!] 취약점 미탐지 또는 파일 생성 실패")
                if not output_file.exists():
                    print(f"[!] 파일이 생성되지 않음: {output_file}")
                return output_file

        except subprocess.TimeoutExpired:
            process.kill()
            print(f"\n[!] 타임아웃 ({timeout}초)")
            # 타임아웃이어도 부분 결과 확인
            if output_file.exists():
                findings = self._parse_results(output_file)
                print(f"[!] 부분 결과: {len(findings)}건 탐지됨")
                self._print_summary(findings)
            return output_file

        except FileNotFoundError:
            print("[!] 오류: nuclei가 설치되어 있지 않습니다.")
            print("[!] 설치: brew install nuclei (macOS) 또는 go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest")
            return None

        except Exception as e:
            print(f"[!] 오류: {str(e)}")
            return None

    def _parse_results(self, output_file: Path) -> list:
        """JSONL 결과 파일 파싱"""
        findings = []
        try:
            with open(output_file, 'r') as f:
                for line in f:
                    line = line.strip()
                    if line:
                        try:
                            data = json.loads(line)
                            findings.append({
                                "template_id": data.get("template-id", "unknown"),
                                "name": data.get("info", {}).get("name", "unknown"),
                                "severity": data.get("info", {}).get("severity", "unknown"),
                                "matched_at": data.get("matched-at", ""),
                                "extracted_results": data.get("extracted-results", [])
                            })
                        except json.JSONDecodeError:
                            continue
        except Exception as e:
            print(f"[!] 결과 파싱 오류: {e}")
        return findings

    def _print_summary(self, findings: list):
        """결과 요약 출력"""
        if not findings:
            return

        print("\n" + "=" * 60)
        print("탐지 결과 요약")
        print("=" * 60)

        # 심각도별 집계
        severity_counts = {}
        for f in findings:
            sev = f['severity']
            severity_counts[sev] = severity_counts.get(sev, 0) + 1

        print("\n[심각도별 집계]")
        for sev in ['critical', 'high', 'medium', 'low', 'info']:
            if sev in severity_counts:
                print(f"  {sev.upper():10s}: {severity_counts[sev]}건")

        print("\n[상세 내역]")
        for i, f in enumerate(findings[:20], 1):  # 최대 20개
            extracted = f['extracted_results']
            extracted_str = f" {extracted}" if extracted else ""
            print(f"  {i:2d}. [{f['severity']:8s}] {f['template_id']}: {f['name']}{extracted_str}")

        if len(findings) > 20:
            print(f"  ... 외 {len(findings) - 20}건")


def main():
    """메인 실행 함수"""
    import argparse

    parser = argparse.ArgumentParser(description='VibeCode Security Scanner')
    parser.add_argument('url', nargs='?', default='http://testphp.vulnweb.com',
                        help='스캔할 대상 URL')
    parser.add_argument('--mode', choices=['tech', 'quick', 'full', 'critical'],
                        default='tech', help='스캔 모드 (기본: tech)')
    parser.add_argument('--output-dir', default='./security_scan',
                        help='결과 저장 디렉토리')

    args = parser.parse_args()

    scanner = VibeCodeSecurityScanner(args.url, args.output_dir)

    if args.mode == 'tech':
        output = scanner.run_tech_detection()
    elif args.mode == 'quick':
        output = scanner.run_quick_scan()
    elif args.mode == 'full':
        output = scanner.run_full_scan()
    elif args.mode == 'critical':
        output = scanner.run_critical_only()

    if output and output.exists():
        print(f"\n[결과 파일] {output}")


if __name__ == "__main__":
    main()
